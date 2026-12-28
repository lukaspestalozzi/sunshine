import { type Signal, useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { version } from '../../package.json';
import { COORDINATE_FORMATS, formatPosition } from '../core/coordinates';
import type { Port, Trail } from '../platform/port';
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

/** The page `Settings` with the dialogs of its entries (CFG-1). */
export function Settings({ port: { trail, keepScreenOn, keptTiles }, search }: { port: Port; search: Pick<Search, 'clear'> }) {
  const steps = trail.steps.value;
  return (
    <>
      <Page step="settings" title={texts.settings} trail={trail}>
        <h2>{texts.display}</h2>
        <Entry name={texts.coordinates} value={settings.coordinates.value} opens="coordinates" trail={trail} />
        {keepScreenOn && <Switch name={texts.keepScreenOn} setting={settings.keepScreenOn} />}
        <h2>{texts.map}</h2>
        <Entry name={texts.startAt} value={settings.startAt.value} opens="startAt" trail={trail} />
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
            <Clear name={texts.clearBrowsedTiles} messages={[texts.cleared, texts.notCleared]} clear={keptTiles.clear} trail={trail} />
          </>
        )}
        <Entry name={texts.reuseSearches} value={settings.reuseSearches.value} opens="reuseSearches" trail={trail} />
        <Clear
          name={texts.clearSavedPlaces}
          messages={[texts.placesCleared, texts.placesNotCleared]}
          clear={() => search.clear()}
          trail={trail}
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
        <Choice title={texts.startAt} values={START_VIEWS} setting={settings.startAt} back={trail.back} />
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

/** A row that opens something. */
function Entry({ name, value, opens, trail }: { name: string; value?: string; opens: Step; trail: Trail }) {
  return (
    <button type="button" class="row" data-opens={opens} onClick={() => trail.open(opens)}>
      <span>
        {name}
        {value && <small>{value}</small>}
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
  readonly trail: Trail;
}

/** Removes something that is kept without asking, and says how that went (REG-7, CFG-2). */
function Clear({ name, messages: [worked, failed], clear, trail }: ClearProps) {
  const message = useSignal('');
  const isOpen = trail.steps.value.includes('settings');
  // What it says ends with the page.
  useEffect(() => {
    if (!isOpen) message.value = '';
  }, [isOpen]);
  const clearAndSay = async () => {
    // A screen reader says the same words again only when they are new.
    message.value = '';
    message.value = (await clear()) ? worked : failed;
  };
  return (
    <div class="row action">
      <span>
        <button type="button" onClick={clearAndSay}>
          {name}
        </button>
        <small role="status">{message}</small>
      </span>
    </div>
  );
}
