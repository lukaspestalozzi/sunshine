// The helpers of the network self-test (tests/selftest/network.feature, requests.feature): a request
// through the page's own network (the platform's `net.get`, as the app makes it) whose outcome an
// element of the stub shows, as the page saw it. Run before the other network-* stage scripts.
//
//   window.__ask(id, url, { cache, headers, body })   shows in `#id`: `waiting`, then the status, the
//       listed headers that the page can read (`name: value`, those that are there) and a summary of the
//       body: `json` (`n places: ...` or `no JSON`), `image` (`w × h`, or `no image`), `height` (`w × h, h m`
//       of the top-left Terrarium pixel of a WebP, or `no WebP`), `size` (`n bytes, w × h`); or `failed: <kind>` for a failure.
//   window.__onTap(id, action)                         runs the action on a tap of `#id`.
const { platform } = window.__stub;
const stub = window.__stub;

const image = async (bytes) => {
  try {
    return await createImageBitmap(new Blob([bytes]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  } catch {
    return null;
  }
};

const summary = async (answer, body) => {
  if (body === 'json') {
    let json;
    try {
      json = JSON.parse(new TextDecoder().decode(answer.bytes));
    } catch {
      return 'no JSON';
    }
    const places = json.features.map((f) => {
      const [lon, lat] = f.geometry.coordinates;
      return `${f.properties.name ?? '?'} ${f.properties.osm_type}${f.properties.osm_id} at ${lat}, ${lon}`;
    });
    return `${places.length} places${places.length > 0 ? `: ${places.join('; ')}` : ''}`;
  }
  const bytes = answer.bytes;
  const webp = String.fromCharCode(...bytes.subarray(0, 4), ...bytes.subarray(8, 12)) === 'RIFFWEBP';
  if (body === 'height' && !webp) return 'no WebP';
  const bitmap = await image(bytes);
  const size = bitmap === null ? 'no image' : `${bitmap.width} × ${bitmap.height}`;
  if (body === 'size') return `${answer.bytes.length} bytes, ${size}`;
  if (body !== 'height' || bitmap === null) return size;
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d', { colorSpace: 'srgb' });
  context.drawImage(bitmap, 0, 0);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return `${size}, ${r * 256 + g + b / 256 - 32768} m`;
};

const describe = async (answer, options) => {
  const parts = [String(answer.status)];
  for (const name of options.headers ?? []) {
    const value = answer.header(name);
    if (value !== null) parts.push(`${name}: ${value}`);
  }
  let text = parts.join(' ');
  if (options.body !== undefined && answer.status === 200) text += `, ${await summary(answer, options.body)}`;
  return text;
};

window.__ask = (id, url, options = {}) => {
  stub.text(id, 'waiting');
  const request = platform.net.get(url, options.cache === undefined ? {} : { cache: options.cache });
  // Waiting for the answer is not busy (the server may hold it); reading it is.
  return request.then(
    (answer) =>
      platform.busy.during(
        'the stage reads an answer',
        describe(answer, options).then((text) => stub.text(id, text)),
      ),
    (error) => stub.text(id, `failed: ${error.kind}`),
  );
};

window.__onTap = (id, action) => stub.el(id).addEventListener('click', action);
