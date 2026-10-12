"""Experimental Halo DP61 control using the existing LocalTuya connection."""
import logging

import voluptuous as vol
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv

from .codec import encode_segment
from .effects import DYNAMIC_PAYLOADS, STATIC_PAYLOADS
from homeassistant.helpers.storage import Store
from homeassistant.components import websocket_api

DOMAIN = "lsc_halo_controller"
_LOGGER = logging.getLogger(__name__)
CONFIG_SCHEMA = vol.Schema({
    vol.Optional(DOMAIN): vol.Schema({vol.Required("device_id"): cv.string})
}, extra=vol.ALLOW_EXTRA)


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    opts = config.get(DOMAIN)
    if opts is None:
        return True
    device_id = opts["device_id"]

    store = Store(hass, 1, "lsc_halo_controller.presets")
    presets = await store.async_load() or {}

    @websocket_api.websocket_command({"type": "lsc_halo_controller/presets"})
    @websocket_api.async_response
    async def ws_presets(hass, connection, msg):
        connection.send_result(msg["id"], presets)

    websocket_api.async_register_command(hass, ws_presets)

    async def save_preset(call):
        name = call.data["name"].strip()
        if not name or len(name) > 60:
            raise vol.Invalid("Invalid preset name")
        segments = call.data["segments"]
        if len(segments) != 12:
            raise vol.Invalid("Expected 12 segments")
        normalized = []
        for item in segments:
            if item is None:
                normalized.append(None)
                continue
            normalized.append({
                "hue": vol.All(vol.Coerce(int), vol.Range(min=0, max=360))(item["hue"]),
                "saturation": vol.All(vol.Coerce(int), vol.Range(min=0, max=1000))(item["saturation"]),
                "brightness": vol.All(vol.Coerce(int), vol.Range(min=0, max=1000))(item["brightness"]),
            })
        presets[name] = normalized
        await store.async_save(presets)

    async def delete_preset(call):
        presets.pop(call.data["name"], None)
        await store.async_save(presets)

    async def apply_preset(call):
        segments = presets.get(call.data["name"])
        if segments is None:
            raise vol.Invalid("Unknown preset")
        for index, item in enumerate(segments, 1):
            if item is None:
                continue
            payload = encode_segment(index, item["hue"], item["saturation"], item["brightness"])
            await hass.services.async_call("localtuya", "set_dp", {
                "device_id": device_id, "dp": 61, "value": payload,
            }, blocking=True)

    hass.services.async_register(DOMAIN, "save_preset", save_preset,
        schema=vol.Schema({vol.Required("name"): cv.string, vol.Required("segments"): list}))
    hass.services.async_register(DOMAIN, "delete_preset", delete_preset,
        schema=vol.Schema({vol.Required("name"): cv.string}))
    hass.services.async_register(DOMAIN, "apply_preset", apply_preset,
        schema=vol.Schema({vol.Required("name"): cv.string}))


    async def set_segment(call):
        if not hass.services.has_service("localtuya", "set_dp"):
            raise vol.Invalid("localtuya.set_dp is unavailable")
        payload = encode_segment(
            call.data["segment"], call.data["hue"],
            call.data["saturation"], call.data["brightness"],
        )
        await hass.services.async_call("localtuya", "set_dp", {
            "device_id": device_id, "dp": 61, "value": payload,
        }, blocking=True)
        _LOGGER.debug("DP61 command sent for segment %s", call.data["segment"])

    async def set_power(call):
        await hass.services.async_call("localtuya", "set_dp", {
            "device_id": device_id, "dp": 54, "value": call.data["on"],
        }, blocking=True)

    async def set_mode(call):
        await hass.services.async_call("localtuya", "set_dp", {
            "device_id": device_id, "dp": 55, "value": call.data["mode"],
        }, blocking=True)

    async def set_color(call):
        # DP24: 12 hex digits, HHHHSSSSVVVV (HSV Tuya scale).
        h, s, v = (call.data[k] for k in ("hue", "saturation", "brightness"))
        payload = f"{h:04x}{s:04x}{v:04x}"
        await hass.services.async_call("localtuya", "set_dp", {
            "device_id": device_id, "dp": 55, "value": "colour",
        }, blocking=True)
        await hass.services.async_call("localtuya", "set_dp", {
            "device_id": device_id, "dp": 24, "value": payload,
        }, blocking=True)

    async def set_dynamic_effect(call):
        index = call.data["effect"]
        await hass.services.async_call("localtuya", "set_dp", {
            "device_id": device_id, "dp": 55, "value": "scene",
        }, blocking=True)
        await hass.services.async_call("localtuya", "set_dp", {
            "device_id": device_id, "dp": 56, "value": DYNAMIC_PAYLOADS[index - 1],
        }, blocking=True)

    async def set_static_combination(call):
        index = call.data["combination"]
        await hass.services.async_call("localtuya", "set_dp", {
            "device_id": device_id, "dp": 55, "value": "colour",
        }, blocking=True)
        await hass.services.async_call("localtuya", "set_dp", {
            "device_id": device_id, "dp": 61, "value": STATIC_PAYLOADS[index - 1],
        }, blocking=True)

    hass.services.async_register(DOMAIN, "set_static_combination", set_static_combination,
        schema=vol.Schema({vol.Required("combination"): vol.All(vol.Coerce(int), vol.Range(min=1, max=22))}))

    hass.services.async_register(DOMAIN, "set_dynamic_effect", set_dynamic_effect,
        schema=vol.Schema({vol.Required("effect"): vol.All(vol.Coerce(int), vol.Range(min=1, max=44))}))

    hass.services.async_register(DOMAIN, "set_power", set_power,
        schema=vol.Schema({vol.Required("on"): cv.boolean}))
    hass.services.async_register(DOMAIN, "set_mode", set_mode,
        schema=vol.Schema({vol.Required("mode"): vol.In(("colour", "scene", "music"))}))
    hass.services.async_register(DOMAIN, "set_color", set_color,
        schema=vol.Schema({
            vol.Required("hue"): vol.All(vol.Coerce(int), vol.Range(min=0, max=360)),
            vol.Required("saturation"): vol.All(vol.Coerce(int), vol.Range(min=0, max=1000)),
            vol.Required("brightness"): vol.All(vol.Coerce(int), vol.Range(min=0, max=1000)),
        }))
    hass.services.async_register(
        DOMAIN, "set_segment", set_segment,
        schema=vol.Schema({
            vol.Required("segment"): vol.All(vol.Coerce(int), vol.Range(min=1, max=12)),
            vol.Required("hue"): vol.All(vol.Coerce(int), vol.Range(min=0, max=360)),
            vol.Required("saturation"): vol.All(vol.Coerce(int), vol.Range(min=0, max=1000)),
            vol.Required("brightness"): vol.All(vol.Coerce(int), vol.Range(min=0, max=1000)),
        }),
    )
    return True
