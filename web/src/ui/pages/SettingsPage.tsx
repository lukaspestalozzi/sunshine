// The `Settings` page: the entries of CFG-1 in their order and sections, without those that only
// the apps have (SITE-2), each with its value (CFG-1 to CFG-4; D4.11). A stub of package 04: every
// entry with its test id; an entry that opens a dialog or a page asks the router. Package 22
// writes the page.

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

export function SettingsPage(): JSX.Element {
  const { location, router, settings, wakeLock } = useApp();
  const values: Settings = settings.values.value;
  const dialog = router.dialog.value;
  // The result of `Clear saved places` (CFG-2), once it has been tapped.
  const [cleared] = useState<string | null>(null);

  /** An entry that opens the single-choice dialog: its label and its current value. */
  const choiceEntry = (testId: string, key: ChoiceSetting): JSX.Element => (
    <button
      type="button"
      data-testid={testId}
      onClick={() => {
        choice.value = key;
        router.openDialog('choice-dialog');
      }}
    >
      <span>{ENTRY_LABELS[key]}</span> <span>{label(key, values[key])}</span>
    </button>
  );

  return (
    <Page testId="settings-page" backTestId="settings-back" titleTestId="settings-title" title="Settings">
      <h2 data-testid="settings-section-display">{'Display'}</h2>
      {choiceEntry('setting-coordinates', 'coordinates')}
      {wakeLock.supported && (
        <Switch
          testId="setting-keep-screen-on"
          label={ENTRY_LABELS.keepScreenOn}
          on={values.keepScreenOn}
          onChange={() => {}}
        />
      )}

      <h2 data-testid="settings-section-map">{'Map'}</h2>
      {choiceEntry('setting-start-at', 'startAt')}
      {values.startAt === 'my-location' && location.accessMissing.value && (
        <p data-testid="setting-start-at-note">{'Location access is off: the map opens at the last view.'}</p>
      )}
      <Slider
        testId="setting-overlay-opacity"
        valueTestId="setting-overlay-opacity-value"
        label={ENTRY_LABELS.overlayOpacity}
        values={SETTING_OPTIONS.overlayOpacity}
        value={values.overlayOpacity}
        valueText={(v) => `${v} %`}
        onCommit={() => {}}
      />

      <h2 data-testid="settings-section-calculation">{'Calculation'}</h2>
      {choiceEntry('setting-shade-resolution', 'shadeResolution')}
      {values.shadeResolution === 'custom' && (
        <button type="button" data-testid="setting-custom-resolution" onClick={() => router.open('custom-resolution')}>
          {'Custom resolution'}
        </button>
      )}

      <h2 data-testid="settings-section-storage">{'Storage'}</h2>
      {choiceEntry('setting-reuse-searches', 'reuseSearches')}
      <Button testId="clear-saved-button" label="Clear saved places" onClick={() => {}} />
      {cleared !== null && (
        <p data-testid="clear-saved-message" role="status">
          {cleared}
        </p>
      )}

      <h2 data-testid="settings-section-debug">{'Debug'}</h2>
      {DEBUG_SWITCHES.map(([testId, key]) => (
        <Switch key={testId} testId={testId} label={ENTRY_LABELS[key]} on={values[key]} onChange={() => {}} />
      ))}

      <h2 data-testid="settings-section-about">{'About'}</h2>
      <About />

      {dialog === 'choice-dialog' && <ChoiceDialog />}
      {dialog === 'licences-dialog' && <LicencesDialog />}
    </Page>
  );
}
