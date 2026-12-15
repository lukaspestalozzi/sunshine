// The primitives that every page and dialog uses: button, icon button, switch, slider, dialog and
// page frame (LOOK-5, SITE-4; D4.11, D8). Stubs of package 04, with the HTML elements of D8's
// contract and no look; package 18 writes them.

import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { testStates, useApp } from './context.ts';
import { Icon, type IconName } from './Icon.tsx';

export function Button(props: {
  testId: string;
  label: string;
  onClick(): void;
  disabled?: boolean;
  kind?: 'text' | 'filled';
}): JSX.Element {
  return (
    <button type="button" data-testid={props.testId} disabled={props.disabled === true} onClick={() => props.onClick()}>
      {props.label}
    </button>
  );
}

export function IconButton(props: {
  testId: string;
  icon: IconName;
  name: string;
  onClick(): void;
  states?: Record<string, string>;
}): JSX.Element {
  return (
    <button
      type="button"
      data-testid={props.testId}
      aria-label={props.name}
      onClick={() => props.onClick()}
      {...testStates(props.states ?? {})}
    >
      <Icon name={props.icon} />
    </button>
  );
}

/** `<button role="switch">` with `aria-checked` (D8). */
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
      aria-checked={props.on ? 'true' : 'false'}
      data-testid={props.testId}
      onClick={() => props.onChange(!props.on)}
    >
      {props.label}
    </button>
  );
}

/** `<input type="range">` over the positions of `values`, whose `aria-valuetext` is the value as shown (D8). */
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
    <div>
      <input
        type="range"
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
      <span>{props.label}</span> <span data-testid={props.valueTestId}>{shown}</span>
    </div>
  );
}

/** `<dialog>`, modal. `Cancel` goes one level back (VIEW-2). */
export function Dialog(props: {
  testId: string;
  title: string;
  children: ComponentChildren;
  ok?: { testId: string; onClick(): void };
  cancel?: { testId: string };
}): JSX.Element {
  const { router } = useApp();
  const element = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = element.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);
  const { ok, cancel } = props;
  return (
    <dialog ref={element} data-testid={props.testId} aria-label={props.title}>
      <h2>{props.title}</h2>
      {props.children}
      {cancel && <Button testId={cancel.testId} label="Cancel" onClick={() => router.back()} />}
      {ok && <Button testId={ok.testId} label="OK" kind="filled" onClick={() => ok.onClick()} />}
    </dialog>
  );
}

/** A full-window page with its back arrow, which goes one level back (VIEW-2), and its title. A page
 *  without a test id for its title shows none and carries the title as its name. */
export function Page(props: {
  testId: string;
  backTestId: string;
  titleTestId?: string;
  title: string;
  children: ComponentChildren;
}): JSX.Element {
  const { router } = useApp();
  return (
    <section data-testid={props.testId} aria-label={props.title}>
      <header>
        <IconButton testId={props.backTestId} icon="arrow_back" name="Back" onClick={() => router.back()} />
        {props.titleTestId !== undefined && <h1 data-testid={props.titleTestId}>{props.title}</h1>}
      </header>
      {props.children}
    </section>
  );
}
