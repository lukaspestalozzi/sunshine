import { box } from './boxes';
import { Icon } from './Icon';
import { texts } from './texts';

/** The button that opens the card with the maps (VIEW-11). */
export function LayersButton({ open }: { open: () => void }) {
  return (
    <button type="button" class="open-layers" aria-label={texts.mapLayers} ref={box('layers')} data-opens="layers" onClick={open}>
      <Icon name="layers" />
    </button>
  );
}
