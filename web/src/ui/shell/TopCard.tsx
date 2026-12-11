/**
 * The top card of the map screen: the first-run hint (MAP-14, UI-20) or the attribution card
 * (ABOUT-1, UI-50), and the attribution button. Links open in a new tab (WEB-16) and keep the
 * referrer (NET-2 is about requests; `noopener` alone keeps the opener out).
 *
 * A card that leaves while it holds the focus hands it to the attribution button that takes its
 * place (WEB-11, UI-38), so that the keyboard does not start over at the page's top (review B3).
 */
import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { AttributionLine, TextRun } from '../../core/text/attribution';
import { ATTRIBUTION_LINES } from '../../core/text/attribution';
import { useApp } from '../context';
import { Icon } from '../icons/Icon';

function Link({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener">
      {children}
    </a>
  );
}

function runs(part: readonly TextRun[]) {
  return part.map((run) => (run.href === undefined ? run.text : <Link href={run.href}>{run.text}</Link>));
}

/**
 * One of ABOUT-1's lines. Each part of a line in parts is an inline block, so that a line that does
 * not fit breaks right after the `|` and a part that still does not fit wraps between words (UI-50).
 */
function Line({ line }: { line: AttributionLine }) {
  if (line.length === 1) return <p>{runs(line[0] ?? [])}</p>;
  return (
    <p>
      {line.map((part, i) => (
        <>
          {i > 0 && ' '}
          <span class="attribution-part">{runs(part)}</span>
        </>
      ))}
    </p>
  );
}

/** ABOUT-1's two lines with their links. */
export function AttributionLines() {
  return (
    <div class="attribution-lines">
      {ATTRIBUTION_LINES.map((line, i) => (
        <Line key={i} line={line} />
      ))}
    </div>
  );
}

/**
 * The element's focus goes to `next` when the element leaves while it holds the focus: after the
 * render that removes it, which is also the one that shows the attribution button.
 */
function useFocusHandover<T extends HTMLElement>(next: RefObject<HTMLElement | null>): RefObject<T | null> {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (el !== null && el.contains(document.activeElement)) queueMicrotask(() => next.current?.focus());
    };
  }, [next]);
  return ref;
}

export function FirstRunHint({ focusNext }: { focusNext: RefObject<HTMLElement | null> }) {
  const { topCard } = useApp();
  const ref = useFocusHandover<HTMLElement>(focusNext);
  return (
    // Its own border box is its visible bounds, not that of the button marked inside it (BOUNDS_MARKER).
    <section
      class="top-card first-run-hint"
      data-testid="first-run-hint"
      data-visible-bounds
      aria-label="First-run hint"
      ref={ref}
    >
      <p class="hint-text">Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.</p>
      <AttributionLines />
      <div class="card-actions">
        <button
          type="button"
          class="primary-button"
          data-testid="first-run-hint-got-it"
          onClick={() => topCard.dismissHint()}
        >
          <span class="primary-button-face" data-visible-bounds>
            Got it
          </span>
        </button>
      </div>
    </section>
  );
}

/**
 * The card, expanded. While the keyboard focus is in it or a hovering pointer rests on it, its 5 s
 * stand still (architecture G4, WCAG 2.2.1): a focus that a tap or a click gives is no keyboard
 * focus (`:focus-visible`), and a touch does not hover.
 */
export function AttributionCard({ focusNext }: { focusNext: RefObject<HTMLElement | null> }) {
  const { topCard } = useApp();
  const ref = useFocusHandover<HTMLElement>(focusNext);
  const hold = useRef({ focus: false, pointer: false });
  const report = () => topCard.holdCard(hold.current.focus || hold.current.pointer);
  useLayoutEffect(() => () => topCard.holdCard(false), [topCard]);
  return (
    <section
      class="top-card attribution-card"
      data-testid="attribution"
      aria-label="Map attribution"
      ref={ref}
      onFocusIn={(event) => {
        hold.current.focus = event.target instanceof Element && event.target.matches(':focus-visible');
        report();
      }}
      onFocusOut={(event) => {
        if (event.relatedTarget instanceof Node && ref.current?.contains(event.relatedTarget)) return;
        hold.current.focus = false;
        report();
      }}
      onPointerEnter={(event) => {
        hold.current.pointer = event.pointerType !== 'touch';
        report();
      }}
      onPointerLeave={() => {
        hold.current.pointer = false;
        report();
      }}
    >
      <AttributionLines />
    </section>
  );
}

/** UI-12: a 32 pt circle in a 48 × 48 pt touch box. */
export function AttributionButton({ buttonRef }: { buttonRef: RefObject<HTMLButtonElement | null> }) {
  const { topCard } = useApp();
  return (
    <button
      type="button"
      class="attribution-button"
      data-testid="attribution-button"
      data-symbol="info"
      aria-label="Map attribution"
      ref={buttonRef}
      onClick={() => topCard.expand()}
    >
      <span class="attribution-circle" data-visible-bounds>
        <Icon name="info" size={20} />
      </span>
    </button>
  );
}
