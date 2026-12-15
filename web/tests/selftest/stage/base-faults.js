// Elements whose tap does what a scenario must fail on (openspec/STEPS.md 4.7, 5.4, 5.5), and a
// request while the device is offline.
const { platform } = window.__stub;
const stub = window.__stub;
const onTap = (id, action) => stub.el(id).addEventListener('click', action);

// A request to a host that is none of the three servers.
onTap('settings-button', () => {
  platform.net.get('https://example.org/elsewhere').catch(() => {});
});
// An error that nothing catches.
onTap('now-button', () => {
  throw new Error('the stage throws');
});
// A rejection that nothing handles.
onTap('coordinates-label', () => {
  Promise.reject(new Error('the stage rejects'));
});
// An error that a worker does not catch. The worker's work is the app's work, as a job of the app's
// workers is (D5.1): busy from its start until its error has reached the page. Without that, the step
// could end before a slow machine has started the worker, and the error would come after it.
onTap('attribution-button', () => {
  const source = new Blob(['throw new Error("the worker of the stage throws");'], { type: 'text/javascript' });
  const done = platform.busy.begin('the worker of the stage');
  new Worker(URL.createObjectURL(source)).addEventListener('error', () => setTimeout(done, 0));
});
// Work that never ends.
onTap('date-button', () => {
  platform.busy.begin('the endless work of the stage');
});
// A timer that sets itself again every millisecond.
onTap('details-toggle', () => {
  const again = () => platform.clock.setTimeout(again, 1, 'the runaway timer of the stage');
  again();
});
// Offline: a request fails at once.
stub.text('offline-notice', 'online');
onTap('search-back', async () => {
  await window.__stage({ op: 'online', online: false });
  platform.net.get('https://photon.komoot.io/api/?q=offline').then(
    () => stub.text('offline-notice', 'answered'),
    () => stub.text('offline-notice', 'the request failed'),
  );
});
