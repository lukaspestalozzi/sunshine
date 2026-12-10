/**
 * The Settings page of the website (SET-2 to SET-19, UI-27, WEB-3): the sections `Display`, `Map`,
 * `Calculation`, `Storage`, `Debug` and `About`, without the apps' offline entries. Every change
 * is applied and kept at once through the app's settings (SET-5, SET-17); the opacity when the
 * slider is let go (SET-9).
 */
import { useState } from 'preact/hooks';
import type { Settings } from '../../core/settings/schema';
import { OVERLAY_OPACITY_PERCENTS } from '../../core/settings/schema';
import { useApp } from '../context';
import { PageFrame } from '../pages/PageFrame';
import { AboutSection } from './AboutSection';
import { ChoiceDialog } from './ChoiceDialog';
import type { ChoiceName } from './choices';
import { CHOICES } from './choices';
import { ChoiceEntry, LinkEntry, Note, SectionHeading, SliderEntry, SwitchEntry } from './entries';
import { accessIsOff, useKeptScroll, useLocationAccess } from './hooks';
import './settings.css';

export const START_AT_NOTE = 'Location access is off: the map opens at the last view.';
export const REUSE_NOTE = 'A search repeated within this time is answered without a request.';
export const CLEARED_TEXT = 'Saved places cleared';
export const CLEAR_FAILED_TEXT = 'Saved places could not be cleared. Try again.';

type DebugSwitch = 'debugTimings' | 'debugTiles' | 'debugDayState' | 'debugAgreement';

const DEBUG_SWITCHES: readonly { name: DebugSwitch; label: string; testId: string }[] = [
  { name: 'debugTimings', label: 'Timings', testId: 'debug-switch-timings' },
  { name: 'debugTiles', label: 'Tiles', testId: 'debug-switch-tiles' },
  { name: 'debugDayState', label: 'Day state', testId: 'debug-switch-day-state' },
  { name: 'debugAgreement', label: 'Agreement check', testId: 'debug-switch-agreement' },
];

export function SettingsPage({ hidden }: { hidden: boolean }) {
  const app = useApp();
  const { ports, navigation } = app;
  const changeSettings = (change: Partial<Settings>) => app.changeSettings(change);
  const settings = app.settings.value;
  const [dialog, setDialog] = useState<ChoiceName | null>(null);
  const [opacityDraft, setOpacityDraft] = useState<number | null>(null);
  // SRCH-29: the line stays until the page is left; the page's state ends when it is left.
  const [cleared, setCleared] = useState<'cleared' | 'failed' | null>(null);
  const access = useLocationAccess(hidden);
  const scrollMarker = useKeptScroll(hidden);

  const choose = (name: ChoiceName, option: string) => {
    changeSettings({ [name]: option });
    // LOC-6: asks whenever the browser would still show its prompt; the answer moves nothing.
    if (name === 'startAt' && option === 'My location' && access !== 'granted') {
      ports.geolocation.getCurrentPosition(
        { enableHighAccuracy: false, maximumAge: Number.POSITIVE_INFINITY, timeout: 0 },
        () => undefined,
        () => undefined,
      );
    }
  };

  const clearSaved = () => {
    void ports.work.track('settings: clear saved places', app.search.saved.clear()).then(setCleared);
  };

  const choice = (name: ChoiceName) => (
    <ChoiceEntry
      testId={CHOICES[name].testId}
      label={CHOICES[name].label}
      value={settings[name]}
      onOpen={() => setDialog(name)}
    />
  );

  return (
    <PageFrame id="settings-page" backId="settings-back" title="Settings" titleId="settings-title" hidden={hidden}>
      <div ref={scrollMarker} class="settings">
        <SectionHeading id="settings-section-display">Display</SectionHeading>
        {choice('coordinates')}
        {ports.wakeLock.available() && (
          <SwitchEntry
            testId="setting-keep-screen-on"
            label="Keep screen on"
            on={settings.keepScreenOn}
            onChange={(on) => changeSettings({ keepScreenOn: on })}
          />
        )}

        <SectionHeading id="settings-section-map">Map</SectionHeading>
        {choice('startAt')}
        {settings.startAt === 'My location' && accessIsOff(access) && (
          <Note testId="setting-start-at-note">{START_AT_NOTE}</Note>
        )}
        <SliderEntry
          testId="setting-overlay-opacity"
          valueTestId="setting-overlay-opacity-value"
          label="Overlay opacity"
          stops={OVERLAY_OPACITY_PERCENTS}
          value={opacityDraft ?? settings.overlayOpacityPercent}
          text={(v) => `${v} %`}
          onInput={setOpacityDraft}
          onCommit={(v) => {
            setOpacityDraft(null);
            if (v !== app.settings.peek().overlayOpacityPercent) changeSettings({ overlayOpacityPercent: v });
          }}
        />

        <SectionHeading id="settings-section-calculation">Calculation</SectionHeading>
        {choice('shadeResolution')}
        {settings.shadeResolution === 'Custom' && (
          <LinkEntry
            testId="setting-custom-resolution"
            label="Custom resolution"
            onOpen={() => navigation.open('custom-resolution')}
          />
        )}

        <SectionHeading id="settings-section-storage">Storage</SectionHeading>
        {choice('reuseSearches')}
        <Note testId="setting-reuse-searches-note">{REUSE_NOTE}</Note>
        <div class="settings-button-row">
          <button type="button" class="other-button" data-testid="clear-saved-button" onClick={clearSaved}>
            Clear saved places
          </button>
        </div>
        {/* UI-46: the result is announced politely; the live region is there before it. */}
        <div role="status" class="settings-status">
          {cleared !== null && (
            <Note testId="clear-saved-message">{cleared === 'cleared' ? CLEARED_TEXT : CLEAR_FAILED_TEXT}</Note>
          )}
        </div>

        <SectionHeading id="settings-section-debug">Debug</SectionHeading>
        {DEBUG_SWITCHES.map((s) => (
          <SwitchEntry
            key={s.name}
            testId={s.testId}
            label={s.label}
            on={settings[s.name]}
            onChange={(on) => changeSettings({ [s.name]: on })}
          />
        ))}

        <AboutSection />
      </div>
      {dialog !== null && (
        <ChoiceDialog
          choice={CHOICES[dialog]}
          selected={settings[dialog]}
          onChoose={(option) => choose(dialog, option)}
          onClosed={() => setDialog(null)}
        />
      )}
    </PageFrame>
  );
}
