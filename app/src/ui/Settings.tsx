import { type Signal, useSignal } from '@preact/signals';
import { version } from '../../package.json';
import { COORDINATE_FORMATS, formatPosition } from '../core/coordinates';
import type { Port, Trail } from '../platform/port';
import { OPACITIES, RESOLUTIONS, START_VIEWS, settings, TILES_LIMITS } from '../state/settings';
import type { Step } from '../state/trail';
import { camera } from '../state/view';
import { Choice } from './Choice';
import { Icon } from './Icon';
import { Line } from './Line';
import { Page } from './Page';
import { Slider } from './Slider';
import { licence, texts } from './texts';

/** The page `Settings` with the dialogs of its entries (CFG-1). */
export function Settings({ port: { trail, keepScreenOn, keptTiles } }: { port: Port }) {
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
        {keptTiles && (
          <>
            <h2>{texts.storage}</h2>
            <Entry
              name={texts.browsedTilesLimit}
              value={texts.forEach(settings.browsedTilesLimit.value)}
              opens="browsedTilesLimit"
              trail={trail}
            />
            {/* What it says ends with the page. */}
            <ClearTiles key={String(steps.includes('settings'))} clear={keptTiles.clear} />
          </>
        )}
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

/** Removes the kept tiles without asking, and says how that went (REG-7). */
function ClearTiles({ clear }: { clear: () => Promise<boolean> }) {
  const message = useSignal('');
  const clearAndSay = async () => {
    // A screen reader says the same words again only when they are new.
    message.value = '';
    message.value = (await clear()) ? texts.cleared : texts.notCleared;
  };
  return (
    <div class="row action">
      <span>
        <button type="button" onClick={clearAndSay}>
          {texts.clearBrowsedTiles}
        </button>
        <small role="status">{message}</small>
      </span>
    </div>
  );
}
