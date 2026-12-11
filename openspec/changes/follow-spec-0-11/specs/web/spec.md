# Spec Delta

## MODIFIED Requirements

### Requirement: WEB-19 Screen and windows
The platform's text size setting (UI-47) MUST be the browser's font size and zoom (default: 16 px at 100 %); UI-47 applies up to 200 % of the default, and beyond it the layout is best effort.

#### Scenario: At the browser's default font size body text has its default size
@web
- GIVEN the app is launched
- WHEN the user taps `#settings-button`
- THEN the text of `#about-version` is set in `Atkinson Hyperlegible Next` at least 16 pt

#### Scenario: A larger browser font size enlarges the website's texts
@web
- GIVEN the text size is 200 %
- AND the app is launched
- WHEN the user taps `#settings-button`
- THEN the text of `#about-version` is set in `Atkinson Hyperlegible Next` at least 32 pt
- AND no text on the screen is truncated or cut off
