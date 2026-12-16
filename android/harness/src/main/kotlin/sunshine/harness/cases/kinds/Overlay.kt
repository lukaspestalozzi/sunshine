package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation
import sunshine.harness.cases.OverlayInput
import sunshine.harness.cases.OverlayResult

/**
 * The kind `overlay` (`spec/cases/README.md` 3.10): computes, with the app's own code of
 * `sunshine.core`, every cell of the overlay of OVL-3 for the view (`overlayGrid`,
 * `computeOverlay`, without kept days), with the sun at the map centre at the instant or the
 * synthetic sun, on `env.ground` or `env.tiles`; with `agreementWanted`, the point sunshine at each
 * cell's sample point (two grid azimuths around the sun's suffice). `KindChecks` derives the fields
 * of `[expected]` from the result.
 *
 * Package 19 writes the body. Until then the kind's cases fail with "no calculation for kind
 * overlay" (design D6.1): never skipped.
 */
fun overlayKind(input: OverlayInput, env: CaseEnv): OverlayResult = throw NoCalculation(Kind.OVERLAY)
