// TEMPORARY: what the page knows when the map asks for no tiles.
(() => {
  const d = { frames: 0, fetches: 0, answers: 0, failures: 0, lost: 0, restored: 0, contexts: [], errors: [], pointers: 0, shown: [], resizes: 0 };
  let gl = null;
  const frame = () => { d.frames++; requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  addEventListener('error', (e) => d.errors.push(String(e.message)));
  addEventListener('unhandledrejection', (e) => d.errors.push('R ' + String(e.reason)));
  const error = console.error;
  console.error = (...a) => { d.errors.push('C ' + a.map(String).join(' ')); error(...a); };
  document.addEventListener('visibilitychange', () => d.shown.push(document.visibilityState + '@' + Math.round(performance.now())));
  addEventListener('resize', () => d.resizes++);
  addEventListener('pointerdown', () => d.pointers++, true);
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const context = get.call(this, type, ...rest);
    if (type.startsWith('webgl')) {
      d.isLate = getComputedStyle(document.documentElement).getPropertyValue('--fog') === '';
      d.contexts.push(type + (context ? ' yes' : ' NO') + '@' + Math.round(performance.now()));
      gl = context ?? gl;
      this.addEventListener('webglcontextlost', () => d.lost++);
      this.addEventListener('webglcontextrestored', () => d.restored++);
    }
    return context;
  };
  const real = window.fetch;
  window.fetch = (...a) => {
    if (!String(a[0]).includes('tiles/map')) return real(...a);
    d.fetches++;
    const answer = real(...a);
    answer.then(() => d.answers++, () => d.failures++);
    return answer;
  };
  const started = performance.now();
  setTimeout(() => {
    if (d.answers > 0 && !d.isLate) return;
    const p = document.createElement('p');
    p.style.cssText = 'position:fixed;left:0;bottom:0;margin:0;font:10px/1.2 monospace;background:#fff;pointer-events:none;word-break:break-all;z-index:9';
    document.documentElement.append(p);
    setInterval(() => {
      const canvas = document.querySelector('canvas');
      p.textContent = 'DIAG ' + JSON.stringify({ ...d, now: Math.round(performance.now() - started), state: document.visibilityState,
        size: [innerWidth, innerHeight], canvas: canvas && [canvas.width, canvas.height], isLost: gl?.isContextLost(), error: gl?.getError(),
        online: window.sunshineOnline });
    }, 1000);
  }, 3000);
})();
