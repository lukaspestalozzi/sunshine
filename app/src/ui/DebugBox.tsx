import type { Port } from '../platform/port';
import type { ElevationTiles } from '../state/elevation';
import { settings } from '../state/settings';
import { oneText } from './oneText';
import { longestPause, restartLongestPause } from './pause';
import { texts } from './texts';

interface DebugBoxProps {
  readonly port: Port;
  /** The tiles of the altitude. */
  readonly tiles: Pick<ElevationTiles, 'counts' | 'usedMiB'>;
}

/** What Sunshine does inside, while a debug switch is on (CFG-4). It takes the room that everything else leaves (VIEW-11). */
export function DebugBox({ port, tiles }: DebugBoxProps) {
  const showsTimings = settings.timings.value;
  const showsTiles = settings.tiles.value;
  if (!showsTimings && !showsTiles) return null;
  return (
    <div class="debug-room">
      <div class="debug">
        {showsTimings && (
          <button type="button" class="pause" onClick={restartLongestPause}>
            <span>{texts.longestPause}</span> <span>{texts.milliseconds(longestPause.value)}</span>
          </button>
        )}
        {showsTiles && <HeightTiles port={port} tiles={tiles} />}
      </div>
    </div>
  );
}

function HeightTiles({ port: { keptTiles }, tiles: { counts, usedMiB } }: DebugBoxProps) {
  const { network, storage, memory, unavailable } = counts.value;
  return (
    <>
      <p>{texts.heightTiles}</p>
      {keptTiles ? (
        <>
          <Line name={texts.fromNetwork} value={network} />
          <Line name={texts.fromStorage} value={storage} />
        </>
      ) : (
        <Line name={texts.fromNetworkOrCache} value={network} />
      )}
      <Line name={texts.fromMemory} value={memory} />
      <Line name={texts.unavailable} value={unavailable} />
      <Line name={texts.memoryUsed} value={texts.mebibytes(usedMiB.value)} />
    </>
  );
}

function Line({ name, value }: { name: string; value: number | string }) {
  return (
    <p class="under" {...oneText}>
      <span>{name}</span> <span>{value}</span>
    </p>
  );
}
