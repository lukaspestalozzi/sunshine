import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import type { Trail } from '../platform/port';
import { type PageStep, topPage } from '../state/trail';
import { Icon } from './Icon';
import { layout } from './layout';
import { texts } from './texts';

interface PageProps {
  readonly step: PageStep;
  readonly title: string;
  readonly trail: Trail;
  readonly children: ComponentChildren;
}

/** A page over the window or, in the wide layout, a panel beside the map (VIEW-1, DESIGN.md). */
export function Page({ step, title, trail, children }: PageProps) {
  const id = useId();
  const steps = trail.steps.value;
  const isPanel = layout.value.shape === 'wide';
  return (
    <section
      class="page"
      data-open={steps.includes(step)}
      inert={topPage(steps) !== step}
      aria-labelledby={id}
      onFocusIn={showInFull}
    >
      <header>
        <button type="button" class="back" aria-label={isPanel ? texts.close : texts.back} onClick={trail.back}>
          <Icon name={isPanel ? 'close' : 'arrow_back'} />
        </button>
        <h1 id={id} tabIndex={-1}>
          {title}
        </h1>
      </header>
      {children}
    </section>
  );
}

/**
 * Firefox leaves a control where it is that the header hides in part. Under a mouse button nothing may move, nor when only
 * the window gets the focus back, as with the first touch after a return to a phone app: then the focus comes from nowhere.
 */
export function showInFull({ target, relatedTarget }: FocusEvent): void {
  const control = target as HTMLElement;
  if (relatedTarget && control.matches(':focus-visible') && !control.closest('header')) control.scrollIntoView({ block: 'nearest' });
}
