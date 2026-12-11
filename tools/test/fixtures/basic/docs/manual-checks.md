# Manual checks

The fixture's list of manual checks.

<!-- BEGIN manual checks: written by `node tools/write-manual-checks.mjs --write`; do not edit by hand -->

| Capability | Requirement | Manual check | Platforms | Steps |
| --- | --- | --- | --- | --- |
| basics | PROD-1 Sun at a point | Manual check: the sun is seen on a device | `@android` `@ios` | GIVEN a phone outdoors at noon<br>WHEN the user opens the app<br>THEN the headline names the sun |
| platforms | AND-1 Android version | Manual check: the app runs on Android 10 | `@android` | GIVEN a phone with Android 10<br>WHEN the user installs and opens the app<br>THEN the map is shown |

<!-- END manual checks -->
