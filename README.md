# LSC Halo Controller

Experimental Home Assistant custom integration for the 12-segment Halo of an LSC Smart Ceiling Light RGB+CCT (Frameless D29).

**Status:** early MVP (v0.1.0). Confirmed: writing DP61 through `localtuya.set_dp` changes individual segments 6 and 7 without resetting the other segments. No device discovery, UI config flow or visual ring editor yet. Leave the existing LocalTuya Main CCT and Halo entities intact.

## Installation (manual)

1. Copy `custom_components/lsc_halo_controller/` to `/config/custom_components/lsc_halo_controller/` in Home Assistant.
2. Add to `/config/configuration.yaml`:

```yaml
lsc_halo_controller:
  device_id: "YOUR_TUYA_DEVICE_ID"
```

3. Restart Home Assistant, then open **Developer Tools → Actions** and choose `lsc_halo_controller.set_segment`.
4. In the action's **data field** (not the full action YAML) enter:

```yaml
segment: 6
hue: 1
saturation: 1000
brightness: 1000
```

This produces the captured red-segment-6 DP61 payload `AAEADAEAAQPoA+iBBg==`. Set `saturation: 0` for white; brightness uses Tuya's 0–1000 scale.

### Important

- This integration calls the existing LocalTuya service and does **not** open another connection to the lamp.
- Manual DP61 updates appear to report the latest edit, **not** the full 12-segment state.
- Static scenes: 22 observed DP61 values; dynamic scenes: 44 observed DP56 values. Playback UI is not implemented yet.
- Musical variants remain unmapped.
- Do not send unvalidated packets beyond the known 12-segment format.

## Testing

```sh
python -m pip install pytest
python -m pytest -q
```

## Source

Reverse engineered from locally observed Tuya DP status and two successful manual DP61 write tests. No credentials belong in this repository.
