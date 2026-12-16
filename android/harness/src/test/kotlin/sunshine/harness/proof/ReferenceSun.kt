package sunshine.harness.proof

import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.tan
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.SunPositionInput
import sunshine.harness.cases.SunPositionResult

/**
 * NOAA's solar position algorithm (the general solar position calculations of NOAA's Global
 * Monitoring Laboratory, as in its solar calculator), with SKY-2's refraction and SKY-3's horizon,
 * written for the harness proof only: a calculation that the case runner must pass, so that a
 * wrong one failing shows the comparison and nothing else. It is never the app's code.
 */
object ReferenceSun {
    private fun rad(d: Double) = Math.toRadians(d)

    private fun deg(r: Double) = Math.toDegrees(r)

    fun compute(input: SunPositionInput, env: CaseEnv): SunPositionResult {
        val ms = input.instantMs
        val lat = input.position.lat
        val lon = input.position.lon
        val jd = ms / 86_400_000.0 + 2_440_587.5
        val t = (jd - 2_451_545.0) / 36_525.0
        val l0 = (280.46646 + t * (36_000.76983 + t * 0.0003032)).mod(360.0)
        val m = 357.52911 + t * (35_999.05029 - 0.0001537 * t)
        val e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
        val c =
            sin(rad(m)) * (1.914602 - t * (0.004817 + 0.000014 * t)) + sin(rad(2 * m)) * (0.019993 - 0.000101 * t) +
                sin(rad(3 * m)) * 0.000289
        val omega = 125.04 - 1_934.136 * t
        val lambda = l0 + c - 0.00569 - 0.00478 * sin(rad(omega))
        val eps0 = 23.0 + (26.0 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60.0) / 60.0
        val eps = eps0 + 0.00256 * cos(rad(omega))
        val decl = deg(asin(sin(rad(eps)) * sin(rad(lambda))))
        val y = tan(rad(eps / 2)).pow(2)
        val eqTime = 4 * deg(
            y * sin(2 * rad(l0)) - 2 * e * sin(rad(m)) + 4 * e * y * sin(rad(m)) * cos(2 * rad(l0)) -
                0.5 * y * y * sin(4 * rad(l0)) - 1.25 * e * e * sin(2 * rad(m))
        )
        val utcMinutes = ms.mod(86_400_000L) / 60_000.0
        val trueSolar = (utcMinutes + eqTime + 4 * lon).mod(1_440.0)
        val hourAngle = if (trueSolar / 4 < 0) trueSolar / 4 + 180 else trueSolar / 4 - 180
        val cosZenith = (sin(rad(lat)) * sin(rad(decl)) + cos(rad(lat)) * cos(rad(decl)) * cos(rad(hourAngle))).coerceIn(-1.0, 1.0)
        val zenith = deg(acos(cosZenith))
        val elevation = 90 - zenith
        val cosAz = ((sin(rad(lat)) * cos(rad(zenith)) - sin(rad(decl))) / (cos(rad(lat)) * sin(rad(zenith)))).coerceIn(-1.0, 1.0)
        val azimuth = if (hourAngle > 0) (deg(acos(cosAz)) + 180).mod(360.0) else (540 - deg(acos(cosAz))).mod(360.0)
        // SKY-2: Sæmundsson's refraction for h > 0, in arcminutes.
        val apparent = if (elevation > 0) elevation + 1.02 / tan(rad(elevation + 10.3 / (elevation + 5.11))) / 60.0 else elevation
        // SKY-3: above the horizon while the centre is at or above −0.833°.
        return SunPositionResult(azimuth, elevation, apparent, elevation >= -0.833)
    }
}
