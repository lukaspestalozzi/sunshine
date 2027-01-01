import { MAPS, settings } from '../state/settings';
import { Values } from './Choice';
import { Dialog } from './Dialog';
import { Switch } from './Switch';
import { texts } from './texts';

/** The card with the maps and the ski routes. Each choice takes effect at once, and the card stays open (VIEW-14, VIEW-16). */
export function MapLayers({ back }: { back: () => void }) {
  return (
    <Dialog title={texts.map} class="choice layers" back={back}>
      <Values title={texts.map} values={MAPS} setting={settings.map} />
      <Switch name={texts.skiRoutes} setting={settings.skiRoutes} />
      <div class="answers">
        <button type="button" onClick={back}>
          {texts.close}
        </button>
      </div>
    </Dialog>
  );
}
