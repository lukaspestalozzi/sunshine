# Spec Delta

## MODIFIED Requirements

### Requirement: IOS-12 Screen and text – text size
The platform's text size setting (UI-47) MUST be Dynamic Type (default: Large); every Dynamic Type size is in scope.

#### Scenario: At the default Dynamic Type size the collapsed panel fits without scrolling
@ios
- GIVEN the app is launched showing Interlaken at map zoom 12
- THEN the compact layout is shown
- AND the content of `#sun-panel` does not scroll

#### Scenario: At the largest Dynamic Type size Now moves to a second line
@ios
- GIVEN the text size is 310 %
- AND the app is launched
- THEN `#now-button` lies below `#date-button`
