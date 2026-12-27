import { version } from '../../package.json';
import { COORDINATE_FORMATS, formatPosition } from '../core/coordinates';
import type { Port, Trail } from '../platform/port';
import { START_VIEWS, settings } from '../state/settings';
import type { Step } from '../state/trail';
import { camera } from '../state/view';
import { Choice } from './Choice';
import { Icon } from './Icon';
import { Line } from './Line';
import { Page } from './Page';
import { licence, texts } from './texts';

/** The page `Settings` with the dialogs of its entries (CFG-1). */
export function Settings({ port: { trail, keepScreenOn } }: { port: Port }) {
  const steps = trail.steps.value;
  return (
    <>
      <Page step="settings" title={texts.settings} trail={trail}>
        <h2>{texts.display}</h2>
        <Entry name={texts.coordinates} value={settings.coordinates.value} opens="coordinates" trail={trail} />
        {keepScreenOn && (
          <button
            type="button"
            class="row"
            role="switch"
            aria-checked={settings.keepScreenOn.value}
            onClick={() => {
              settings.keepScreenOn.value = !settings.keepScreenOn.value;
            }}
          >
            <span>{texts.keepScreenOn}</span>
            <span class="switch" />
          </button>
        )}
        <h2>{texts.map}</h2>
        <Entry name={texts.startAt} value={settings.startAt.value} opens="startAt" trail={trail} />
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
