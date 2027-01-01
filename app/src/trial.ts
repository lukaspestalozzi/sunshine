// TEMP: a trial on the iPhone of a drag that begins between the sun's path and the ridge. Not for main.
// Its styles stand at the end of app.css: the page takes no styles from a script.
// The page itself gets no listener from this file, unless a variant asks for one: the drag's own code calls `note`, and
// "Now" calls `next`.
const VARIANTS = [...Array(11).fill('L0'), ...Array(4).fill('pointer'), ...Array(4).fill('L0'), ...Array(4).fill('watch'), 'L0'];
const POINTER = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'];
const TOUCH = ['touchstart', 'touchmove', 'touchend', 'touchcancel'];
const out = document.createElement('p');
out.className = 'trial';
document.body.append(out);
let step = 0;
let events: string[] = [];
let added: [EventTarget, string][] = [];
const nothing = () => {};
const watch = (event: Event) => note(`w-${event.type}:${nameOf(event.target)}#${(event as PointerEvent).pointerId ?? ''}`);
const show = () => {
  out.textContent = `TRIAL ${step} ${VARIANTS[step] ?? 'end'} ${events.join(' ')}`;
};

export const nameOf = (target: EventTarget | null) =>
  target instanceof Element ? `${target.tagName.toLowerCase()}.${(target.getAttribute('class') ?? '').split(' ')[0]}` : '?';

export function note(text: string): void {
  const last = events.at(-1) ?? '';
  const [, same, count] = last.match(/^(.*)x(\d+)$/) ?? [];
  if (same === text) events[events.length - 1] = `${text}x${Number(count) + 1}`;
  else if (last === text) events[events.length - 1] = `${text}x2`;
  else events.push(text);
  show();
}

function listen(target: EventTarget | null, types: string[]): void {
  if (!target) return note('no-target');
  for (const type of types) {
    target.addEventListener(type, nothing, { capture: true, passive: true });
    added.push([target, type]);
  }
}

export function next(): void {
  step++;
  events = [];
  for (const [target, type] of added) {
    target.removeEventListener(type, nothing, { capture: true });
    target.removeEventListener(type, watch, { capture: true });
  }
  added = [];
  const variant = VARIANTS[step];
  if (variant === 'all') listen(window, [...POINTER, ...TOUCH]);
  if (variant === 'pointer') listen(window, POINTER);
  if (variant === 'touch') listen(window, TOUCH);
  if (variant === 'reach') listen(document.querySelector('.ridge .reach'), ['touchstart']);
  if (variant === 'picture') listen(document.querySelector('.picture'), ['touchstart']);
  if (variant === 'watch') {
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel']) {
      window.addEventListener(type, watch, { capture: true, passive: true });
      added.push([window, type]);
    }
  }
  show();
}
show();
