// Shows S at the load, the number of the load in this tab, and the device as the page sees it.
const stub = window.__stub;
const loads = Number(window.sessionStorage.getItem('stage-loads') ?? '0') + 1;
window.sessionStorage.setItem('stage-loads', String(loads));
stub.text('selected-time', new Date(stub.platform.clock.now()).toISOString());
stub.text('sun-state', `load ${loads} of this tab`);
stub.text('details-time-zone', new Intl.DateTimeFormat().resolvedOptions().timeZone);
stub.text(
  'debug-box',
  `${window.innerWidth} × ${window.innerHeight} pt, ${window.devicePixelRatio} px per pt, ${navigator.language}, ` +
    `${navigator.maxTouchPoints > 0 ? 'touch' : 'no touch'}, ${navigator.onLine ? 'online' : 'offline'}`,
);
