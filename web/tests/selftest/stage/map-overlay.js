// The map of 400 × 850 pt with the overlay canvas at 2 pixels per pt and 60 % opacity: shade on the left
// half, sun on the top right, the unknown hatching on the bottom right. Red is drawn where 6.12 leaves the
// pixels out: under the crosshair, along the sun line (east, 100 pt) and under `#settings-button`.
// With `window.__mapAllShade` set first (map-overlay-shade.js), the whole canvas is shade.
const stub = window.__stub;
const plain = 'outline: none; min-width: 0; margin: 0; padding: 0; border: 0; box-sizing: border-box';
for (const element of document.querySelectorAll('#stub > [data-testid]')) element.hidden = true;
const place = (id, css) => {
  stub.show(id, true);
  stub.style(id, `position: fixed; ${plain}; ${css}`);
};
place('map', 'left: 0; top: 0; width: 400px; height: 850px; background: #FFFFFF');
place('overlay-layer', 'left: 0; top: 0; width: 400px; height: 850px; opacity: 0.6');
place('crosshair', 'left: 190px; top: 415px; width: 20px; height: 20px');
place('sun-line', 'left: 200px; top: 424px; width: 100px; height: 2px');
stub.attr('sun-line', 'data-azimuth', '90');
stub.attr('sun-line', 'data-length', '100');
place('settings-button', 'left: 340px; top: 20px; width: 40px; height: 40px; background: #FFFFFF');
const canvas = stub.el('overlay-layer');
canvas.width = 800;
canvas.height = 1700;
const c = canvas.getContext('2d');
c.scale(2, 2);
c.fillStyle = '#3A6496';
if (window.__mapAllShade) c.fillRect(0, 0, 400, 850);
else {
  c.fillRect(0, 0, 200, 850);
  c.save();
  c.beginPath();
  c.rect(200, 425, 200, 425);
  c.clip();
  c.fillStyle = '#E1E6EB';
  c.fillRect(200, 425, 200, 425);
  c.strokeStyle = '#66717D';
  c.lineWidth = 3;
  for (let k = -850; k < 850; k += 8) {
    c.beginPath();
    c.moveTo(200 + k, 850);
    c.lineTo(200 + k + 425, 425);
    c.stroke();
  }
  c.restore();
}
c.fillStyle = '#FF0000';
c.fillRect(195, 420, 10, 10);
c.fillRect(205, 424, 95, 2);
c.fillRect(345, 25, 30, 30);
const camera = { centre: { lat: 46.6863, lon: 7.8632 }, zoom: 12 };
stub.provide({ camera: () => ({ ...camera, bearing: 0, tilt: 0 }) });
