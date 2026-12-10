/**
 * The entry forms of UI-27 as native HTML controls (UI-38, WEB-11): a choice entry is a button with
 * its label over its value, a switch entry a label row whose switch is a checkbox with the role
 * `switch`, a slider entry a label and value row over a range input, a link entry a button with a
 * forward chevron. Entries span the content's width and are at least 48 pt tall (UI-45).
 */
import type { ComponentChildren } from 'preact';
import { Icon } from '../icons/Icon';

export function SectionHeading({ id, children }: { id: string; children: ComponentChildren }) {
  return (
    <h2 class="settings-section" data-testid={id}>
      {children}
    </h2>
  );
}

export interface ChoiceEntryProps {
  readonly testId: string;
  readonly label: string;
  readonly value: string;
  readonly onOpen: () => void;
}

export function ChoiceEntry({ testId, label, value, onOpen }: ChoiceEntryProps) {
  return (
    <button
      type="button"
      class="settings-entry choice-entry"
      data-testid={testId}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <span class="entry-label">{label}</span>
      <span class="entry-value">{value}</span>
    </button>
  );
}

export interface SwitchEntryProps {
  /** The test id of the switch itself, at the row's right end (UI-49). */
  readonly testId: string;
  readonly label: string;
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
}

export function SwitchEntry({ testId, label, on, onChange }: SwitchEntryProps) {
  return (
    <label class="settings-entry switch-entry">
      <span class="entry-label">{label}</span>
      <span class="switch" data-testid={testId}>
        <input type="checkbox" role="switch" checked={on} onChange={(event) => onChange(event.currentTarget.checked)} />
        <span class="switch-track" aria-hidden="true">
          <span class="switch-thumb" />
        </span>
      </span>
    </label>
  );
}

export interface SliderEntryProps {
  readonly testId: string;
  readonly valueTestId: string;
  readonly label: string;
  /** The stops, in order. */
  readonly stops: readonly number[];
  readonly value: number;
  readonly text: (value: number) => string;
  /** While the user drags: the value text follows (SET-9). */
  readonly onInput: (value: number) => void;
  /** When the user lets go (or a key moved the slider). */
  readonly onCommit: (value: number) => void;
}

/**
 * The range input runs over the stops' indices unless the stops are evenly spaced, so that every
 * stop is one position (SET-9, UI-29) and the value text is the accessible value (UI-46).
 */
export function SliderEntry(props: SliderEntryProps) {
  const { stops, value, text } = props;
  const even = stops.every(
    (s, i) => i === 0 || s - (stops[i - 1] as number) === (stops[1] as number) - (stops[0] as number),
  );
  const index = Math.max(0, stops.indexOf(value));
  const valueOf = (input: HTMLInputElement): number =>
    even ? Number(input.value) : (stops[Number(input.value)] as number);
  const labelId = `${props.testId}-label`;
  return (
    <div class="settings-entry slider-entry">
      <div class="slider-row">
        <span class="entry-label" id={labelId}>
          {props.label}
        </span>
        <span class="entry-value" data-testid={props.valueTestId}>
          {text(value)}
        </span>
      </div>
      <input
        type="range"
        class="slider"
        data-testid={props.testId}
        aria-labelledby={labelId}
        aria-valuetext={text(value)}
        min={even ? stops[0] : 0}
        max={even ? stops[stops.length - 1] : stops.length - 1}
        step={even && stops.length > 1 ? (stops[1] as number) - (stops[0] as number) : 1}
        value={even ? value : index}
        onInput={(event) => props.onInput(valueOf(event.currentTarget))}
        onChange={(event) => props.onCommit(valueOf(event.currentTarget))}
      />
    </div>
  );
}

export interface LinkEntryProps {
  readonly testId: string;
  readonly label: string;
  readonly onOpen: () => void;
}

export function LinkEntry({ testId, label, onOpen }: LinkEntryProps) {
  return (
    <button type="button" class="settings-entry link-entry" data-testid={testId} onClick={onOpen}>
      <span class="entry-label">{label}</span>
      <Icon name="chevron_right" />
    </button>
  );
}

/** Notes and results (UI-27): secondary text directly below their entry or button. */
export function Note({ testId, children }: { testId: string; children: ComponentChildren }) {
  return (
    <p class="settings-note" data-testid={testId}>
      {children}
    </p>
  );
}
