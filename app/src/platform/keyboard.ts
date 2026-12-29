import { type ReadonlySignal, signal } from '@preact/signals';

/**
 * How much of the window the phone's keyboard covers, in pt from the lower edge, as the browser says it: the page keeps its
 * size, and the visible part of it gets lower.
 */
export function windowKeyboard(): ReadonlySignal<number> {
  const covered = signal(0);
  const visible = window.visualViewport;
  const measure = ({ scale, offsetTop, height }: VisualViewport) => {
    // A page that is zoomed in is seen in part only, too.
    const isZoomed = scale > 1.01;
    covered.value = isZoomed ? 0 : Math.max(0, Math.round(document.documentElement.clientHeight - offsetTop - height));
  };
  for (const change of ['resize', 'scroll']) visible?.addEventListener(change, () => measure(visible));
  return covered;
}
