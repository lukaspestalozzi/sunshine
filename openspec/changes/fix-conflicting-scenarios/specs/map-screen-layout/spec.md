# Spec Delta

## MODIFIED Requirements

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
