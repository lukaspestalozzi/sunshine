import { type Signal, useSignal } from '@preact/signals';
import { version } from '../../package.json';
import { COORDINATE_FORMATS, formatPosition } from '../core/coordinates';
import type { Port, Trail } from '../platform/port';
import type { MyLocation } from '../state/my-location';
import type { Regions } from '../state/regions';
import type { Search } from '../state/search';
import { OPACITIES, RESOLUTIONS, REUSE_TIMES, START_VIEWS, settings, TILES_LIMITS } from '../state/settings';
import type { Step } from '../state/trail';
import { camera } from '../state/view';
import { Choice } from './Choice';
import { Icon } from './Icon';
import { Line } from './Line';
import { Page } from './Page';
import { Slider } from './Slider';
import { licence, texts } from './texts';

interface SettingsProps {
  readonly port: Port;
  readonly search: Pick<Search, 'clear'>;
  readonly location: Pick<MyLocation, 'askForStart'>;
  readonly regions: Pick<Regions, 'isDownloading'> | undefined;
}

/** The page `Settings` with the dialogs of its entries (CFG-1). */
export function Settings({ port: { trail, keepScreenOn, keptTiles, locator }, search, location, regions }: SettingsProps) {
  const steps = trail.steps.value;
  const isStartMissing = settings.startAt.value === 'My location' && locator.access.value === 'missing';
  /** What an entry says about its clearing ends with the page. */
  const visit = String(steps.includes('settings'));
  return (
    <>
      <Page step="settings" title={texts.settings} trail={trail}>
        {regions && <Entry name={texts.offlineMaps} value={texts.offlineMapsAre} opens="offlineMaps" trail={trail} />}
        <h2>{texts.display}</h2>
        <Entry name={texts.coordinates} value={settings.coordinates.value} opens="coordinates" trail={trail} />
        {keepScreenOn && <Switch name={texts.keepScreenOn} setting={settings.keepScreenOn} />}
        <h2>{texts.map}</h2>
        <Entry
          name={texts.startAt}
          value={settings.startAt.value}
          note={isStartMissing ? texts.startWithoutAccess : undefined}
          opens="startAt"
          trail={trail}
        />
        <Slider
          name={texts.overlayOpacity}
          values={OPACITIES}
          value={settings.overlayOpacity.value}
          text={texts.percent}
          onChange={(percent) => {
            settings.overlayOpacity.value = percent;
          }}
        />
        <h2>{texts.calculation}</h2>
        <Entry name={texts.shadeResolution} value={settings.shadeResolution.value} opens="shadeResolution" trail={trail} />
        {settings.shadeResolution.value === 'Custom' && (
          <Entry
            name={texts.customResolution}
            value={texts.resolution(settings.customCell.value, settings.customStep.value)}
            opens="customResolution"
            trail={trail}
          />
        )}
        <h2>{texts.storage}</h2>
        {keptTiles && (
          <>
            <Entry
              name={texts.browsedTilesLimit}
              value={texts.forEach(settings.browsedTilesLimit.value)}
              opens="browsedTilesLimit"
              trail={trail}
            />
            <Clear
              key={visit}
              name={texts.clearBrowsedTiles}
              messages={[texts.cleared, texts.notCleared]}
              clear={keptTiles.clear}
              obstacle={regions?.isDownloading.value ? texts.notClearable : undefined}
            />
          </>
        )}
        <Entry name={texts.reuseSearches} value={settings.reuseSearches.value} opens="reuseSearches" trail={trail} />
        <Clear
          key={visit}
          name={texts.clearSavedPlaces}
          messages={[texts.placesCleared, texts.placesNotCleared]}
          clear={() => search.clear()}
        />
        <h2>{texts.debug}</h2>
        <Switch name={texts.timings} setting={settings.timings} />
        <Switch name={texts.tiles} setting={settings.tiles} />
        <Switch name={texts.dayState} setting={settings.dayState} />
        <Switch name={texts.agreementCheck} setting={settings.agreementCheck} />
        <h2>{texts.about}</h2>
        <p class="version">{texts.version(version)}</p>
        <Line parts={[licence]} />
        <Entry name={texts.sources} opens="sources" trail={trail} />
      </Page>
      {steps.includes('coordinates') && (
        <Choice
          title={texts.coordinates}
          values={COORDINATE_FORMATS}
          setting={settings.coordinates}
          example={(format) => formatPosition(camera.value, format)}
          back={trail.back}
        />
      )}
      {steps.includes('startAt') && (
        <Choice
          title={texts.startAt}
          values={START_VIEWS}
          setting={settings.startAt}
          onChoose={(view) => {
            if (view === 'My location') location.askForStart();
          }}
          back={trail.back}
        />
      )}
      {steps.includes('shadeResolution') && (
        <Choice title={texts.shadeResolution} values={RESOLUTIONS} setting={settings.shadeResolution} back={trail.back} />
      )}
      {steps.includes('browsedTilesLimit') && (
        <Choice title={texts.browsedTilesLimit} values={TILES_LIMITS} setting={settings.browsedTilesLimit} back={trail.back} />
      )}
      {steps.includes('reuseSearches') && (
        <Choice title={texts.reuseSearches} values={REUSE_TIMES} setting={settings.reuseSearches} back={trail.back} />
      )}
    </>
  );
}

interface EntryProps {
  readonly name: string;
  readonly value?: string;
  /** What the value needs besides. */
  readonly note?: string;
  readonly opens: Step;
  readonly trail: Trail;
}

/** A row that opens something. */
function Entry({ name, value, note, opens, trail }: EntryProps) {
  return (
    <button type="button" class="row" data-opens={opens} onClick={() => trail.open(opens)}>
      <span>
        {name}
        {value && <small>{value}</small>}
        {note && <small>{note}</small>}
      </span>
      <Icon name="chevron_right" />
    </button>
  );
}

function Switch({ name, setting }: { name: string; setting: Signal<boolean> }) {
  return (
    <button
      type="button"
      class="row"
      role="switch"
      aria-checked={setting.value}
      onClick={() => {
        setting.value = !setting.value;
      }}
    >
      <span>{name}</span>
      <span class="switch" />
    </button>
  );
}

interface ClearProps {
  readonly name: string;
  /** What it says when it worked, and when not. */
  readonly messages: readonly [string, string];
  readonly clear: () => Promise<boolean>;
  /** Why it isn't possible now. */
  readonly obstacle?: string;
}

/** Removes something that is kept without asking, and says how that went (REG-7, CFG-2). */
function Clear({ name, messages: [worked, failed], clear, obstacle }: ClearProps) {
  const message = useSignal('');
  const clearAndSay = async () => {
    if (obstacle) return;
    // A screen reader says the same words again only when they are new.
    message.value = '';
    message.value = (await clear()) ? worked : failed;
  };
  return (
    <div class="row action">
      <span>
        <button type="button" aria-disabled={obstacle !== undefined} onClick={clearAndSay}>
          {name}
        </button>
        <small role="status">{obstacle ?? message.value}</small>
      </span>
    </div>
  );
}
