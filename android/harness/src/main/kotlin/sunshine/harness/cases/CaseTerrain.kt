package sunshine.harness.cases

import java.io.File
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan
import sunshine.core.Cancel
import sunshine.core.LatLon
import sunshine.core.TileDecoder
import sunshine.core.TileKey

// The terrain of a case (`spec/cases/README.md` 2.4, 2.5; design D6.1): the pinned tile sets of
// `spec/testdata/`, the synthetic terrain of a case, the sampled pixels of `elevation`, and the
// recording of the tiles that an elevation needs. Trust-critical (QA-8): it decides which tile a
// case may read and what the app's code receives.

/** What a case's computation receives beside its input: its tiles, its synthetic ground and its cancellation. */
class CaseEnv(
    val case: Case,
    /** The tiles that the case serves (README 2.4); every read is recorded. */
    val tiles: CaseTiles,
    /** The case's synthetic terrain (README 2.5), anchored at the case's position; null when it has none. */
    val ground: SyntheticGround?,
    /** True once the runner no longer wants the result (its real-time limit). */
    val cancel: Cancel
)

/** The answer to a request for a DEM tile (README 2.4). */
sealed interface CaseTileAnswer {
    /**
     * HTTP 200: the tile's [bytes], to be decoded by [decoder] as the app decodes a tile
     * (`sunshine.core.TileDecoder`). For a pinned tile the bytes are the file, unchanged, and the
     * decoder is the app's `PlatformDecoder`; for sampled pixels and recorded tiles, whose pixels
     * the case gives, the decoder gives those pixels.
     */
    class Data(val bytes: ByteArray, val decoder: TileDecoder) : CaseTileAnswer {
        /** The tile's pixels through [decoder]: 512 × 512 ARGB, or null when they do not decode. */
        fun pixels(): IntArray? = decoder.decode(bytes)
    }

    /** A recorded 404: "not published" (TERR-2). */
    data object NotPublished : CaseTileAnswer
}

/** The read of a tile that the case may not read: it fails the case (README 2.4, QA-4). */
class TileOutsideSets(val key: TileKey, why: String) : RuntimeException("the case read the tile ${key.z}/${key.x}/${key.y}, $why")

/**
 * The tiles that one case serves. Every request is recorded in [reads]; a tile that the case may
 * not read is recorded in [outside] and its request throws [TileOutsideSets], so that the
 * computation stops; the runner fails the case on [outside] whatever the computation did with the
 * exception. Each case gets its own (QA-4: each case starts with empty caches).
 */
abstract class CaseTiles {
    private val read = LinkedHashSet<TileKey>()
    private val refused = LinkedHashSet<TileKey>()

    /** Every tile that the computation asked for, in the order of the first request. */
    val reads: Set<TileKey> @Synchronized get() = LinkedHashSet(read)

    /** The tiles outside the case's sets that the computation asked for. */
    val outside: Set<TileKey> @Synchronized get() = LinkedHashSet(refused)

    /** The answer to a request for [key]; [TileOutsideSets] for a tile that the case may not read. */
    @Synchronized
    fun answer(key: TileKey): CaseTileAnswer {
        read += key
        val why = refusal(key)
        if (why != null) {
            refused += key
            throw TileOutsideSets(key, why)
        }
        return serve(key)
    }

    /**
     * Answers [keys] in the shape of the app's `TileLoader` (design D4.2): the adapter maps a
     * [CaseTileAnswer.Data] to the app's tile answer (with the app's own decoding) and gives the
     * value that stands for "not published". For example, in a kind's adapter:
     * `TileLoader { keys, _ -> env.tiles.load(keys, { key, data -> decodeDem(key, data.bytes, data.decoder) }, TileAnswer.NotPublished) }`.
     */
    fun <A> load(keys: Collection<TileKey>, data: (TileKey, CaseTileAnswer.Data) -> A, notPublished: A): Map<TileKey, A> =
        keys.associateWith { key ->
            when (val a = answer(key)) {
                is CaseTileAnswer.Data -> data(key, a)
                CaseTileAnswer.NotPublished -> notPublished
            }
        }

    /** Why the case may not read [key], or null when it may. */
    protected abstract fun refusal(key: TileKey): String?

    protected abstract fun serve(key: TileKey): CaseTileAnswer

    /** `dem = []` and no data of the case's own: every request fails the case (README 2.4). */
    class None : CaseTiles() {
        override fun refusal(key: TileKey) = "and the case reads no tile (dem = [])"

        override fun serve(key: TileKey): CaseTileAnswer = error("unreachable")
    }

    /**
     * The kind `elevation` without data (README 3.6): every request is answered with a synthetic
     * tile of 0 m everywhere and recorded; no pinned tile is read.
     */
    class Recorded : CaseTiles() {
        override fun refusal(key: TileKey): String? = null

        override fun serve(key: TileKey) = CaseTileAnswer.Data(token(key), TileDecoder { IntArray(PX * PX) { ZERO_M } })
    }

    /**
     * The sampled pixels of `elevation` (README 3.6): the named tiles with these pixels in their
     * colours and every other pixel at the sentinel #BC1780 (15 383.5 m); other tiles are not served.
     */
    class Sampled(samples: List<Sample>) : CaseTiles() {
        private val pixels: Map<TileKey, IntArray> = samples.groupBy { it.tile }.mapValues { (_, list) ->
            IntArray(PX * PX) { SENTINEL }.also { px -> list.forEach { px[it.row * PX + it.column] = OPAQUE or it.rgb } }
        }

        override fun refusal(key: TileKey) = if (key in pixels) null else "which the case's samples do not name"

        override fun serve(key: TileKey) = CaseTileAnswer.Data(token(key), TileDecoder { pixels.getValue(key).clone() })
    }

    /** The pinned tiles of the case's sets (README 2.4, `spec/testdata/SETS.md`). */
    class Pinned(private val pinned: PinnedTiles, private val sets: List<String>) : CaseTiles() {
        override fun refusal(key: TileKey): String? {
            val row = pinned.row(key) ?: return "which no tile set holds"
            return if (row.sets.any {
                    it in sets
                }
            ) {
                null
            } else {
                "which lies outside the sets ${sets.joinToString(" and ")} (it is in ${row.sets.joinToString(" and ")})"
            }
        }

        override fun serve(key: TileKey): CaseTileAnswer = pinned.answer(key)
    }

    companion object {
        const val PX = 512

        /** Terrarium's 0 m: R 128, G 0, B 0 (TERR-1), opaque. */
        const val ZERO_M = 0xFF800000.toInt()

        /** README 3.6's sentinel #BC1780, 15 383.5 m, opaque. */
        const val SENTINEL = 0xFFBC1780.toInt()

        private const val OPAQUE = 0xFF000000.toInt()

        private fun token(key: TileKey) = "case tile ${key.z}/${key.x}/${key.y}".toByteArray()
    }
}

/**
 * The pinned tiles of `spec/testdata/` (`SETS.md`), read from the repository at [root], never copied
 * (design D6.1): the manifest's rows and the files. A row with status 200 is answered with its file,
 * unchanged, decoded by [decoder] (the app's `PlatformDecoder`); a row with status 404 with "not
 * published". The decoder's result is kept per tile for the run, the [cacheTiles] last used (about
 * 1 MB each), and every case gets a copy: the app's code never sees a tile that an earlier case left.
 */
class PinnedTiles(private val root: File, private val decoder: TileDecoder, private val cacheTiles: Int = 128) {
    /** A row of `manifest.csv`. */
    class Row(val key: TileKey, val status: Int, val sets: List<String>)

    private val rows: Map<TileKey, Row> by lazy { readManifest(File(root, "spec/testdata/manifest.csv")) }
    private val decoded = object : LinkedHashMap<TileKey, IntArray?>(cacheTiles, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<TileKey, IntArray?>) = size > cacheTiles
    }

    /** Every tile set that the manifest names. */
    val setNames: Set<String> by lazy { rows.values.flatMap { it.sets }.toSortedSet() }

    fun row(key: TileKey): Row? = rows[key]

    /** The tiles of [sets] for one case; [Malformed] for a set that the manifest does not name. */
    fun forSets(sets: List<String>): CaseTiles {
        sets.forEach { if (it !in setNames) throw Malformed("dem names the tile set $it, which spec/testdata/manifest.csv does not hold") }
        return CaseTiles.Pinned(this, sets)
    }

    /** The file of [key] as SETS.md says: its bytes unchanged, or a recorded 404. */
    fun answer(key: TileKey): CaseTileAnswer {
        val row = rows[key] ?: error("no row for $key")
        if (row.status == 404) return CaseTileAnswer.NotPublished
        val bytes = file(key).readBytes()
        return CaseTileAnswer.Data(bytes, TileDecoder { given -> if (given === bytes) pixels(key, bytes) else decoder.decode(given) })
    }

    fun file(key: TileKey) = File(root, "spec/testdata/mapterhorn/${key.z}/${key.x}/${key.y}.webp")

    private fun pixels(key: TileKey, bytes: ByteArray): IntArray? {
        val kept = synchronized(decoded) { if (decoded.containsKey(key)) Kept(decoded[key]) else null }
        val px = kept?.pixels ?: decoder.decode(bytes).also { synchronized(decoded) { decoded[key] = it } }
        return px?.clone()
    }

    private class Kept(val pixels: IntArray?)

    companion object {
        /** Reads `manifest.csv`: `z,x,y,status,bytes,sha256,sets`, one row per tile of the union. */
        fun readManifest(file: File): Map<TileKey, Row> {
            val lines = file.readLines().filter { it.isNotBlank() }
            require(lines.firstOrNull() == "z,x,y,status,bytes,sha256,sets") { "${file.path}: unknown header ${lines.firstOrNull()}" }
            return lines.drop(1).associate { line ->
                val c = line.split(',')
                require(c.size == 7) { "${file.path}: a row of ${c.size} columns: $line" }
                val key = TileKey(c[0].toInt(), c[1].toInt(), c[2].toInt())
                val status = c[3].toInt()
                require(status == 200 || status == 404) { "${file.path}: status $status in $line" }
                key to Row(key, status, c[6].split(' ').filter { it.isNotEmpty() })
            }
        }
    }
}

/**
 * The ground heights of a synthetic terrain (README 2.5), anchored at [anchor]: at every DEM zoom the
 * height at a position P is the one defined here, NaN where it has none ("missing"). d and θ are
 * the great-circle distance and initial bearing from the anchor to P on the sphere of EARTH-3, n the
 * distance of P north of the anchor; computed by the harness itself, never by the app's code.
 */
class SyntheticGround(val terrain: SyntheticTerrain, val anchor: LatLon) {
    /** The height at [p] in metres, NaN where the terrain has none. Precedence: missing, the anchor's ground, the first sector, a band, the plain. */
    fun heightAt(p: LatLon): Double {
        val d = distanceM(anchor, p)
        val theta = bearingDeg(anchor, p)
        if (terrain.missing.any { d >= it.fromM && d < it.toM && within(theta, it.azimuthFromDeg, it.azimuthToDeg) }) return Double.NaN
        if (d < 1.0) return terrain.groundM
        val sector = terrain.sectors.firstOrNull { d >= it.fromM && d < it.toM && within(theta, it.azimuthFromDeg, it.azimuthToDeg) }
        if (sector != null) {
            return when (val h = sector.height) {
                is SectorHeight.Absolute -> h.heightM
                is SectorHeight.AboveEye -> terrain.groundM + h.aboveM
                is SectorHeight.Elevation -> terrain.groundM + d * tan(Math.toRadians(h.angleDeg)) + d * d * (1 - K) / (2 * R)
            }
        }
        val n = (p.lat - anchor.lat) * METRES_PER_DEGREE_NORTH
        val band = terrain.bands.firstOrNull { n >= it.northFromM && n < it.northToM }
        if (band != null) return band.heightM
        return terrain.plainM
    }

    companion object {
        /** EARTH-3: the sphere's radius and the terrain refraction coefficient. */
        const val R = 6_371_000.0
        const val K = 0.13

        /** README 2.5: metres per degree of latitude. */
        const val METRES_PER_DEGREE_NORTH = 111_194.93

        /** Whether [theta] lies from [from] clockwise to [to], both included. */
        fun within(theta: Double, from: Double, to: Double): Boolean {
            val t = theta.mod(360.0)
            val a = from.mod(360.0)
            val b = to.mod(360.0)
            if (to - from >= 360.0) return true
            return if (a <= b) t >= a && t <= b else t >= a || t <= b
        }

        /** The great-circle distance (haversine) on the sphere of EARTH-3, in metres. */
        fun distanceM(a: LatLon, b: LatLon): Double {
            val p1 = Math.toRadians(a.lat)
            val p2 = Math.toRadians(b.lat)
            val dp = p2 - p1
            val dl = Math.toRadians(b.lon - a.lon)
            val h = sin(dp / 2) * sin(dp / 2) + cos(p1) * cos(p2) * sin(dl / 2) * sin(dl / 2)
            return 2 * R * atan2(sqrt(h), sqrt(1 - h))
        }

        /** The initial bearing of the great circle from [a] to [b], 0° north, clockwise, in [0°, 360°). */
        fun bearingDeg(a: LatLon, b: LatLon): Double {
            val p1 = Math.toRadians(a.lat)
            val p2 = Math.toRadians(b.lat)
            val dl = Math.toRadians(b.lon - a.lon)
            val y = sin(dl) * cos(p2)
            val x = cos(p1) * sin(p2) - sin(p1) * cos(p2) * cos(dl)
            return Math.toDegrees(atan2(y, x)).mod(360.0)
        }
    }
}
