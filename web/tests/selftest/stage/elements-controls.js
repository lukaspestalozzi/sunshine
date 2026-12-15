// Step 120: a screen with a few controls, a container that listens around them, and controls that are
// none of the targets.
const stub = window.__stub;
document.getElementById('stub').replaceChildren();
const listen = (element, type) => element.addEventListener(type, () => {});
stub.add('map-screen');
stub.style('map-screen', 'height: auto; width: 380px; display: flex; flex-wrap: wrap; gap: 2px');
listen(stub.el('map-screen'), 'pointerdown');
stub.add('map', { parent: 'map-screen' });
const canvas = document.createElement('canvas');
canvas.width = 50;
canvas.height = 15;
listen(canvas, 'pointerdown');
stub.el('map').append(canvas);
stub.add('crosshair', { parent: 'map-screen', text: '+' });
stub.add('coordinates-label', { parent: 'map-screen' });
stub.el('coordinates-label').innerHTML = '<span>46.6863° N, 7.8632° E</span>';
stub.add('settings-button', { parent: 'map-screen', text: 'Settings' });
stub.add('sun-panel', { parent: 'map-screen' });
stub.style('sun-panel', 'height: auto');
listen(stub.el('sun-panel'), 'click');
stub.el('sun-panel').innerHTML = '<button type="button">Open</button>';
// A hidden button is no control on the screen.
stub.add('now-button', { parent: 'map-screen', text: 'Now' });
stub.show('now-button', false);
// A row that reacts to a tap, and a line with a link.
stub.add('legend-shade', { parent: 'map-screen', text: 'Shade' });
listen(stub.el('legend-shade'), 'click');
stub.add('attribution-map', { parent: 'map-screen' });
stub.style('attribution-map', 'height: auto; width: 200px');
stub.el('attribution-map').innerHTML = 'Map style: <a href="https://opentopomap.org">OpenTopoMap</a>';
