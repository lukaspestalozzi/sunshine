// The primitives that every page and dialog uses: button, icon button, switch, slider, dialog, page
// frame and link (LOOK-1, LOOK-5, SITE-4; D4.11, D8). Each is the matching HTML element (SITE-4) with
// the test id it is given, a touch target of at least 48 × 48 pt (LOOK-5) and the visible focus of
// `base.css`. None of them moves: motion is only what LOOK-4 lists, and none of it is here.
//
// The look is in `base.css`, by the classes named here.

import type { ComponentChildren, JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { testStates, useApp } from './context.ts';
import { Icon, type IconName } from './Icon.tsx';

/** A button with its label. `filled` is the primary action: Sun with Ink text and an Ink edge (LOOK-1). */
export function Button(props: {
  testId: string;
  label: string;
  onClick(): void;
  disabled?: boolean;
  kind?: 'text' | 'filled';
}): JSX.Element {
  return (
    <button
      type="button"
      class={props.kind === 'filled' ? 'btn btn-filled' : 'btn'}
      data-testid={props.testId}
      disabled={props.disabled === true}
      onClick={() => props.onClick()}
    >
      {props.label}
    </button>
  );
}

/** A round button with an icon and a fixed accessible name (LOOK-5). `states` are readable states of 10.3. */
export function IconButton(props: {
  testId: string;
  icon: IconName;
  name: string;
  onClick(): void;
  states?: Record<string, string>;
  /** For a button that opens and closes something: whether it is open (`aria-expanded`). */
  expanded?: boolean;
  /** The touch target's size, where it is not the look's (at least 48 pt, LOOK-5). */
  target?: string;
}): JSX.Element {
  return (
    <button
      type="button"
      class="icon-btn"
      data-testid={props.testId}
      aria-label={props.name}
      title={props.name}
      aria-expanded={props.expanded === undefined ? undefined : props.expanded ? 'true' : 'false'}
      onClick={() => props.onClick()}
      style={props.target === undefined ? undefined : { '--target': props.target }}
      {...testStates(props.states ?? {})}
    >
      <Icon name={props.icon} />
    </button>
  );
}

/** `<button role="switch">` with `aria-checked` (D8): the label, then the switch's track. The whole row is
 *  the control. */
export function Switch(props: {
  testId: string;
  label: string;
  on: boolean;
  onChange(on: boolean): void;
}): JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      class="switch"
      aria-checked={props.on ? 'true' : 'false'}
      data-testid={props.testId}
      onClick={() => props.onChange(!props.on)}
    >
      <span class="switch-label">{props.label}</span>
      <span class="switch-track" aria-hidden="true">
        <span class="switch-thumb" />
      </span>
    </button>
  );
}

/** `<input type="range">` over the positions of `values`, whose `aria-valuetext` is the value as shown (D8).
 *  `onInput` follows the thumb; `onCommit` is called when the user lets go. */
export function Slider(props: {
  testId: string;
  valueTestId: string;
  label: string;
  values: readonly number[];
  value: number;
  valueText(v: number): string;
  onInput?(v: number): void;
  onCommit(v: number): void;
}): JSX.Element {
  const at = (event: Event): number | undefined =>
    props.values[Number((event.currentTarget as HTMLInputElement).value)];
  const shown = props.valueText(props.value);
  return (
    <div class="slider">
      <div class="slider-row">
        <span class="slider-label">{props.label}</span>{' '}
        <span class="slider-value" data-testid={props.valueTestId}>
          {shown}
        </span>
      </div>
      <input
        type="range"
        class="slider-input"
        data-testid={props.testId}
        aria-label={props.label}
        aria-valuetext={shown}
        min={0}
        max={Math.max(0, props.values.length - 1)}
        step={1}
        value={Math.max(0, props.values.indexOf(props.value))}
        onInput={(event) => {
          const v = at(event);
          if (v !== undefined) props.onInput?.(v);
        }}
        onChange={(event) => {
          const v = at(event);
          if (v !== undefined) props.onCommit(v);
        }}
      />
    </div>
  );
}

/**
 * A modal `<dialog>` (VIEW-1, SITE-4) that the router has open: its title, its content, then `Cancel` and
 * `OK`. `Cancel`, Escape, the browser's back and a tap outside the dialog all go one level back, which
 * closes it without a change (VIEW-2, INFO-4); `OK` does what the owner says, and the owner closes it.
 * The focus moves into the dialog when it opens and returns where it was when it closes.
 */
export function Dialog(props: {
  testId: string;
  title: string;
  children: ComponentChildren;
  ok?: { testId: string; onClick(): void };
  cancel?: { testId: string };
  /** Readable states of the dialog (D8 decision 8: the date dialog's `value`, `min` and `max`). */
  states?: Readonly<Record<string, string | null | undefined>>;
}): JSX.Element {
  const { router } = useApp();
  const element = useRef<HTMLDialogElement>(null);
  const gone = useRef(false);
  const { testId } = props;
  /** One level back, if this dialog is still the open one. */
  const dismiss = (): void => {
    if (!gone.current && router.dialog.value === testId) router.back();
  };
  // A layout effect runs in the render's own task, so the dialog is open when the app is next idle.
  useLayoutEffect(() => {
    const dialog = element.current;
    if (dialog === null) return;
    gone.current = false;
    const before = dialog.ownerDocument.activeElement;
    if (!dialog.open) dialog.showModal();
    return () => {
      gone.current = true;
      if (dialog.open) dialog.close();
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  const { ok, cancel } = props;
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: a click on the backdrop is a pointer's; Escape is the keyboard's way out
    <dialog
      ref={element}
      class="dialog"
      data-testid={testId}
      aria-label={props.title}
      {...testStates(props.states ?? {})}
      onCancel={(event) => {
        // Escape and the platform's close request: the router closes the dialog, with its history entry.
        event.preventDefault();
        dismiss();
      }}
      onClose={() => dismiss()}
      onClick={(event) => {
        // The dialog's own box is filled by its body: a click on the dialog itself is on the backdrop.
        if (event.target === event.currentTarget) dismiss();
      }}
    >
      <div class="dialog-body">
        <h2 class="dialog-title">{props.title}</h2>
        {props.children}
        {(cancel !== undefined || ok !== undefined) && (
          <div class="dialog-actions">
            {cancel && <Button testId={cancel.testId} label="Cancel" onClick={() => dismiss()} />}
            {ok && <Button testId={ok.testId} label="OK" kind="filled" onClick={() => ok.onClick()} />}
          </div>
        )}
      </div>
    </dialog>
  );
}

/**
 * A full-window page (VIEW-1) with its back arrow, which goes one level back (VIEW-2), and its title. A
 * page without a test id for its title shows none and carries the title as its name. The page is its
 * own scrolling element. When it opens, the focus moves to it unless something in it has taken it; when
 * it closes, the focus returns where it was.
 */
export function Page(props: {
  testId: string;
  backTestId: string;
  titleTestId?: string;
  title: string;
  children: ComponentChildren;
}): JSX.Element {
  const { router } = useApp();
  const element = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const page = element.current;
    if (page === null) return;
    const before = page.ownerDocument.activeElement;
    if (!page.contains(page.ownerDocument.activeElement)) (heading.current ?? page).focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement && before.isConnected && !page.contains(before)) {
        before.focus({ preventScroll: true });
      }
    };
  }, []);
  const titled = props.titleTestId !== undefined;
  return (
    <section
      ref={element}
      class="page"
      data-testid={props.testId}
      aria-label={titled ? undefined : props.title}
      aria-labelledby={titled ? `${props.testId}-heading` : undefined}
      tabIndex={-1}
    >
      <div class="page-inner">
        <header class="page-header">
          <IconButton testId={props.backTestId} icon="arrow_back" name="Back" onClick={() => router.back()} />
          {titled && (
            <h1
              ref={heading}
              id={`${props.testId}-heading`}
              class="page-title"
              data-testid={props.titleTestId}
              tabIndex={-1}
            >
              {props.title}
            </h1>
          )}
        </header>
        <div class="page-content">{props.children}</div>
      </div>
    </section>
  );
}

/** A link: it opens in a new tab and leaves the app as it was (VIEW-2, SITE-3), with a touch target of at
 *  least 24 × 24 pt inside a line of text (LOOK-5). */
export function Link(props: { href: string; children: ComponentChildren }): JSX.Element {
  return (
    <a class="link" href={props.href} target="_blank" rel="noopener">
      {props.children}
    </a>
  );
}
