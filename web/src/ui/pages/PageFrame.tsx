/**
 * The frame of a page (UI-26): the whole window in Paper, a fixed top bar with the back arrow and
 * the title, content below it at most 600 pt wide. The Search page's top bar holds the search field
 * instead of a title (UI-31).
 */
import type { ComponentChildren } from 'preact';
import { useApp } from '../context';
import { Icon } from '../icons/Icon';

export interface PageFrameProps {
  /** The page's test id; the back arrow is `<id>-back`, the title `<id>-title` (UI-49). */
  readonly id: string;
  readonly backId: string;
  readonly title?: string;
  readonly titleId?: string;
  readonly hidden: boolean;
  /** What the top bar holds after the back arrow, in place of a title (UI-31). */
  readonly bar?: ComponentChildren;
  readonly children?: ComponentChildren;
}

export function BackArrow({ testId }: { testId: string }) {
  const { navigation } = useApp();
  return (
    <button
      type="button"
      class="round-button back-arrow"
      data-testid={testId}
      aria-label="Back"
      onClick={() => navigation.back()}
    >
      <Icon name="arrow_back" />
    </button>
  );
}

export function PageFrame(props: PageFrameProps) {
  return (
    <section class="page" data-testid={props.id} hidden={props.hidden}>
      <header class="top-bar">
        <BackArrow testId={props.backId} />
        {props.title !== undefined && (
          // Focused when the page opens (./screen-focus.ts); not a Tab stop.
          <h1 class="page-title" data-testid={props.titleId} tabIndex={-1}>
            {props.title}
          </h1>
        )}
        {props.bar}
      </header>
      <div class="page-scroll">
        <div class="page-content">{props.children}</div>
      </div>
    </section>
  );
}
