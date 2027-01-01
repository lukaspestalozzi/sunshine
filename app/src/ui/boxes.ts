import { computed, type ReadonlySignal, signal } from '@preact/signals';

/** What floats on the map. */
export type BoxName = 'room' | 'pill' | 'search' | 'settings' | 'overlay' | 'location' | 'layers' | 'information' | 'notice' | 'crosshair' | 'label' | 'card' | 'debug';

const elements = new Map<BoxName, Element>();
const changes = signal(0);
const observer = new ResizeObserver(() => {
  changes.value++;
});
const refs = new Map<BoxName, (element: Element | null) => void>();

/** The `ref` of an element whose place on the screen others need. */
export function box(name: BoxName): (element: Element | null) => void {
  const known = refs.get(name);
  if (known) return known;
  const ref = (element: Element | null) => {
    const before = elements.get(name);
    if (before) observer.unobserve(before);
    if (element) {
      elements.set(name, element);
      observer.observe(element);
    } else {
      elements.delete(name);
      changes.value++;
    }
  };
  refs.set(name, ref);
  return ref;
}

/** To call when the page has taken the layout of another window: its boxes have moved, also those that keep their size. */
export const measureBoxes = () => {
  changes.value++;
};

/** Where they stand in the window. One that moves does so because the window or another one has changed its size. */
export const boxes: ReadonlySignal<ReadonlyMap<BoxName, DOMRect>> = computed(() => {
  changes.value;
  return new Map([...elements].map(([name, element]) => [name, element.getBoundingClientRect()]));
});
