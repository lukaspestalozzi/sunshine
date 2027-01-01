import { MAPS, settings } from '../state/settings';
import { Values } from './Choice';
import { Dialog } from './Dialog';
import { texts } from './texts';

/** The card with the maps. A choice takes effect at once, and the card stays open (VIEW-14). */
export function MapLayers({ back }: { back: () => void }) {
  return (
    <Dialog title={texts.map} class="choice" back={back}>
      <Values title={texts.map} values={MAPS} setting={settings.map} />
      <div class="answers">
        <button type="button" onClick={back}>
          {texts.close}
        </button>
      </div>
    </Dialog>
  );
}
