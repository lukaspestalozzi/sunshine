// The `Settings` page: the entries of CFG-1 in their order and sections, without those that only the
// apps have (SITE-2), each with its value (CFG-1 to CFG-4, OVL-9, STATE-4; D4.11).
//
// - A choice entry is a button with its label and its value, each an element of its own (step 97); it
//   opens the single-choice dialog (`ChoiceDialog.tsx`).
// - `Keep screen on` and the debug switches are switches; `Keep screen on` is hidden where the browser
//   has no screen wake lock (CFG-2).
// - `Overlay opacity` is a slider whose value follows the thumb and is saved when the slider is let go
//   (CFG-1: at the latest then); it moves through the stops of 10 %.
// - `Custom resolution` is listed while `Custom` is selected and opens its page.
// - `Clear saved places` removes every saved place and answer without asking, then says how it went in
//   its line (CFG-2).
// - About, with the licences' dialog (CFG-3).
//
// Every change is saved at once by the store (STATE-4) and takes effect without a restart (CFG-1).

import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { ENTRY_LABELS, label, SETTING_OPTIONS, type Settings } from '../../data/settings-format.ts';
import { useApp } from '../look/context.ts';
import { Button, Page, Slider, Switch } from '../look/controls.tsx';
import { About } from './About.tsx';
import { ChoiceDialog, type ChoiceSetting, choice } from './ChoiceDialog.tsx';
import { LicencesDialog } from './LicencesDialog.tsx';

type DebugSwitch = 'debugTimings' | 'debugTiles' | 'debugDayState' | 'debugAgreement';

/** The debug switches (CFG-4), by test id. */
const DEBUG_SWITCHES: readonly (readonly [testId: string, key: DebugSwitch])[] = [
  ['debug-switch-timings', 'debugTimings'],
  ['debug-switch-tiles', 'debugTiles'],
  ['debug-switch-day-state', 'debugDayState'],
  ['debug-switch-agreement', 'debugAgreement'],
];

/** CFG-2's two lines of `Clear saved places`. */
const CLEARED = 'Saved places cleared';
const NOT_CLEARED = 'Saved places could not be cleared. Try again.';

/** An entry: the whole row is the control, with a touch target of at least 48 pt (LOOK-5). */
const ENTRY_STYLE = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0 1rem',
  width: '100%',
  minHeight: 'var(--target)',
  margin: 0,
  padding: '0.25rem 0',
  border: '0.125rem solid transparent',
  background: 'var(--c-paper)',
  color: 'var(--c-ink)',
  textAlign: 'start',
  cursor: 'pointer',
  touchAction: 'manipulation',
} as const;

/** A section's heading, with room above it. */
const SECTION_STYLE = { margin: '1.5rem 0 0.25rem', fontSize: '1rem', fontWeight: 700 } as const;

/** The value beside an entry's label. */
const VALUE_STYLE = { color: 'var(--c-slate)', overflowWrap: 'anywhere' } as const;

function Section(props: { testId: string; title: string }): JSX.Element {
  return (
    <h2 data-testid={props.testId} style={SECTION_STYLE}>
      {props.title}
    </h2>
  );
}

/** An entry that opens a dialog or a page: its label, then its value. */
function Entry(props: { testId: string; label: string; value: string; onClick(): void }): JSX.Element {
  return (
    <button type="button" data-testid={props.testId} style={ENTRY_STYLE} onClick={() => props.onClick()}>
      <span>{props.label}</span> <span style={VALUE_STYLE}>{props.value}</span>
    </button>
  );
}

export function SettingsPage(): JSX.Element {
  const { location, places, platform, router, settings, wakeLock } = useApp();
  const values: Settings = settings.values.value;
  const dialog = router.dialog.value;
  // The opacity as the thumb shows it while it moves; null when it shows the saved value.
  const [opacity, setOpacity] = useState<Settings['overlayOpacity'] | null>(null);
  // The result of `Clear saved places` (CFG-2), once it has been tapped.
  const [cleared, setCleared] = useState<string | null>(null);

  /** An entry that opens the single-choice dialog. */
  const choiceEntry = (testId: string, key: ChoiceSetting): JSX.Element => (
    <Entry
      testId={testId}
      label={ENTRY_LABELS[key]}
      value={label(key, values[key])}
      onClick={() => {
        choice.value = key;
        router.openDialog('choice-dialog');
      }}
    />
  );

  const clearSaved = (): void => {
    void platform.busy
      .during(
        'clear saved places',
        places.clear().then(
          (result) => result.ok,
          () => false,
        ),
      )
      .then((ok) => setCleared(ok ? CLEARED : NOT_CLEARED));
  };

  return (
    <Page testId="settings-page" backTestId="settings-back" titleTestId="settings-title" title="Settings">
      <Section testId="settings-section-display" title="Display" />
      {choiceEntry('setting-coordinates', 'coordinates')}
      {wakeLock.supported && (
        <Switch
          testId="setting-keep-screen-on"
          label={ENTRY_LABELS.keepScreenOn}
          on={values.keepScreenOn}
          onChange={(on) => settings.set('keepScreenOn', on)}
        />
      )}

      <Section testId="settings-section-map" title="Map" />
      {choiceEntry('setting-start-at', 'startAt')}
      {values.startAt === 'my-location' && location.accessMissing.value && (
        <p data-testid="setting-start-at-note">{'Location access is off: the map opens at the last view.'}</p>
      )}
      <Slider
        testId="setting-overlay-opacity"
        valueTestId="setting-overlay-opacity-value"
        label={ENTRY_LABELS.overlayOpacity}
        values={SETTING_OPTIONS.overlayOpacity}
        value={opacity ?? values.overlayOpacity}
        valueText={(v) => label('overlayOpacity', v as Settings['overlayOpacity'])}
        onInput={(v) => setOpacity(v as Settings['overlayOpacity'])}
        onCommit={(v) => {
          settings.set('overlayOpacity', v as Settings['overlayOpacity']);
          setOpacity(null);
        }}
      />

      <Section testId="settings-section-calculation" title="Calculation" />
      {choiceEntry('setting-shade-resolution', 'shadeResolution')}
      {values.shadeResolution === 'custom' && (
        <Entry
          testId="setting-custom-resolution"
          label="Custom resolution"
          value={`${label('customCellPt', values.customCellPt)}, ${label('customStepMin', values.customStepMin)}`}
          onClick={() => router.open('custom-resolution')}
        />
      )}

      <Section testId="settings-section-storage" title="Storage" />
      {choiceEntry('setting-reuse-searches', 'reuseSearches')}
      <div style={{ margin: '0.25rem 0' }}>
        <Button testId="clear-saved-button" label="Clear saved places" onClick={clearSaved} />
      </div>
      <p data-testid="clear-saved-message" role="status" hidden={cleared === null}>
        {cleared ?? ''}
      </p>

      <Section testId="settings-section-debug" title="Debug" />
      {DEBUG_SWITCHES.map(([testId, key]) => (
        <Switch
          key={testId}
          testId={testId}
          label={ENTRY_LABELS[key]}
          on={values[key]}
          onChange={(on) => settings.set(key, on)}
        />
      ))}

      <Section testId="settings-section-about" title="About" />
      <About />

      {dialog === 'choice-dialog' && <ChoiceDialog />}
      {dialog === 'licences-dialog' && <LicencesDialog />}
    </Page>
  );
}
