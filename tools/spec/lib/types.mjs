// The parameter types (STEPS.md 3.2), enumerations (3.3), points (3.5) and requests (3.6), each as
// a strict reader. Trust-critical (QA-8).
//
// A reader is a function (text, pos) -> [end, …]: every position at which a value of the type that
// starts at pos can end. The grammar of the types is written here by hand, from section 3; what
// section 3 gives as lists (the enumerations' values, the named positions, the works, the test ids,
// the tile sets) is read from the documents and handed in as `env`. lib/steps-doc.mjs checks at
// every load that the document still names exactly the types and forms implemented here.

import { subPattern } from './pattern.mjs';

const uniq = (a) => (a.length < 2 ? a : [...new Set(a)]);
const lit = (s) => (t, p) => (t.startsWith(s, p) ? [p + s.length] : []);
const rx = (re, ok) => {
  const r = new RegExp(re.source, 'yu');
  return (t, p) => {
    r.lastIndex = p;
    const m = r.exec(t);
    if (!m || m[0].length === 0) return [];
    if (ok && !ok(m)) return [];
    return [p + m[0].length];
  };
};
const seq = (...ps) => (t, p) => {
  let ends = [p];
  for (const q of ps) {
    const next = [];
    for (const e of ends) for (const x of q(t, e)) next.push(x);
    ends = uniq(next);
    if (ends.length === 0) break;
  }
  return ends;
};
const alt = (...ps) => (t, p) => uniq(ps.flatMap((q) => q(t, p)));
const opt = (q) => (t, p) => uniq([p, ...q(t, p)]);
const check = (q, fn) => (t, p) => q(t, p).filter((e) => fn(t.slice(p, e)));
const sepBy1 = (item, sep) => (t, p) => {
  const out = new Set();
  let frontier = item(t, p);
  while (frontier.length) {
    const next = [];
    for (const e of frontier) {
      if (out.has(e)) continue;
      out.add(e);
      for (const s of sep(t, e)) for (const x of item(t, s)) next.push(x);
    }
    frontier = next;
  }
  return [...out];
};
const words = (...ws) => alt(...ws.map(lit));

/** The types of 3.2 that this module implements (3.5 and 3.6 included). */
export const TYPE_NAMES = [
  'text', 'target', 'position', 'n', 'zoom', 'distance', 'height', 'angle', 'duration', 'date',
  'time', 'clock', 'datetime', 'instant', 'zone', 'server', 'key', 'zooms', 'sets', 'colour',
  'tolerance', 'label', 'text-list', 'target-list', 'point', 'requests', 'request-kind', 'request',
];

/** The enumerations of 3.3 that this module implements. */
export const ENUM_NAMES = [
  'count', 'dir', 'side', 'state', 'access', 'answer', 'accuracy', 'setting', 'insets', 'defect',
  'stored', 'settings-page', 'text-tolerance', 'identity', 'bound', 'role', 'work', 'computation',
  'kept', 'region-state',
];

/** Enumerations whose reader is written by hand; the others are read from their values in 3.3. */
export const CUSTOM_ENUMS = {
  // name: the code spans that 3.3 must hold for it, outside parentheses, in order
  count: ['no', 'exactly {n}', 'at most {n}', 'at least {n}'],
  insets: ['T {n} pt', 'B {n} pt', 'L {n} pt', 'R {n} pt', 'and'],
  work: [],
  computation: [
    'Sun & shade computation', 'Sun & shade computations', 'Sun & shade', 'horizon computation',
    'horizon computations',
  ],
  'region-state': ['complete, downloaded {duration} ago', 'incomplete at {n} %'],
};

/** The forms of 3.5 and 3.6 as the document writes them; steps-doc.mjs compares them. */
export const POINT_FORMS = [
  'the crosshair', '{n} pt right of the crosshair', '{n} pt left of the crosshair',
  '{n} pt above the crosshair', '{n} pt below the crosshair', '({n}, {n}) pt from the crosshair',
  'the map position {position}', 'the time tape at {time}', "{n} pt left of the time tape's needle",
  "{n} pt right of the time tape's needle", 'the centre of {target}',
];
export const REQUESTS_FORMS = [
  'every request to {server}', 'the next request to {server}', 'the next {n} requests to {server}',
  'every map tile', 'every map tile of zoom {zooms}', 'the map tile {key}', 'every elevation tile',
  'every elevation tile of zoom {zooms}', 'the elevation tile {key}', 'every search',
  'the search for {text}',
];
export const REQUEST_KIND_FORMS = [
  'request(s) to {server}', 'map tile request(s)', 'elevation tile request(s)', ' of zoom {zooms}',
  'search request(s)', 'request(s) for the map tile {key}', 'request(s) for the elevation tile {key}',
  'request(s) for the search {text}', 'different map tiles', 'different elevation tiles',
  ' of zoom {zooms}',
];
export const REQUEST_FORMS = [
  'the first/last request to {server}', 'the first/last request for the map tile {key}',
  'the first/last request for the elevation tile {key}', 'the first/last request for the search {text}',
];
export const SERVERS = ['tile.opentopomap.org', 'tiles.mapterhorn.com', 'photon.komoot.io'];
export const TOLERANCE_UNITS = ['pt', 'm', 'ms', 's', 'min'];
export const DURATION_UNITS = ['ms', 's', 'min', 'h', 'day', 'days'];

let zoneLookup = null;
/** True for an IANA time zone id that this Node knows, written in its own letter case. */
export function isZone(id) {
  if (!/^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)*$/.test(id)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: id });
  } catch {
    return false;
  }
  if (!zoneLookup) {
    zoneLookup = new Map(Intl.supportedValuesOf('timeZone').map((z) => [z.toLowerCase(), z]));
  }
  const canonical = zoneLookup.get(id.toLowerCase());
  return canonical === undefined || canonical === id;
}

/** True for a calendar date written YYYY-MM-DD. */
export function isDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (mo < 1 || mo > 12 || d < 1) return false;
  const days = [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return d <= days[mo - 1];
}

/** Which form of {tolerance} a written tolerance has: a unit, '°', '%', 'per channel' or ''. */
export function toleranceKind(text) {
  const m = /^\(±\d+(?:\.\d+)?(?: (pt|m|ms|s|min|%|per channel)|(°))?\)$/.exec(text);
  if (!m) return null;
  return m[1] ?? m[2] ?? '';
}

/**
 * Builds the readers.
 * env: { testIds: [{ id, regex }], namedPositions: [name], tileSets: [name],
 *        enums: { name: [value, …] }, works: [text, …] }
 * The result has one reader per type name, and `state`: set state.laxTargets to accept any `#…`
 * target; the unknown ids are then collected in state.unknownIds (for the lint's messages).
 */
export function createTypes(env) {
  const types = Object.create(null);
  const state = { laxTargets: false, unknownIds: [] };
  const ref = (name) => (t, p) => types[name](t, p);
  const sub = (src) => subPattern(src, types);

  const N = rx(/[-−]?\d+(?:\.\d+)?/);
  const UN = rx(/\d+(?:\.\d+)?/); // unsigned
  const WHOLE = rx(/(?:0|[1-9]\d*)(?![\d.])/);
  const backticked = (ok) => rx(/`([^`]+)`/, ok ? (m) => ok(m[1]) : undefined);

  const isTestId = (id) => env.testIds.some((x) => x.regex.test(id));

  types.text = backticked();
  types.label = backticked();
  types.target = backticked((inner) => {
    if (!inner.startsWith('#')) return true;
    if (isTestId(inner.slice(1))) return true;
    if (state.laxTargets) {
      state.unknownIds.push(inner);
      return true;
    }
    return false;
  });
  types.n = N;
  types.zoom = N;
  types.distance = seq(N, lit(' '), words('m', 'km'));
  types.height = types.distance;
  types.angle = seq(N, lit('°'));
  types.duration = seq(UN, lit(' '), words(...DURATION_UNITS));
  types.date = rx(/\d{4}-\d{2}-\d{2}/, (m) => isDate(m[0]));
  const offset = rx(/UTC(?:([+-])(1[0-4]|[0-9])(?::([0-5]\d))?)?/, (m) => !(m[2] === '0' && m[3] === undefined));
  types.clock = rx(/(?:[01]\d|2[0-3]):[0-5]\d(?![\d:])/);
  types.time = seq(rx(/(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?![\d:])/), opt(seq(lit(' '), offset)));
  types.datetime = seq(ref('date'), lit(' '), ref('time'));
  types.instant = alt(seq(N, lit(' s')), ref('datetime'), seq(ref('duration'), lit(' after '), ref('request')));
  types.zone = backticked(isZone);
  types.server = backticked((s) => SERVERS.includes(s));
  types.key = backticked((s) => {
    const m = /^(0|[1-9]\d*)\/(0|[1-9]\d*)\/(0|[1-9]\d*)$/.exec(s);
    if (!m) return false;
    const [z, x, y] = [+m[1], +m[2], +m[3]];
    return z <= 24 && x < 2 ** z && y < 2 ** z;
  });
  types.zooms = alt(
    WHOLE,
    seq(WHOLE, lit(' and '), WHOLE),
    check(seq(WHOLE, lit(' to '), WHOLE), (s) => {
      const [a, b] = s.split(' to ').map(Number);
      return a < b;
    }),
  );
  types.sets = sepBy1(backticked((s) => env.tileSets.includes(s)), lit(' and '));
  types.colour = rx(/#[0-9A-F]{6}(?![0-9A-Za-z])/);
  types.tolerance = alt(
    seq(lit('(±'), UN, lit(' '), words(...TOLERANCE_UNITS, '%', 'per channel'), lit(')')),
    seq(lit('(±'), UN, lit('°)')),
    seq(lit('(±'), UN, lit(')')),
  );
  const list = (item) => seq(sepBy1(item, lit(', ')), opt(seq(lit(' and '), item)));
  types['text-list'] = list(ref('text'));
  types['target-list'] = list(ref('target'));

  // {position}: coordinates, or a name of 3.7
  const coordinates = seq(
    check(UN, (s) => +s <= 90), lit('° '), words('N', 'S'), lit(', '),
    check(UN, (s) => +s <= 180), lit('° '), words('E', 'W'),
  );
  types.position = alt(coordinates, ...env.namedPositions.map(lit));

  // {point} (3.5)
  types.point = alt(
    lit('the crosshair'),
    seq(N, lit(' pt '), words('right of', 'left of', 'above', 'below'), lit(' the crosshair')),
    seq(lit('('), N, lit(', '), N, lit(') pt from the crosshair')),
    seq(lit('the map position '), ref('position')),
    seq(lit('the time tape at '), ref('time')),
    seq(N, lit(' pt '), words('left', 'right'), lit(" of the time tape's needle")),
    seq(lit('the centre of '), ref('target')),
  );

  // 3.6
  const ofZoom = opt(seq(lit(' of zoom '), ref('zooms')));
  types.requests = alt(
    seq(lit('every request to '), ref('server')),
    seq(lit('the next request to '), ref('server')),
    seq(lit('the next '), WHOLE, lit(' requests to '), ref('server')),
    seq(lit('every '), words('map', 'elevation'), lit(' tile'), ofZoom),
    seq(lit('the '), words('map', 'elevation'), lit(' tile '), ref('key')),
    lit('every search'),
    seq(lit('the search for '), ref('text')),
  );
  const requestS = words('request', 'requests');
  const tileOrSearch = alt(
    seq(lit('the '), words('map', 'elevation'), lit(' tile '), ref('key')),
    seq(lit('the search '), ref('text')),
  );
  types['request-kind'] = alt(
    seq(requestS, lit(' to '), ref('server')),
    seq(words('map', 'elevation'), lit(' tile '), requestS, ofZoom),
    seq(lit('search '), requestS),
    seq(requestS, lit(' for '), tileOrSearch),
    seq(lit('different '), words('map', 'elevation'), lit(' tiles'), ofZoom),
  );
  types.request = seq(
    lit('the '), words('first', 'last'), lit(' request '),
    alt(seq(lit('to '), ref('server')), seq(lit('for '), tileOrSearch)),
  );

  // 3.3: enumerations read from their values, then the ones written by hand
  for (const [name, values] of Object.entries(env.enums)) {
    if (name in CUSTOM_ENUMS) continue;
    types[name] = alt(...values.map(sub));
  }
  types.count = alt(lit('no'), seq(words('exactly', 'at most', 'at least'), lit(' '), WHOLE));
  types.insets = check(
    sepBy1(seq(words('T', 'B', 'L', 'R'), lit(' '), UN, lit(' pt')), lit(' and ')),
    (s) => {
      const sides = s.split(' and ').map((x) => x[0]);
      return new Set(sides).size === sides.length;
    },
  );
  types.work = alt(...env.works.map(lit));
  types.computation = words(
    'Sun & shade computation', 'Sun & shade computations', 'horizon computation', 'horizon computations',
  );
  types['region-state'] = alt(
    seq(lit('complete, downloaded '), ref('duration'), lit(' ago')),
    seq(lit('incomplete at '), check(WHOLE, (s) => +s <= 99), lit(' %')),
  );

  return { types, state };
}

/** Sample values of every type, for the self-test of the vocabulary (no two patterns overlap). */
export function sampleValues(env) {
  const s = {
    text: ['`Got it`', '`#1 is not shown (±1) and 2 s pass:`'],
    label: ['`held`'],
    target: ['`#now-button`', '`Got it`'],
    n: ['12', '-1.5'],
    zoom: ['12.4'],
    distance: ['5.1 km', '500 m'],
    height: ['500 m', '-20 m'],
    angle: ['30°', '-1.0°'],
    duration: ['300 ms', '1 day', '2 s', '5 min', '3 h', '31 days'],
    date: ['2025-12-21'],
    time: ['08:05', '02:30 UTC+2', '00:56:10 UTC-5', '12:00 UTC'],
    clock: ['02:30'],
    datetime: ['2025-03-09 12:00', '2025-03-09 01:30 UTC+5:30'],
    instant: ['3 s', '2025-12-21 15:00', '0.1 s after the first request for the search `eig`'],
    zone: ['`America/New_York`'],
    server: SERVERS.map((x) => `\`${x}\``),
    key: ['`12/2137/1445`'],
    zooms: ['12', '13 and 14', '10 to 14'],
    sets: env.tileSets.length > 1
      ? [`\`${env.tileSets[0]}\``, `\`${env.tileSets[0]}\` and \`${env.tileSets[1]}\``]
      : [`\`${env.tileSets[0]}\``],
    colour: ['#89A2C0'],
    tolerance: ['(±0.0001°)', '(±0.01)', '(±10 %)', '(±2 per channel)', '(±0.5 pt)', '(±1 min)'],
    'text-list': ['`Earlier`', '`Earlier` and `Later`', '`a`, `b` and `c`', '`a`, `b`, `c`'],
    'target-list': ['`#map`', '`#map`, `#sun-panel` and `OK`'],
    position: ['46.6863° N, 7.8632° E', '33.9° S, 151.2° W', ...env.namedPositions],
    point: [
      'the crosshair', '100 pt right of the crosshair', '5 pt left of the crosshair',
      '5 pt above the crosshair', '5 pt below the crosshair', '(8, -8) pt from the crosshair',
      'the map position Interlaken', 'the time tape at 08:05', "10 pt left of the time tape's needle",
      "10 pt right of the time tape's needle", 'the centre of `#map`',
    ],
    requests: [
      'every request to `photon.komoot.io`', 'the next request to `tiles.mapterhorn.com`',
      'the next 3 requests to `tile.opentopomap.org`', 'every map tile', 'every map tile of zoom 10 to 14',
      'the map tile `12/2137/1445`', 'every elevation tile', 'every elevation tile of zoom 14',
      'the elevation tile `12/2137/1445`', 'every search', 'the search for `eiger`',
    ],
    'request-kind': [
      'request to `photon.komoot.io`', 'requests to `photon.komoot.io`', 'map tile requests',
      'elevation tile request of zoom 12', 'search requests', 'request for the map tile `12/2137/1445`',
      'requests for the elevation tile `12/2137/1445`', 'requests for the search `eig`',
      'different map tiles', 'different elevation tiles of zoom 13 and 14',
    ],
    request: [
      'the first request to `photon.komoot.io`', 'the last request for the map tile `12/2137/1445`',
      'the first request for the elevation tile `12/2137/1445`', 'the last request for the search `eig`',
    ],
    count: ['no', 'exactly 1', 'at most 4', 'at least 2'],
    insets: ['T 24 pt', 'T 24 pt and B 34 pt and L 0 pt and R 0 pt'],
    work: env.works,
    computation: ['Sun & shade computation', 'Sun & shade computations', 'horizon computation', 'horizon computations'],
    'region-state': ['complete, downloaded 2 days ago', 'incomplete at 40 %'],
  };
  const fill = (v) => v.replace(/\{([a-z-]+)\}/g, (_, name) => {
    const list = s[name];
    if (!list) throw new Error(`no sample for {${name}}`);
    return list[0];
  });
  for (const [name, values] of Object.entries(env.enums)) {
    if (!(name in s)) s[name] = values.map(fill);
  }
  return s;
}
