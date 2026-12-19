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

## Interactive Lovelace ring (v0.2.0 experimental)

The card is a separate frontend resource and uses the already installed `lsc_halo_controller.set_segment` action. **The Python backend does not need to be updated from v0.1.0 for this card.**

1. Copy `www/lsc-halo-card.js` from this repository to `/config/www/lsc-halo-card.js` on Home Assistant.
2. In **Settings → Dashboards → Resources** add a **JavaScript module** at `/local/lsc-halo-card.js?v=2`. If Resources is hidden, enable advanced mode in your HA user profile.
3. Add a **Manual** card to a dashboard:

```yaml
type: custom:lsc-halo-card
title: Halo — edytor 12 segmentów
```

4. Pick a color and brightness, then click a segment to paint it. The button also paints the currently selected segment.

**State caveat:** grey segments mean **unknown**, not off. The frontend only remembers colors successfully sent from this card during the current page session. It cannot reconstruct the lamp's full state from DP61, and other dashboards, browser sessions and the LSC app are not synchronized. Do not use this UI as a reliable representation of actual physical state. The backend currently sends one command per click.

**Known limitation:** the card has no persistence, multi-segment batching, preset playback, or physical state feedback yet. Those features require separate design and testing.

## Public experimental testing

Only the LSC Smart Ceiling Light RGB+CCT (Frameless D29) is targeted; only individual writes to segments 6 and 7 have been confirmed on hardware. Back up your Home Assistant configuration and keep LocalTuya control available. Test one segment at a time and verify the actual lamp response. Other models, firmware versions and segments are not yet verified. Installation is manual, not a supported HACS distribution.

Bug reports should include the HA/LocalTuya versions, exact lamp model/firmware, segment, sanitized input and actual result. Never post Tuya local keys, real device IDs, credentials, full Home Assistant configuration or unredacted logs.

## License

[MIT](LICENSE). Independent experimental integration; not affiliated with LSC, Tuya or Home Assistant.
