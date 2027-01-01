import type { ComponentChildren } from 'preact';
import { metresPerPt } from '../core/map';
import type { Port } from '../platform/port';
import type { ElevationTiles } from '../state/elevation';
import type { WorkTime } from '../state/horizon';
import type { Overlay } from '../state/overlay';
import type { TileCounts } from '../state/requests';
import { settings } from '../state/settings';
import type { Sun } from '../state/sun';
import { box } from './boxes';
import { oneText } from './oneText';
import { longestPause, restartLongestPause } from './pause';
import { texts } from './texts';

interface DebugBoxProps {
  readonly port: Port;
  readonly sun: Sun;
  readonly overlay: Overlay;
  /** The tiles of the altitude and the slope. */
  readonly tiles: Pick<ElevationTiles, 'counts' | 'usedMiB'>;
}

/** What Sunshine does inside, while a debug switch is on (CFG-4). It takes the room that everything else leaves (VIEW-11). */
export function DebugBox({ port, sun, overlay, tiles }: DebugBoxProps) {
  const { timings, tiles: showsTiles, dayState, agreementCheck } = settings;
  if (![timings, showsTiles, dayState, agreementCheck].some((one) => one.value)) return null;
  return (
    <div class="debug-room">
      <div class="debug" ref={box('debug')}>
        {timings.value && <Timings sun={sun} overlay={overlay} />}
        {showsTiles.value && <Tiles port={port} sun={sun} overlay={overlay} tiles={tiles} />}
        {dayState.value && <Day overlay={overlay} />}
        {agreementCheck.value && <Agreement overlay={overlay} />}
      </div>
    </div>
  );
}

function Timings({ sun: { finder, periodsMs }, overlay }: Pick<DebugBoxProps, 'sun' | 'overlay'>) {
  const work = (time: WorkTime | null) => time && texts.workMilliseconds(time.ms, time.tilesMs);
  return (
    <>
      <button type="button" class="pause" onClick={restartLongestPause}>
        <span>{texts.longestPause}</span> <span>{texts.milliseconds(longestPause.value)}</span>
      </button>
      <Line name={texts.horizonTime}>{work(finder.time.value)}</Line>
      <Line name={texts.sunPeriods}>{periodsMs.value === null ? null : texts.milliseconds(periodsMs.value)}</Line>
      <Line name={texts.overlayTime}>{work(overlay.time.value)}</Line>
      <Line name={texts.wholeDay}>{overlay.dayMs.value === null ? null : texts.seconds(overlay.dayMs.value)}</Line>
    </>
  );
}

function Tiles({ port: { keptTiles }, sun: { finder, usedBytes }, overlay, tiles }: DebugBoxProps) {
  const counts = [tiles.counts.value, overlay.counts.value, finder.counts.value];
  const line = (name: string, source: keyof TileCounts) => (
    <Line name={name} isUnder>
      {columns(counts.map((one) => one[source]))}
    </Line>
  );
  const usedMiB = tiles.usedMiB.value + (usedBytes.value + overlay.usedBytes.value) / 2 ** 20;
  return (
    <>
      <Line name={texts.tilesRead}>{columns([texts.forHeight, texts.forOverlay, texts.forHorizon])}</Line>
      {keptTiles ? (
        <>
          {line(texts.fromNetwork, 'network')}
          {line(texts.fromStorage, 'storage')}
        </>
      ) : (
        line(texts.fromNetworkOrCache, 'network')
      )}
      {line(texts.fromMemory, 'memory')}
      {line(texts.unavailable, 'unavailable')}
      <Line name={texts.memoryUsed}>{texts.mebibytes(usedMiB)}</Line>
    </>
  );
}

function Day({ overlay }: Pick<DebugBoxProps, 'overlay'>) {
  const state = overlay.dayState.value;
  const kilometres = (cells: number) =>
    state ? Math.round((cells * state.area.cellPt * metresPerPt(state.at.lat, state.area.zoom)) / 1000) : 0;
  return (
    <>
      <Line name={texts.stepsReady}>{state && texts.of(state.ready, state.steps)}</Line>
      <Line name={texts.cellAndStep}>{state && texts.resolution(state.cellPt, state.stepMs / 60_000)}</Line>
      <Line name={texts.areaAndZoom}>
        {state && texts.area(kilometres(state.area.columns), kilometres(state.area.rows), state.area.zoom)}
      </Line>
      <Line name={texts.cellsReused}>{state && texts.percent(Math.round(100 * state.reusedShare))}</Line>
      <Line name={texts.keptDays}>{state && String(state.keptDays)}</Line>
    </>
  );
}

function Agreement({ overlay }: Pick<DebugBoxProps, 'overlay'>) {
  const result = overlay.agreement.value;
  return <Line name={texts.agreement}>{result && texts.agreeing(result.agreeing, result.checked)}</Line>;
}

/** A name with its latest value since the launch. */
function Line({ name, isUnder, children }: { name: string; isUnder?: boolean; children: ComponentChildren }) {
  return (
    <p class={isUnder ? 'under' : undefined} {...oneText}>
      <span>{name}</span> <span>{children ?? texts.loading}</span>
    </p>
  );
}

/** The table of the tiles: the height, the overlay and the horizon, each at the right of its column. */
const columns = (values: readonly (string | number)[]) =>
  values.map((value, i) => String(value).padStart(i ? COLUMN_LETTERS : 0)).join('');
const COLUMN_LETTERS = 8;
