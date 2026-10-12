"""Experimental Halo DP61 control using the existing LocalTuya connection."""
import logging

import voluptuous as vol
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv

from .codec import encode_segment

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
