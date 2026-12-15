// The tape of gestures-tape.js loses the first 8 pt of each drag: a drag planned from the strip's
// scale ends short, and the definitions correct it while the finger is down.
window.__gestureTapeSlop = 8;
