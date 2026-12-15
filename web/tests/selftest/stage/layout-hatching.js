// Hatching: `#legend-unknown-swatch` drawn pixel by pixel on a canvas (2 pt of Hatch in every 8 pt, at 45°,
// exactly), `#legend-shade-swatch` smoothed lines with rounded corners, `#time-tape-strip` level stripes,
// the overlay plain Fog.
const stub = window.__stub;
const canvas = stub.add('legend-unknown-swatch', { tag: 'canvas' });
canvas.width = 40;
canvas.height = 40;
canvas.style.cssText =
  'position: fixed; left: 20px; top: 300px; width: 40px; height: 40px; min-width: 0; outline: none';
const context = canvas.getContext('2d');
const image = context.createImageData(40, 40);
for (let y = 0; y < 40; y++) {
  for (let x = 0; x < 40; x++) {
    const hatch = (x + y) % 8 < 2;
    const at = (y * 40 + x) * 4;
    image.data.set(hatch ? [0x66, 0x71, 0x7d, 255] : [0xe1, 0xe6, 0xeb, 255], at);
  }
}
context.putImageData(image, 0, 0);
const swatch = (id, top, background) =>
  stub.style(
    id,
    `display: block; position: fixed; left: 100px; top: ${top}px; width: 40px; height: 40px; min-width: 0; outline: none; ${background}`,
  );
const smooth = stub.add('legend-shade-swatch', { tag: 'canvas' });
smooth.width = 40;
smooth.height = 40;
smooth.style.cssText =
  'position: fixed; left: 100px; top: 300px; width: 40px; height: 40px; min-width: 0; outline: none; border-radius: 6px';
const pen = smooth.getContext('2d');
pen.fillStyle = '#E1E6EB';
pen.fillRect(0, 0, 40, 40);
pen.strokeStyle = '#66717D';
pen.lineWidth = 1.7;
for (let c = -8; c <= 88; c += 8) {
  pen.beginPath();
  pen.moveTo(c + 0.3, 0);
  pen.lineTo(c + 0.3 - 40, 40);
  pen.stroke();
}
swatch('time-tape-strip', 380, 'background: repeating-linear-gradient(0deg, #66717D 0 2px, #E1E6EB 2px 8px)');
swatch('overlay-layer', 460, 'background: #E1E6EB');
