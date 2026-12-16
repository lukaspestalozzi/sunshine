// The page asks for a screen wake lock, and releases it at 5 s. Where the harness's wake lock stand-in is
// not installed, a stand-in of the stage records the requests and releases in the same form (D5.5).
const world = window.__sunshineWorld;
if (typeof world?.wakeLock?.log !== 'function') {
  const log = [];
  world.wakeLock = { log: () => log };
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: {
      request: async () => {
        log.push({ kind: 'request', at: window.__stub.platform.clock.now() });
        return { release: async () => log.push({ kind: 'release', at: window.__stub.platform.clock.now() }) };
      },
    },
  });
}
const done = window.__stub.platform.busy.begin('the wake lock of the stage');
const sentinel = await navigator.wakeLock.request('screen').finally(done);
window.__stub.platform.clock.setTimeout(() => sentinel.release(), 5000, 'the release of the stage');
