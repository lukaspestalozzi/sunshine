package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.ElevationInput
import sunshine.harness.cases.ElevationResult
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation

/**
 * The kind `elevation` (`spec/cases/README.md` 3.6): computes, with the app's own code of
 * `sunshine.core`, the elevation at each point at the input's DEM zoom by the app's bilinear
 * interpolation (`TileTerrain`, TERR-1 to TERR-3), on `env.tiles` (pinned sets, sampled pixels, or
 * the recorded 0 m tiles whose keys give `tiles`) or on the synthetic tile of the input; the
 * decoded heights of the samples; the weights of the interpolation (`demPixel`). `KindChecks`
 * derives the fields of `[expected]` from the result.
 *
 * Package 15 writes the body. Until then the kind's cases fail with "no calculation for kind
 * elevation" (design D6.1): never skipped.
 */
fun elevationKind(input: ElevationInput, env: CaseEnv): ElevationResult = throw NoCalculation(Kind.ELEVATION)
