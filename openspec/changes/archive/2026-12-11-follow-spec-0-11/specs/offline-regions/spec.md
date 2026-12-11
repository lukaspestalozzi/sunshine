# Spec Delta

## MODIFIED Requirements

### Requirement: OFF-8 Download estimate (apps only)
For an area that can be downloaded, the line below the button MUST read `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min`, where `<w>` is the area's width at its middle latitude and `<h>` its height, on the sphere of DOM-3, each in km with one decimal, within ±1 % or ±0.05 km, whichever is larger.

#### Scenario: The estimate of a 400 × 850 pt view at map zoom 11 over Lauterbrunnen
@android
- GIVEN the window is 400 × 850 pt
- AND the app is launched showing Lauterbrunnen at map zoom 11
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value | tolerance |
  | w           | 10.5  | ±1 %      |
  | h           | 22.3  | ±1 %      |
  | m           | 7406  | ±2 %      |
  | d           | 413   | ±2 %      |
  | t           | 25.5  | ±2 %      |

#### Scenario: The estimate of a 402 × 874 pt view at map zoom 11 over Lauterbrunnen
@android @ios
- GIVEN the window is 402 × 874 pt
- AND the app is launched showing Lauterbrunnen at map zoom 11
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#download-button` is enabled
- AND `#download-info` shows `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min` where:
  | placeholder | value | tolerance |
  | w           | 10.5  | ±1 %      |
  | h           | 22.9  | ±1 %      |
  | m           | 7647  | ±2 %      |
  | d           | 437   | ±2 %      |
  | t           | 25.5  | ±2 %      |
