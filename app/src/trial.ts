// TEMP: a trial on the iPhone of the gap between the sun's path and the ridge. Not for main.
const VARIANTS = ['v0', 'v0', 'v1', 'v2', 'v3'];
// Its styles stand at the end of app.css: the page takes no styles from a script.
const out = document.createElement('p');
out.className = 'trial';
document.body.append(out);
let clicks = 0;
let events: string[] = [];
const show = () => {
  out.textContent = `TRIAL ${VARIANTS[clicks] ?? 'end'} ${events.join(' ')}`;
};
const nameOf = (target: EventTarget | null) =>
  target instanceof Element ? `${target.tagName.toLowerCase()}.${(target.getAttribute('class') ?? '').split(' ')[0]}` : '?';
const note = (text: string) => {
  const last = events.at(-1) ?? '';
  const [, same, count] = last.match(/^(.*)x(\d+)$/) ?? [];
  if (same === text) events[events.length - 1] = `${text}x${Number(count) + 1}`;
  else if (last === text) events[events.length - 1] = `${text}x2`;
  else events.push(text);
  show();
};
const TYPES = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'click'];
for (const type of TYPES) {
  window.addEventListener(
    type,
    (event) => {
      const at = type === 'pointerdown' ? `@${Math.round((event as PointerEvent).clientX)},${Math.round((event as PointerEvent).clientY)}` : '';
      note(`${type}:${nameOf(event.target)}${at}`);
      if (type !== 'click' || !(event.target instanceof Element)) return;
      if (event.target.closest('button')?.textContent?.trim() !== 'Now') return;
      clicks++;
      events = [];
      document.documentElement.dataset.trial = VARIANTS[clicks] ?? 'end';
      show();
    },
    { capture: true, passive: true },
  );
}
document.documentElement.dataset.trial = 'v0';
show();
