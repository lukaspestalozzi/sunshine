# Web generation 2: findings log (PROJ-6)

Every finding is marked C (contradiction), G (everyday gap) or D (detail the agent decided, or a
rare gap). Findings are checked by an agent with a fresh context before the report (C.8).

## Scenario writers (step 2b)

### my-location (LOC)
- D LOC-5/8/9/10 platform scope: WEB-13 and IOS-4 change parts; approximate notice `@android @ios`; opening location settings from `Location is switched off.` is Android only; no iOS scenario for the refusal that asks again (IOS-4).
- D LOC-8: the notice's action is part of the notice element (`<text> Settings` on the apps, text alone on the web).
- D LOC-8/LOC-3: notices may cover the buttons in the compact layout (UI-22); scenarios that tap while a notice is up use a 1180 × 820 pt window or dismiss the notice.
- D LOC-3: after "ask", the button is idle while the dialog is open.
- D LOC-3 vs LOC-2: after a tap that found location off, a fresh position can still be known; the table of LOC-3 decides.
- D LOC-10/LOC-2: after a tap that found location off, the dot stays fresh until F (LOC-12).
- D LOC-12/LOC-11: on return from a page the apps show the last known position, old.
- D LOC-11/13/7 web: positions without a tap when access is already granted assume the browser reports the grant (WEB-13).
- D LOC-5/LOC-9: a dialog answered with approximate access shows the approximate notice.
- D LOC-5: no path found to the "centring when ready" branch; no scenario pins it.
