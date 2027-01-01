import { useSignal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { type Extent, cameraOver } from '../core/map';
import { LONGEST_NAME } from '../core/region';
import { dayAt, isoDate } from '../core/time';
import type { KeptTiles, Port } from '../platform/port';
import { isNameless, type Region, type Regions } from '../state/regions';
import { viewSize } from '../state/view';
import { Dialog, UNSENT } from './Dialog';
import { Icon } from './Icon';
import { layout } from './layout';
import { jumpTo } from './motion';
import { Page } from './Page';
import { texts } from './texts';

interface OfflineMapsProps {
  readonly port: Pick<Port, 'trail' | 'timeZone' | 'keyboard'>;
  readonly keptTiles: Pick<KeptTiles, 'content'>;
  readonly regions: Regions;
}

/** The page `Offline maps` with its two dialogs (REG-2 to REG-6). */
export function OfflineMaps({ port: { trail, timeZone, keyboard }, keptTiles, regions }: OfflineMapsProps) {
  const steps = trail.steps.value;
  // While it is closed, the page doesn't follow the map: that would cost time in every frame of a drag.
  const offer = steps.includes('offlineMaps') ? regions.offer.value : regions.offer.peek();
  const isOffered = typeof offer !== 'string';
  const list = regions.list.value;
  const { bytes } = keptTiles.content.value;
  /** The region that a dialog is about. */
  const chosen = useSignal<number | null>(null);
  const region = list.find(({ id }) => id === chosen.value);
  const openDialog = (step: 'renameRegion' | 'deleteRegion', { id }: Region) => {
    chosen.value = id;
    trail.open(step);
  };
  const show = (area: Extent) => {
    const size = viewSize.peek();
    if (!size) return;
    jumpTo(cameraOver(area, size));
    // Beside the map, the page stays open (REG-6).
    if (layout.peek().shape !== 'wide') trail.close();
  };
  return (
    <>
      <Page step="offlineMaps" title={texts.offlineMaps} trail={trail}>
        {/* It keeps the focus when it can't be used any more. */}
        <button type="button" class="primary" aria-disabled={!isOffered} onClick={() => regions.add()}>
          {texts.downloadArea}
        </button>
        {/* A screen reader says by itself why it isn't possible, but not each new size while the map moves beside the page. */}
        <p class="note">
          <span role="status">{!isOffered && texts.notOffered[offer]}</span>
          {isOffered && texts.cost(offer)}
        </p>
        <p class="note">{texts.notInRegions}</p>
        <h2>{texts.regions}</h2>
        {list.length === 0 && <p class="none">{texts.noRegions}</p>}
        <ul>
          {list.map((one) => (
            <li key={one.id} class="region">
              <div>
                <button type="button" onClick={() => show(one.area)}>
                  <span id={`region-${one.id}`}>{one.name}</span>
                  <small>{texts.regionStates[one.state](one, dateOf(one, timeZone.value))}</small>
                </button>
                {one.state !== 'complete' && (
                  <div class="progress" role="progressbar" aria-label={one.name} aria-valuenow={one.percent}>
                    <span style={{ width: `${one.percent}%` }} />
                  </div>
                )}
              </div>
              {(['renameRegion', 'deleteRegion'] as const).map((step) => (
                <button
                  key={step}
                  type="button"
                  aria-label={texts[step]}
                  // Their names are fixed (LOOK-5): this says which region.
                  aria-describedby={`region-${one.id}`}
                  // The focus comes back to the one that was used.
                  data-opens={one.id === chosen.value ? step : undefined}
                  onClick={() => openDialog(step, one)}
                >
                  <Icon name={step === 'renameRegion' ? 'edit' : 'delete'} />
                </button>
              ))}
            </li>
          ))}
        </ul>
        <h2>{texts.storage}</h2>
        <p class="row amount">
          <span>{texts.mapTiles}</span> <span>{texts.mebibytes(bytes.map / 2 ** 20)}</span>
        </p>
        <p class="row amount">
          <span>{texts.elevationTiles}</span> <span>{texts.mebibytes(bytes.elevation / 2 ** 20)}</span>
        </p>
        <p class="row amount">
          <span>{texts.winterTiles}</span> <span>{texts.mebibytes(bytes.winter / 2 ** 20)}</span>
        </p>
        <p class="row amount">
          <span>{texts.skiRoutes}</span> <span>{texts.mebibytes(bytes.routes / 2 ** 20)}</span>
        </p>
      </Page>
      {region && steps.includes('renameRegion') && (
        <Rename
          region={region}
          keyboard={keyboard.value}
          save={(name) => regions.rename(region.id, name)}
          back={trail.back}
        />
      )}
      {region && steps.includes('deleteRegion') && (
        <Dialog title={texts.deleteQuestion(region.name)} class="question" back={trail.back}>
          <div class="answers">
            <button type="button" onClick={trail.back}>
              {texts.cancel}
            </button>
            <button
              type="button"
              class="destructive"
              onClick={() => {
                // With the region goes the button that opened this. The focus then goes to the page's title.
                chosen.value = null;
                regions.delete(region.id);
                trail.back();
              }}
            >
              {texts.delete}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

const dateOf = ({ completedAt }: Region, zone: string) => (completedAt === undefined ? '' : isoDate(dayAt(completedAt, zone).date));

interface RenameProps {
  readonly region: Region;
  /** What the phone's keyboard covers. */
  readonly keyboard: number;
  readonly save: (name: string) => void;
  readonly back: () => void;
}

/** The dialog `Name of the region` (REG-6). */
function Rename({ region, keyboard, save, back }: RenameProps) {
  const name = useSignal(region.name);
  const field = useRef<HTMLInputElement>(null);
  // The dialog has opened before and has given the field its focus.
  useLayoutEffect(() => field.current?.select(), []);
  const isEmpty = isNameless(name.value);
  const submit = (event: Event) => {
    event.preventDefault();
    if (isEmpty) return;
    save(name.peek());
    back();
  };
  return (
    <Dialog title={texts.nameOfRegion} class="question" keyboard={keyboard} back={back}>
      <form action={UNSENT} onSubmit={submit}>
        <input
          ref={field}
          type="text"
          aria-label={texts.nameOfRegion}
          autofocus
          enterkeyhint="done"
          autocomplete="off"
          spellcheck={false}
          maxLength={LONGEST_NAME}
          value={name}
          onInput={({ currentTarget }) => {
            name.value = currentTarget.value;
          }}
        />
        <div class="answers">
          <button type="button" onClick={back}>
            {texts.cancel}
          </button>
          <button type="submit" aria-disabled={isEmpty}>
            {texts.save}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
