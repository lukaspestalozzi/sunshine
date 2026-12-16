package sunshine.harness.cases.kinds

import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.Kind
import sunshine.harness.cases.NoCalculation
import sunshine.harness.cases.TerrariumDecodeInput
import sunshine.harness.cases.TerrariumDecodeResult

/**
 * The kind `terrarium-decode` (`spec/cases/README.md` 3.5): computes, with the app's own code of
 * `sunshine.core`, the height of each colour by the app's Terrarium decoding (`terrariumHeight`,
 * TERR-1), the colour given as an opaque ARGB pixel. `KindChecks` derives the fields of
 * `[expected]` from the result.
 *
 * Package 15 writes the body. Until then the kind's cases fail with "no calculation for kind
 * terrarium-decode" (design D6.1): never skipped.
 */
fun terrariumDecodeKind(input: TerrariumDecodeInput, env: CaseEnv): TerrariumDecodeResult = throw NoCalculation(Kind.TERRARIUM_DECODE)
