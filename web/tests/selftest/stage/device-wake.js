// Asks for a screen wake lock at the load and at every change of visibility, and shows in #debug-box what
// happened: held, released by the browser, refused, or not offered. A request while hidden is refused.
const stub = window.__stub;
const { platform } = stub;
const log = [];
const show = () => stub.text('debug-box', log.join(', '));
const request = async () => {
  if (!('wakeLock' in navigator)) {
    log.push('not offered');
    return show();
  }
  try {
    const sentinel = await platform.busy.during('the stage requests a wake lock', navigator.wakeLock.request('screen'));
    log.push('held');
    sentinel.addEventListener('release', () => {
      log.push(`released while ${document.visibilityState}`);
      show();
    });
  } catch (error) {
    log.push(`refused: ${error.name}`);
  }
  show();
};
document.addEventListener('visibilitychange', () => {
  void request();
});
await request();
