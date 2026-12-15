// Asks for three elevation tiles around Interlaken, at zoom 14, 12 and 10, at the launch and again on
// a tap of `#now-button`, and shows how each was answered: the status, and for a 200 the lowest and
// highest Terrarium height of the tile as the browser decodes it; the size of the zoom-14 tile.
// A tap of `#settings-button` asks for an elevation tile that no pinned set holds.
const { platform } = window.__stub;
const stub = window.__stub;
const ELEVATION = 'https://tiles.mapterhorn.com';
const TILES = [
  ['details-altitude', '14/8549/5783'],
  ['details-day-length', '12/2137/1445'],
  ['details-sunrise', '10/534/361'],
];

/** The lowest and highest height of a WebP tile of Terrarium heights (TERR-1), decoded by the browser. */
async function range(bytes) {
  const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  const data = context.getImageData(0, 0, bitmap.width, bitmap.height).data;
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < data.length; i += 4) {
    const h = data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768;
    if (h < low) low = h;
    if (h > high) high = h;
  }
  return `${bitmap.width} × ${bitmap.height} px, ${low} m to ${high} m`;
}

async function ask(id, key) {
  stub.text(id, 'waiting');
  let answer;
  try {
    answer = await platform.net.get(`${ELEVATION}/${key}.webp`);
  } catch (error) {
    stub.text(id, `failed: ${error.kind ?? error.message}`);
    return;
  }
  const done = platform.busy.begin('decoding a tile of the stage');
  try {
    if (key.startsWith('14/')) stub.text('details-sunset', `${answer.bytes.length} bytes`);
    stub.text(id, answer.status === 200 ? `200: ${await range(answer.bytes)}` : `${answer.status}`);
  } catch (error) {
    stub.text(id, `undecodable: ${error.message}`);
  } finally {
    done();
  }
}

const probe = () => {
  for (const [id, key] of TILES) ask(id, key);
};
probe();
stub.el('now-button').addEventListener('click', probe);
stub.el('settings-button').addEventListener('click', () => ask('details-civil-dawn', '14/8000/5000'));
