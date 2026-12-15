// Shows the device as the page sees it, and shows it again at every change that the page hears (a resize, a
// change of visibility or of a media query) and every 500 ms of S, for the changes that send no event (the
// zone, the text size):
//   #details-time-zone   the zone of `Intl`
//   #coordinates-text    the window in CSS px and `devicePixelRatio`
//   #details-altitude    `env(safe-area-inset-*)`
//   #details-sunrise     the size of 1 rem, the root's font size being the browser's (`medium`)
//   #details-sunset      `prefers-reduced-motion` and `prefers-color-scheme`
//   #date-button         the locale of `Intl`, its hour cycle and the hour 15 as it formats it
//   #details-civil-dawn  `document.visibilityState` and `document.hidden`
//   #now-button          whether `navigator.wakeLock` is there
const stub = window.__stub;
const { platform } = stub;
// The stub's own style sets the root's font in px: 1 rem is the browser's font size only with `medium`.
document.documentElement.style.fontSize = 'medium';
const probe = document.createElement('div');
probe.style.cssText =
  'position: fixed; left: 0; top: 0; width: 1rem; height: 0; visibility: hidden; box-sizing: content-box; ' +
  'padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
document.body.append(probe);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const dark = window.matchMedia('(prefers-color-scheme: dark)');
const show = () => {
  const style = window.getComputedStyle(probe);
  stub.text('details-time-zone', new Intl.DateTimeFormat().resolvedOptions().timeZone);
  stub.text(
    'coordinates-text',
    `${window.innerWidth} × ${window.innerHeight} px, ${window.devicePixelRatio} px per pt`,
  );
  stub.text(
    'details-altitude',
    `T ${style.paddingTop} B ${style.paddingBottom} L ${style.paddingLeft} R ${style.paddingRight}`,
  );
  stub.text('details-sunrise', `1 rem is ${style.width}`);
  stub.text('details-sunset', `${reduced.matches ? 'reduced motion' : 'motion'}, ${dark.matches ? 'dark' : 'light'}`);
  const hours = new Intl.DateTimeFormat(undefined, { hour: 'numeric', timeZone: 'UTC' });
  stub.text(
    'date-button',
    `${navigator.language}, ${hours.resolvedOptions().hourCycle}, ${hours.format(Date.UTC(2025, 11, 21, 15))}`,
  );
  stub.text('details-civil-dawn', `${document.visibilityState}, hidden ${document.hidden}`);
  stub.text('now-button', 'wakeLock' in navigator ? 'wake lock offered' : 'no wake lock');
};
show();
window.addEventListener('resize', show);
document.addEventListener('visibilitychange', show);
reduced.addEventListener('change', show);
dark.addEventListener('change', show);
const again = () => {
  show();
  platform.clock.setTimeout(again, 500, 'the stage shows the device again');
};
platform.clock.setTimeout(again, 500, 'the stage shows the device again');
