# LSC Halo reverse engineering notes

Device: LSC Smart Ceiling Light RGB+CCT Frameless D29. Protocol: Tuya local 3.4.

## Observed datapoints

| DP | Meaning | Status |
|---|---|---|
| 20 | Master power | observed |
| 21 | Main mode | observed |
| 22 | Main brightness 10–1000 | observed |
| 23 | Main temperature 0–1000 | observed |
| 24 | Halo HSV (hex) | observed |
| 25 | Main scene | observed |
| 54 | Halo power | observed |
| 55 | Halo mode: colour / scene / music | observed |
| 56 | Dynamic scene data (Base64) | 44 unique values logged |
| 61 | Static presets / segment editing (Base64) | 22 preset values; single-segment writes tested |
| 52, 57 | Unknown | observed |
| 63 | Main power | observed |

## DP61 segment commands

Captured packet for segment 6, red: `AAEADAEAAQPoA+iBBg==`
Captured and successfully replayed for segment 7, red: `AAEADAEAAQPoA+iBBw==`

Inferred bytes:
`00 01 00 0C 01` + `H(2 bytes big endian) S(2) V(2)` + `81` + `segment (01..0C)`

Current working hypothesis: segment writes preserve previously edited segments. DP61 status appears to reflect the **last edit** rather than the full device state. Only observed commands should be treated as confirmed; additional segment/colors must be tested experimentally.

## Roadmap

1. Integrate segment controls into HA (MVP).
2. Test other HSV colors and all segment positions.
3. Add a Lovelace ring editor with 12 interactive segments.
4. Add 22 captured static presets (DP61) and 44 dynamic presets (DP56), after playback verification.
5. Investigate six music variants and how Tuya reports or sends their selection.

Never commit Tuya local keys or access credentials.
