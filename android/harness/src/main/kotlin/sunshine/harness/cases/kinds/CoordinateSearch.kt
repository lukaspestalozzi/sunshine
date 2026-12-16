package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.CoordinateSearchInput
import sunshine.harness.cases.CoordinateSearchResult
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation

/**
 * The kind `coordinate-search` (`spec/cases/README.md` 3.15): computes, with the app's own code of
 * `sunshine.core`, the position of each text that the search reads as coordinates (`parseCoords`,
 * FIND-6), null for a text that it would search as a name. `KindChecks` derives the fields of
 * `[expected]` from the result.
 *
 * Package 16 writes the body. Until then the kind's cases fail with "no calculation for kind
 * coordinate-search" (design D6.1): never skipped.
 */
fun coordinateSearchKind(input: CoordinateSearchInput, env: CaseEnv): CoordinateSearchResult = throw NoCalculation(Kind.COORDINATE_SEARCH)
