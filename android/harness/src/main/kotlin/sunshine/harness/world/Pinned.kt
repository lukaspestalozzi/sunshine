package sunshine.harness.world

import java.io.File
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import sunshine.harness.geo.TileKeyH

/**
 * The pinned elevation tiles of `spec/testdata/` (STEPS.md 4.3, `spec/testdata/SETS.md`), which
 * the elevation server sends where a scenario's terrain names tile sets (step 22, [PinnedTerrain]).
 * Read from the repository at [root], never copied (design D6.1), never from the network (QA-6):
 * `manifest.csv` has one row per tile of the union of the sets (`z,x,y,status,bytes,sha256,sets`),
 * and each row with status 200 has its file `mapterhorn/<z>/<x>/<y>.webp`, unchanged as served. A
 * file is checked against its row (size and SHA-256) when it is first read, so that a damaged
 * checkout fails the scenario instead of serving other heights.
 */
class Pinned(
    /** The repository's root (the system property `sunshine.root`), or null where the files are elsewhere. */
    private val root: File?
) {
    /** The repository's root, or null. */
    val repository: File? get() = root

    /** A row of `manifest.csv`. */
    class Row(val key: TileKeyH, val status: Int, val bytes: Long, val sha256: String, val sets: List<String>)

    private val manifest: Map<TileKeyH, Row> by lazy { readManifest(File(base(), "manifest.csv")) }
    private val files = ConcurrentHashMap<TileKeyH, ByteArray>()

    /** Every tile set that the manifest names. */
    val setNames: Set<String> by lazy { manifest.values.flatMap { it.sets }.toSortedSet() }

    /** The row of [key], or null when no set holds it. */
    fun row(key: TileKeyH): Row? = manifest[key]

    /**
     * The bytes of [key] in [set]: the file of a row with status 200 that [set] holds; null when the
     * set does not hold the tile or its row is a recorded 404 ([row] tells the two apart).
     */
    fun tile(set: String, key: TileKeyH): ByteArray? {
        val row = manifest[key] ?: return null
        if (set !in row.sets || row.status != 200) return null
        return file(key)
    }

    /** The file of [key], whose row has status 200, checked against its row. */
    fun file(key: TileKeyH): ByteArray = files.computeIfAbsent(key) {
        val row = manifest[key] ?: throw IllegalArgumentException("no row of spec/testdata/manifest.csv holds the tile $key")
        check(row.status == 200) { "the tile $key is a recorded ${row.status}: it has no file" }
        val file = path(key)
        check(file.isFile) { "the pinned tile $file is missing" }
        val bytes = file.readBytes()
        check(bytes.size.toLong() == row.bytes) { "the pinned tile $file has ${bytes.size} bytes, manifest.csv says ${row.bytes}" }
        val sha = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { b ->
            HEX[b.toInt() shr 4 and 0xF].toString() + HEX[b.toInt() and 0xF]
        }
        check(sha == row.sha256) { "the pinned tile $file has the SHA-256 $sha, manifest.csv says ${row.sha256}" }
        bytes
    }

    /** Where the file of [key] lies. */
    fun path(key: TileKeyH): File = File(base(), "mapterhorn/${key.z}/${key.x}/${key.y}.webp")

    private fun base(): File {
        val r = root ?: throw IllegalStateException("the pinned tile sets need the repository's root (the system property sunshine.root)")
        return File(r, "spec/testdata")
    }

    companion object {
        const val HEADER = "z,x,y,status,bytes,sha256,sets"
        private const val HEX = "0123456789abcdef"

        /** Reads `manifest.csv`, strictly. */
        fun readManifest(file: File): Map<TileKeyH, Row> {
            check(file.isFile) { "$file is missing" }
            val lines = file.readLines().filter { it.isNotBlank() }
            check(lines.firstOrNull() == HEADER) { "${file.path}: the header is ${lines.firstOrNull()}, expected $HEADER" }
            val rows = LinkedHashMap<TileKeyH, Row>()
            for (line in lines.drop(1)) {
                val c = line.split(',')
                check(c.size == 7) { "${file.path}: a row of ${c.size} columns: $line" }
                val key = TileKeyH(c[0].toInt(), c[1].toInt(), c[2].toInt())
                val status = c[3].toInt()
                check(status == 200 || status == 404) { "${file.path}: status $status in $line" }
                val row = Row(key, status, c[4].ifEmpty { "0" }.toLong(), c[5], c[6].split(' ').filter { it.isNotEmpty() })
                check(rows.put(key, row) == null) { "${file.path}: the tile $key has two rows" }
            }
            return rows
        }
    }
}
