package sunshine.harness.remote

import android.os.Bundle
import sunshine.harness.geo.Position
import sunshine.harness.world.Horizons

/**
 * What the world states about horizons and the sun (STEPS.md 4.6 items 5 and 7) as data across
 * processes (change emulator-driver, R8): the stated profiles in their order, each with its
 * position and both bounds at every grid azimuth, and the stated sun.
 */
object HorizonsWire {
    private const val LATS = "horizons.lats"
    private const val LONS = "horizons.lons"
    private const val NAMES = "horizons.names"
    private const val NAMED = "horizons.named"
    private const val LOWER = "horizons.lower"
    private const val UPPER = "horizons.upper"
    private const val SUN = "horizons.sun"

    fun write(bundle: Bundle, horizons: Horizons) {
        val stated = horizons.stated()
        val n = Horizons.AZIMUTHS
        val lower = DoubleArray(stated.size * n)
        val upper = DoubleArray(stated.size * n)
        stated.forEachIndexed { i, (_, profile) ->
            profile.lowerDeg.copyInto(lower, i * n)
            profile.upperDeg.copyInto(upper, i * n)
        }
        bundle.putDoubleArray(LATS, stated.map { it.first.lat }.toDoubleArray())
        bundle.putDoubleArray(LONS, stated.map { it.first.lon }.toDoubleArray())
        bundle.putBooleanArray(NAMED, stated.map { it.first.name != null }.toBooleanArray())
        bundle.putStringArrayList(NAMES, ArrayList(stated.map { it.first.name ?: "" }))
        Rpc.putBytes(bundle, LOWER, Wire.bytes { p -> p.writeDoubleArray(lower) })
        Rpc.putBytes(bundle, UPPER, Wire.bytes { p -> p.writeDoubleArray(upper) })
        horizons.sun?.let { bundle.putDoubleArray(SUN, doubleArrayOf(it.azimuthDeg, it.elevationDeg)) }
    }

    /** A new [Horizons] that states what the bundle holds, in the same order. */
    fun read(bundle: Bundle): Horizons {
        val horizons = Horizons()
        val lats = bundle.getDoubleArray(LATS)!!
        val lons = bundle.getDoubleArray(LONS)!!
        val named = bundle.getBooleanArray(NAMED)!!
        val names = bundle.getStringArrayList(NAMES)!!
        val lower = Wire.read(Rpc.getBytes(bundle, LOWER)!!) { p -> p.createDoubleArray()!! }
        val upper = Wire.read(Rpc.getBytes(bundle, UPPER)!!) { p -> p.createDoubleArray()!! }
        val n = Horizons.AZIMUTHS
        for (i in lats.indices) {
            val position = Position(lats[i], lons[i], if (named[i]) names[i] else null)
            horizons.state(position, Horizons.Profile(lower.copyOfRange(i * n, (i + 1) * n), upper.copyOfRange(i * n, (i + 1) * n)))
        }
        bundle.getDoubleArray(SUN)?.let { horizons.stateSun(it[0], it[1]) }
        return horizons
    }
}
