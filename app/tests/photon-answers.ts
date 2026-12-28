/*
 * Answers of Photon for the tests, with `lang=default`. Names, kinds, positions and extents are those that the real server
 * gave on 28 December 2026. The numbers of Wildstrubel and Davos and the extent of the Genfergasse are made up. Tests never
 * ask the real server.
 */

type Properties = Readonly<Record<string, string | number | readonly number[]>>;

/** A result as GeoJSON has it. */
export const result = (lon: number, lat: number, properties: Properties) => ({
  type: 'Feature',
  properties,
  geometry: { type: 'Point', coordinates: [lon, lat] },
});

/** The text of an answer. */
export const answerOf = (features: readonly unknown[]) => JSON.stringify({ type: 'FeatureCollection', features });

const BERN = { state: 'Bern/Berne', country: 'Schweiz/Suisse/Svizzera/Svizra', countrycode: 'CH' };
/** `R1682529` in the two properties that hold it. */
const object = (id: string) => ({ osm_type: id.slice(0, 1), osm_id: Number(id.slice(1)) });

export const LAUTERBRUNNEN = result(7.9078016, 46.5939043, {
  ...object('R1682529'),
  osm_key: 'place',
  osm_value: 'village',
  type: 'city',
  name: 'Lauterbrunnen',
  county: 'Verwaltungskreis Interlaken-Oberhasli',
  ...BERN,
  extent: [7.8063083, 46.6293943, 8.0070611, 46.4772577],
});
const LAUBERHORN = result(7.9480344, 46.5925196, {
  ...object('N272880580'),
  osm_key: 'natural',
  osm_value: 'peak',
  type: 'house',
  name: 'Lauberhorn',
  city: 'Grindelwald',
  county: 'Verwaltungskreis Interlaken-Oberhasli',
  ...BERN,
});

const lau = [
  LAUTERBRUNNEN,
  LAUBERHORN,
  result(8.128207, 46.5832664, {
    ...object('N413907884'), osm_key: 'natural', osm_value: 'peak', type: 'house', name: 'Lauteraarhorn', city: 'Guttannen', ...BERN,
  }),
  result(8.1537077, 46.5673024, {
    ...object('N11537929273'), osm_key: 'natural', osm_value: 'peak', type: 'house', name: 'Lauteraar Rothörner',
    city: 'Guttannen', ...BERN,
  }),
  // 496 m from the village, with the same name.
  result(7.9080357, 46.5983618, {
    ...object('N6037884620'), osm_key: 'railway', osm_value: 'station', type: 'house', name: 'Lauterbrunnen', street: 'Station',
    housenumber: '469k', city: 'Lauterbrunnen', ...BERN,
  }),
  result(7.7418169, 46.9644914, {
    ...object('R1682528'), osm_key: 'place', osm_value: 'village', type: 'city', name: 'Lauperswil', county: 'Verwaltungskreis Emmental',
    ...BERN, extent: [7.6974471, 46.9948381, 7.7983515, 46.9322783],
  }),
  result(8.1559938, 46.5893675, {
    ...object('R1647456'), osm_key: 'natural', osm_value: 'glacier', type: 'other', name: 'Lauteraargletscher', city: 'Guttannen', ...BERN,
    extent: [8.1128534, 46.6110087, 8.1886737, 46.5677778],
  }),
  result(7.8501322, 46.682629, {
    ...object('W150641185'), osm_key: 'building', osm_value: 'yes', type: 'house', name: 'Laufkraftwerk am Schiffahrtskanal - EW Zentrale',
    street: 'Kanalpromenade', housenumber: '2', city: 'Interlaken', ...BERN,
  }),
  result(8.2221825, 46.5700751, {
    ...object('N10048744013'), osm_key: 'tourism', osm_value: 'alpine_hut', type: 'house', name: 'Lauteraarhütte',
    city: 'Guttannen', ...BERN,
  }),
];

const oeschinensee = [
  result(7.7268429, 46.4984951, {
    ...object('W4806832'), osm_key: 'water', osm_value: 'lake', type: 'other', name: 'Oeschinensee', city: 'Kandersteg', ...BERN,
    extent: [7.7137337, 46.5028526, 7.7371377, 46.4940417],
  }),
  result(7.7134739, 46.4973119, {
    ...object('N1340395382'), osm_key: 'place', osm_value: 'hamlet', type: 'locality', name: 'Oeschinensee', city: 'Kandersteg', ...BERN,
  }),
  result(7.7134946, 46.4972729, {
    ...object('N4264578929'), osm_key: 'tourism', osm_value: 'information', type: 'house', name: 'Oeschinensee',
    city: 'Kandersteg', ...BERN,
  }),
  // The same object twice, as Photon gives it.
  ...['hotel', 'restaurant'].map((osm_value) =>
    result(7.7146749, 46.4977442, {
      ...object('W172272290'), osm_key: osm_value === 'hotel' ? 'tourism' : 'amenity',
      osm_value, type: 'house', name: 'Berghaus Oeschinensee',
      city: 'Kandersteg', ...BERN,
    }),
  ),
];

const geneve = [
  result(6.1466014, 46.2017559, {
    ...object('R1685488'), osm_key: 'place', osm_value: 'city', type: 'city', name: 'Genève', state: 'Genève', countrycode: 'CH',
    extent: [6.1102325, 46.2318859, 6.1758454, 46.1777742],
  }),
  result(7.4467, 46.9485, {
    ...object('W37766458'), osm_key: 'highway', osm_value: 'residential', type: 'street', name: 'Genfergasse', city: 'Bern', ...BERN,
    extent: [7.4401, 46.9492, 7.4437, 46.9487],
  }),
];

const wildstrubel = [
  result(7.5284329, 46.4005085, {
    ...object('N26863258'), osm_key: 'natural', osm_value: 'peak', type: 'house', name: 'Wildstrubel', city: 'Lenk', ...BERN,
  }),
];

const davos = [
  result(9.8236892, 46.796198, {
    ...object('R1684444'), osm_key: 'place', osm_value: 'town', type: 'city', name: 'Davos',
    state: 'Graubünden/Grigioni/Grischun', countrycode: 'CH',
    extent: [9.6691261, 46.8596587, 9.9670732, 46.6702589],
  }),
];

/** What the tests' own server finds for a text: the places of which a word begins with it. */
const ALL = [...lau, ...oeschinensee, ...geneve, ...wildstrubel, ...davos];
const wordsOf = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u);
export function answerTo(text: string): string {
  if (text === 'genf') return answerOf(geneve);
  const typed = wordsOf(text).join(' ');
  return answerOf(ALL.filter(({ properties }) => wordsOf(String(properties.name)).join(' ').startsWith(typed)).slice(0, 10));
}
