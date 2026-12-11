# Spec Delta

## MODIFIED Requirements

### Requirement: AND-13 Screen and text
The platform's text size setting (UI-47) MUST be the system's font size (default: font scale 100 %); every font scale the system offers is in scope.

#### Scenario: At font scale 100 % body text has its default size
@android
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN the text of `#about-version` is set in `Atkinson Hyperlegible Next` at least 16 pt

#### Scenario: A larger system font size enlarges the app's texts
@android
- GIVEN the text size is 200 %
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN the text of `#about-version` is set in `Atkinson Hyperlegible Next` at least 24 pt
- AND no text on the screen is truncated or cut off
