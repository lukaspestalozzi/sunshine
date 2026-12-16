package sunshine.harness.cases.kinds

import sunshine.core.terrariumHeight
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.TerrariumDecodeInput
import sunshine.harness.cases.TerrariumDecodeResult

/**
 * The kind `terrarium-decode` (`spec/cases/README.md` 3.5): computes, with the app's own code of
 * `sunshine.core`, the height of each colour by the app's Terrarium decoding (`terrariumHeight`,
 * TERR-1), the colour given as an opaque ARGB pixel. `KindChecks` derives the fields of
 * `[expected]` from the result.
 */
fun terrariumDecodeKind(input: TerrariumDecodeInput, env: CaseEnv): TerrariumDecodeResult =
    TerrariumDecodeResult(input.rgb.map { terrariumHeight(OPAQUE or it) })

private const val OPAQUE = 0xFF000000.toInt()
