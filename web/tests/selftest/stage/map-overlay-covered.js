// After map-overlay.js: the overlay canvas lies below the map's white background (a negative z-index), as an
// overlay drawn under the map tiles would: its pixels are drawn, but the screen shows none of them.
window.__stub.el('overlay-layer').style.zIndex = '-1';
