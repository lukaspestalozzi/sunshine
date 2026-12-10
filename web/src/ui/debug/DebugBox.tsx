/**
 * The debug box (DEBUG-2, UI-21): shown while at least one debug switch is on, with the lines of
 * the groups switched on, one value per line, in the debug typeface. It reads the latest values
 * that the other parts of the app record (services/debug/records); a value not recorded yet shows
 * `–` (DEBUG-3). The box never scrolls: lines that do not fit are cut off at the bottom by the
 * column it sits in (UI-14, UI-17).
 */
import { useComputed } from '@preact/signals';
import { debugLines } from '../../core/text/debug';
import { readDebugValues } from '../../services/debug/records';
import { useApp } from '../context';
import './debug.css';

export function DebugBox() {
  const { settings, debug } = useApp();
  const lines = useComputed(() => {
    const s = settings.value;
    const groups = {
      timings: s.debugTimings,
      tiles: s.debugTiles,
      dayState: s.debugDayState,
      agreement: s.debugAgreement,
    };
    if (!groups.timings && !groups.tiles && !groups.dayState && !groups.agreement) return null;
    return debugLines(groups, readDebugValues(debug));
  });
  const shown = lines.value;
  if (shown === null) return null;
  return (
    <div class="debug-box" data-testid="debug-box">
      {shown.map((line, i) => (
        <div key={i} class="debug-line">
          {line}
        </div>
      ))}
    </div>
  );
}
