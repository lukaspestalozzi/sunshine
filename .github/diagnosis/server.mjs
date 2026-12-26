// TEMPORARY. Serves pages that use ever more of WebGL and prints what they report.
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

const page = (body) => `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body,div,canvas{margin:0;width:100%;height:100%;position:absolute}</style><script>
const name = location.pathname; const t0 = performance.now(); let frames = 0;
const say = (text) => fetch('/report', { method: 'POST', body: name + ' ' + Math.round(performance.now() - t0) + ' ms: ' + text });
say('start'); addEventListener('error', (e) => say('ERROR ' + e.message)); addEventListener('unhandledrejection', (e) => say('REJECTED ' + e.reason));
for (const s of [1, 3, 6, 10, 15]) setTimeout(() => say('alive, frames ' + frames), s * 1000);
</script>${body}`;

const gl = (kind, options, scale, draw) => page(`<canvas id=c></canvas><script>
const c = document.getElementById('c'); c.width = innerWidth * ${scale}; c.height = innerHeight * ${scale};
c.addEventListener('webglcontextlost', () => say('CONTEXT LOST'));
const gl = c.getContext('${kind}', ${JSON.stringify(options)});
say(gl ? c.width + ' x ' + c.height + ' ' + gl.getParameter(gl.VERSION) : 'no context');
let program;
if (${draw}) {
  const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) say(gl.getShaderInfoLog(s)); return s; };
  program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 v; void main() { v = p; gl_Position = vec4(p, 0, 1); }'));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, 'precision mediump float; varying vec2 v; uniform sampler2D t; void main() { gl_FragColor = texture2D(t, v * 0.5 + 0.5); }'));
  gl.linkProgram(program); gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,0,1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255,0,0,255,0,255,0,255,0,0,255,255,255,255,0,255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
}
(function frame() { frames++; gl.clearColor(0, 0.6, 0.3, 1); gl.clear(gl.COLOR_BUFFER_BIT); if (program) gl.drawArrays(gl.TRIANGLES, 0, 3); requestAnimationFrame(frame); })();
setTimeout(() => { const p = new Uint8Array(4); gl.readPixels(c.width >> 1, c.height >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); say('pixel ' + p + ' error ' + gl.getError()); }, 2000);
</script>`);

const map = (options, layers) => page(`<div id=m></div><link rel=stylesheet href=/maplibre/maplibre-gl.css><script type=module>
import { Map } from '/maplibre/maplibre-gl.mjs';
const map = new Map({ container: 'm', interactive: false, attributionControl: false, center: [8.2275, 46.8182], zoom: 10, ...${JSON.stringify(options)},
  style: { version: 8, sources: { map: { type: 'raster', tiles: [location.origin + '/tile/{z}/{x}/{y}'], tileSize: 256 } },
    layers: [{ id: 'fog', type: 'background', paint: { 'background-color': '#7799bb' } }, ...${JSON.stringify(layers)}] } });
map.on('render', () => frames++); map.on('error', (e) => say('MAP ERROR ' + e.error?.message));
map.on('webglcontextlost', () => say('CONTEXT LOST')); map.on('load', () => { say('loaded'); setInterval(() => map.jumpTo({ center: [8.2275 + Math.sin(performance.now() / 1000) / 50, 46.8182] }), 100); });
</script>`);
const raster = [{ id: 'map', type: 'raster', source: 'map', paint: { 'raster-fade-duration': 0 } }];

const pages = {
  '/1-no-webgl': page('<h1>Hello</h1>'),
  '/2-webgl1-clear-small': gl('webgl', {}, 0.25, false),
  '/3-webgl2-clear': gl('webgl2', {}, 3, false),
  '/4-webgl2-draw': gl('webgl2', {}, 3, true),
  '/5-webgl2-as-maplibre': gl('webgl2', { alpha: true, depth: true, stencil: true, antialias: false, desynchronized: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false, preserveDrawingBuffer: false }, 3, true),
  '/6-map-background': map({}, []),
  '/7-map-raster-pixel-ratio-1': map({ pixelRatio: 1 }, raster),
  '/8-map-raster': map({}, raster),
};
const types = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', woff2: 'font/woff2', png: 'image/png', json: 'application/json' };
const tile = readFileSync(process.argv[2]);

createServer((request, response) => {
  const path = new URL(request.url, 'http://x').pathname;
  if (path === '/report') {
    let body = '';
    request.on('data', (d) => { body += d; }).on('end', () => { console.log(new Date().toISOString().slice(11, 19), body); response.end(); });
  } else if (pages[path]) response.setHeader('content-type', 'text/html').end(pages[path]);
  else if (path.startsWith('/tile/')) response.setHeader('content-type', 'image/png').end(tile);
  else {
    const file = path.startsWith('/maplibre/') ? join('app/node_modules/maplibre-gl/dist', path.slice(10)) : join('app/dist', path === '/9-website/' ? 'index.html' : path.replace('/9-website/', ''));
    if (!existsSync(file)) { console.log('404', path); response.writeHead(404).end(); return; }
    response.setHeader('content-type', types[file.split('.').pop()] ?? 'application/octet-stream');
    createReadStream(file).pipe(response);
  }
}).listen(9000);
