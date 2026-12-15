// Shows S: at the load, and at the instants at which timers of 5 s and of 10 s fire.
const { platform } = window.__stub;
const iso = () => new Date(platform.clock.now()).toISOString();
window.__stub.text('selected-time', iso());
window.__stub.text('sun-state', 'waiting');
window.__stub.text('sunshine-headline', 'waiting');
platform.clock.setTimeout(() => window.__stub.text('sun-state', `5 s at ${iso()}`), 5000, 'the 5 s timer of the stage');
platform.clock.setTimeout(
  () => window.__stub.text('sunshine-headline', `10 s at ${iso()}`),
  10000,
  'the 10 s timer of the stage',
);
