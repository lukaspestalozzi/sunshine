/**
 * The search core's public API (3.10): import from `core/search`, not from its files.
 */
export { foldText, foldedWords, isBlank, nameKey, normalizeText, sameName, wordsMatch } from './text';
export {
  PHOTON_API,
  PHOTON_LIMIT,
  parsePhotonAnswer,
  photonUrl,
  placeOfFeature,
  roundedCrosshair,
  type Place,
  type RoundedCrosshair,
} from './photon';
export {
  MAX_ENTRIES,
  MERGE_RADIUS_M,
  answerEntries,
  coordinatesEntry,
  entryOf,
  mergeDuplicates,
  savedMatchEntries,
  secondLineOf,
  titleOf,
  typeLabelOf,
  type Entry,
} from './entries';
export { CHOSEN_MIN_ZOOM, chosenZoom, fitZoom } from './fit-zoom';
export { SavedIndex, answerKey, type SavedAnswerRecord, type SavedPlaceRecord } from './saved-index';
