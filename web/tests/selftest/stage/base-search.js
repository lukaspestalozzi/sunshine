// Sends the search `eig` 3 s after the load, and shows the instants at which timers fire that are
// set at its sending: after 0.4 s and after 0.6 s.
const { platform } = window.__stub;
const stub = window.__stub;
stub.text('search-notice', 'waiting');
stub.text('search-none-found', 'waiting');
platform.clock.setTimeout(
  () => {
    platform.net.get('https://photon.komoot.io/api/?q=eig').catch(() => {});
    platform.clock.setTimeout(() => stub.text('search-notice', '0.4 s after the search'), 400, 'a timer of the stage');
    platform.clock.setTimeout(
      () => stub.text('search-none-found', '0.6 s after the search'),
      600,
      'a timer of the stage',
    );
  },
  3000,
  'the search of the stage',
);
