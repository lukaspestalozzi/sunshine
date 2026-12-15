// After map-overlay.js: the overlay canvas at an opacity of 0, which is no `Overlay opacity` of CFG-1: the layer is
// hidden, and the opacity chosen cannot be read from it (D4.11).
window.__stub.el('overlay-layer').style.opacity = '0';
