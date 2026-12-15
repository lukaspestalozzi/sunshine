// The computations of each page load: a horizon at the load, and three Sun & shade steps of one day, of which
// the first is abandoned and computed again after it. The second page load of the tab adds one horizon at 5 s.
const stub = window.__stub;
const { platform } = stub;
const loads = Number(window.sessionStorage.getItem('stage-computations') ?? '0') + 1;
window.sessionStorage.setItem('stage-computations', String(loads));
const now = platform.clock.now();
const area = { centre: { lat: 46.6863, lon: 7.8632 }, zoom: 12, widthPt: 400, heightPt: 850 };
const day = { area, date: { y: 2025, m: 12, d: 21 }, cellPt: 8, stepMin: 10 };
const noon = Date.parse('2025-12-21T11:00:00Z');
const records = [
  { seq: 1, kind: 'horizon', startedAt: now, endedAt: now },
  { seq: 2, kind: 'Sun & shade', startedAt: now, endedAt: null, day, step: noon },
  { seq: 3, kind: 'Sun & shade', startedAt: now, endedAt: now, day, step: noon },
  { seq: 4, kind: 'Sun & shade', startedAt: now, endedAt: now, day, step: noon + 600_000 },
];
if (window.__mapTwice) records.push({ seq: 5, kind: 'Sun & shade', startedAt: now, endedAt: now, day, step: noon });
if (loads === 2) {
  platform.clock.setTimeout(
    () => records.push({ seq: 6, kind: 'horizon', startedAt: platform.clock.now(), endedAt: null }),
    5000,
    'the horizon of the stage',
  );
}
stub.provide({ computations: () => records.map((r) => ({ ...r })) });
