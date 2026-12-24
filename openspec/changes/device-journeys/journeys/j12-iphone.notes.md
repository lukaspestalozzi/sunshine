# Notes: j12-iphone

Five scenarios, `@ios`, in the existing requirements `APPLE-1 Devices and identity`, its `– identity`,
`APPLE-2 Location`, `APPLE-3 Platform behaviour – Dynamic Type` and `NETW-2 Identification – iOS`. They
take the place of the 18 iPhone scenarios that the model of the device cannot run
(`docs/ios-not-checked.md`). Reviewed by a helper who had not written them.

## Where the values come from

- iPad: "every floating element" and the widths 738 and 649 pt from the removed scenarios of APPLE-1;
  altitude and coordinates from the plain at 500 m (STEPS 7.3).
- German and 12-hour clock: the removed scenarios of `APPLE-1 – identity`, and CLOCK's dialog.
- Location: the removed scenarios of APPLE-2; the notice's text from POS-2.
- Download: the removed scenarios of `NETW-2 Identification – iOS` and `REG-5`; Bristen is typed as
  coordinates, so that the start after the power loss may be a launch or a return (STEPS 7.6).
- Largest text size: j09's journey at 200 %, with 310 %.

## To watch at the first run

- Largest text size: `#date-button` whole in view after the scrolling (decision I38 lets the chips scroll
  away when room is short), and the crosshair's box free beside the offline notice.
- Largest text size: the buttons of the dialogs, which rest on LOOK-5 and VIEW-11 and no rule in
  these words.
- Download: one restart and one power loss, 3 to 10 min of the simulator's own time each.
