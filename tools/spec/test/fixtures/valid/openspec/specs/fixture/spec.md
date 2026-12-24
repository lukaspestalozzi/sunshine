# fixture Specification

## Purpose

A small capability for the tests of tools/spec: every scenario here is written as STEPS.md section 2 says.

## Requirements

### Requirement: VIEW-6 Map
A double tap MUST zoom in by one level about the tapped point.
Rotation and tilt gestures MUST NOT do anything.

#### Scenario: A double tap zooms in by one level about the tapped point
@android @ios @web
- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12
- WHEN the user double-taps the map at 100 pt right of the crosshair
- THEN the map zoom is 13 (±0.01)
- AND the map centre is 46.6863° N, 7.871783° E (±0.0002°)

#### Scenario: The details are expanded when they are stored so
@android @ios @web
- GIVEN the stored settings are:
  | setting | value    |
  | Details | expanded |
- AND the app is launched
- THEN `#details-altitude` shows `Altitude 500 m`

### Requirement: VIEW-6 Map – journey on Android
Android: the map MUST be shown in a narrow window.

#### Scenario: Journey: A narrow window on the Android emulator shows the compact layout
@android
- GIVEN the device runs Android 10
- AND the window is 360 × 640 pt
- AND the app is launched
- THEN the compact layout is shown

### Requirement: SKY-1 Sun position
The sun's azimuth and geometric elevation SHALL be within ±0.2° and ±0.1° of NOAA's algorithm.

#### Scenario: The sun position at Interlaken at noon on 21 December
@android @ios @web
- GIVEN the case `ref-1`
- WHEN the case runs
- THEN the result of the case is as expected

### Requirement: BUDGET-4 Work
The altitude, with its tiles in memory, MUST be ready in less than 0.1 ms.

#### Scenario: The altitude is ready in under 0.1 ms with its tiles held
@android @ios @web
- GIVEN the terrain is the pinned tile set `T-ELE`
- AND the timed view is 400 × 850 pt at map zoom 12 centred on 46.55886° N, 7.91016° E, at 2025-12-21 12:00
- WHEN the altitude at the timed view's centre is measured as `corner`
- THEN the measurement `corner` is less than 0.1 ms

### Requirement: REG-2 Offline maps page
The first entry of `Settings` MUST be `Offline maps`.

#### Scenario: The Offline maps entry opens its page
@android @ios
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- AND the user taps `#settings-offline-maps`
- THEN `#offline-page` is shown

#### Scenario: Manual check: the Offline maps page opens within 100 ms
@android
- GIVEN the reference phone of BUDGET-1
- WHEN the user opens `Offline maps` from `Settings`
- THEN the page is shown within 100 ms

### Requirement: SITE-2 Online only
The website MUST have no `Offline maps` page.

#### Scenario: The website's settings hold no Offline maps entry
@web
- GIVEN the browser is `WebKit`
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN `#settings-offline-maps` is not shown
