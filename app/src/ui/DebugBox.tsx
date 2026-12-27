import type { Port } from '../platform/port';
import type { ElevationTiles } from '../state/elevation';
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
  /** The tiles of the altitude. */
  readonly tiles: Pick<ElevationTiles, 'counts' | 'usedMiB'>;
}

/** What Sunshine does inside, while a debug switch is on (CFG-4). It takes the room that everything else leaves (VIEW-11). */
export function DebugBox({ port, sun, tiles }: DebugBoxProps) {
  const showsTimings = settings.timings.value;
  const showsTiles = settings.tiles.value;
  if (!showsTimings && !showsTiles) return null;
  return (
    <div class="debug-room">
      <div class="debug" ref={box('debug')}>
        {showsTimings && <Timings sun={sun} />}
        {showsTiles && <Tiles port={port} sun={sun} tiles={tiles} />}
      </div>
    </div>
  );
}

function Timings({ sun: { finder, periodsMs } }: { sun: Sun }) {
  const horizon = finder.time.value;
  const periods = periodsMs.value;
  return (
    <>
      <button type="button" class="pause" onClick={restartLongestPause}>
        <span>{texts.longestPause}</span> <span>{texts.milliseconds(longestPause.value)}</span>
      </button>
      <Line name={texts.horizonTime} values={[horizon ? texts.horizonMilliseconds(horizon.ms, horizon.tilesMs) : texts.loading]} />
      <Line name={texts.sunPeriods} values={[periods === null ? texts.loading : texts.milliseconds(periods)]} />
    </>
  );
}

function Tiles({ port: { keptTiles }, sun: { finder, usedBytes }, tiles }: DebugBoxProps) {
  const counts = [tiles.counts.value, finder.counts.value];
  const line = (name: string, source: keyof TileCounts) => (
    <Line name={name} values={counts.map((one) => one[source])} isUnder />
  );
  return (
    <>
      <Line name={texts.tilesRead} values={[texts.forHeight, texts.forHorizon]} />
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
      <Line name={texts.memoryUsed} values={[texts.mebibytes(tiles.usedMiB.value + usedBytes.value / 2 ** 20)]} />
    </>
  );
}

/** A name with its value or, in the table of the tiles, with one value for the height and one for the horizon. */
function Line({ name, values, isUnder }: { name: string; values: readonly (string | number)[]; isUnder?: boolean }) {
  // The values stand at the right, the last one outermost.
  return (
    <p class={isUnder ? 'under' : undefined} {...oneText}>
      <span>{name}</span>{' '}
      {values.length > 1 ? (
        <span>{values.map((value, i) => String(value).padStart(i ? COLUMNS : 0)).join('')}</span>
      ) : (
        <span>{values[0]}</span>
      )}
    </p>
  );
}

/** The width of the last column, in letters. */
const COLUMNS = 10;
