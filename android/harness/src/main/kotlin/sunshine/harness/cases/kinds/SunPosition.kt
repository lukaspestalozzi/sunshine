package sunshine.harness.cases.kinds

import sunshine.core.aboveHorizon
import sunshine.core.apparentElevation
import sunshine.core.sunPosition
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.SunPositionInput
import sunshine.harness.cases.SunPositionResult

/**
 * The kind `sun-position` (`spec/cases/README.md` 3.1): computes, with the app's own code of
 * `sunshine.core`, the sun position of SKY-1 at the input's instant and position (`sunPosition`),
 * its apparent elevation (SKY-2, `apparentElevation`), and whether the geometric centre is at or
 * above SKY-3's −0.833°, by the app's own threshold (`aboveHorizon`). `KindChecks` derives the
 * fields of `[expected]` from the result.
 */
fun sunPositionKind(input: SunPositionInput, env: CaseEnv): SunPositionResult {
    val sun = sunPosition(input.instantMs, input.position)
    return SunPositionResult(
        azimuthDeg = sun.azimuthDeg,
        geometricElevationDeg = sun.elevationDeg,
        apparentElevationDeg = apparentElevation(sun.elevationDeg),
        aboveHorizon = aboveHorizon(sun.elevationDeg)
    )
}
