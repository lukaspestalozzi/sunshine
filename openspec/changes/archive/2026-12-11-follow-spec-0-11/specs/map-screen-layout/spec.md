# Spec Delta

## MODIFIED Requirements

### Requirement: UI-50 Map attribution – button
The attribution button MUST be shown while the card is collapsed and no first-run hint is shown, and at once while the card or the first-run hint is not shown for lack of room (UI-14, UI-17), so that ABOUT-1's example holds; its place is in UI-14 and UI-17. After a tap on it (ABOUT-1), the 5 s MUST count from the tap.

#### Scenario: The attribution button is not shown while the card is expanded
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- THEN `#attribution` is shown
- AND `#attribution-button` is not shown

#### Scenario: The attribution button is not shown while the first-run hint is shown
@android @ios @web
- GIVEN the app is launched
- WHEN 6 s pass
- THEN `#first-run-hint` is shown
- AND `#attribution-button` is not shown
- WHEN the user taps `#first-run-hint-got-it`
- THEN `#attribution-button` is shown

#### Scenario: A tap on the attribution button shows the card for 5 s from the tap
@android @ios @web
- GIVEN the first-run hint has been dismissed
- AND the app is launched
- WHEN the clock reaches 7 s
- AND the user taps `#attribution-button`
- THEN `#attribution` is shown
- AND `#attribution-button` is not shown
- WHEN the clock reaches 11.5 s
- THEN `#attribution` is shown
- WHEN the clock reaches 12.5 s
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

#### Scenario: In a window too low for the attribution card the button is shown at once
@web
- GIVEN the first-run hint has been dismissed
- AND the window is 640 × 300 pt with the insets L 48 pt
- AND the app is launched
- THEN `#attribution` is not shown
- AND `#attribution-button` is shown

### Requirement: UI-51 State badge
The state badge (SUN-6) MUST keep one width whatever its text, that of `Unknown` at the current text size, so that the headline does not move when the state changes; its text is centred.

#### Scenario: The headline stays beside the badge while the state changes from computing to sun
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- AND `#sun-state` lies left of `#sunshine-headline`
- WHEN every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sun-state` shows `Sun`
- AND `#sun-state` lies left of `#sunshine-headline`

#### Scenario: The badge keeps its bounds while the state changes from computing to sun
@android @ios @web
- GIVEN every elevation tile is not answered
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `…`
- WHEN the bounds of `#sun-state` are noted as `computing`
- AND every elevation tile is answered normally again
- AND the held requests to `tiles.mapterhorn.com` are answered
- THEN `#sun-state` shows `Sun`
- AND `#sun-state` has the bounds noted as `computing`
- AND `#sun-state` lies left of `#sunshine-headline`

#### Scenario: The badge of Unknown and the badge of Sun have the same bounds
@android @ios @web
- GIVEN the device is offline
- AND the app is launched showing Interlaken at map zoom 12
- THEN `#sun-state` shows `Unknown`
- WHEN the bounds of `#sun-state` are noted as `unknown`
- AND 2 s pass
- AND the device goes online
- AND 5 s pass
- THEN `#sun-state` shows `Sun`
- AND `#sun-state` has the bounds noted as `unknown`
