package sunshine.harness.cases.kinds

import sunshine.core.parseCoords
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.CoordinateSearchInput
import sunshine.harness.cases.CoordinateSearchResult

/**
 * The kind `coordinate-search` (`spec/cases/README.md` 3.15): computes, with the app's own code of
 * `sunshine.core`, the position of each text that the search reads as coordinates (`parseCoords`,
 * FIND-6), null for a text that it would search as a name. Each text is passed as typed, unchanged:
 * the search field hands `parseCoords` the field's text. `KindChecks` derives the fields of
 * `[expected]` from the result.
 */
fun coordinateSearchKind(input: CoordinateSearchInput, env: CaseEnv): CoordinateSearchResult =
    CoordinateSearchResult(input.texts.map { parseCoords(it)?.position })
