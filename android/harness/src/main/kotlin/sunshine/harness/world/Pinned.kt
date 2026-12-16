package sunshine.harness.world

import java.io.File
import sunshine.harness.device.NotYet
import sunshine.harness.geo.TileKeyH

/**
 * The pinned elevation tiles of `spec/testdata/` (STEPS.md 4.3, `spec/testdata/SETS.md`), which
 * the elevation server sends where a scenario's terrain names tile sets (`on real terrain`).
 * Package 06 writes it; package 02 only names the part.
 */
class Pinned(
    /** The repository's root (the system property `sunshine.root`), or null where the files are elsewhere. */
    private val root: File?
) {
    /** The bytes of [key] in [set], or null when the set does not hold it. */
    fun tile(set: String, key: TileKeyH): ByteArray? = throw NotYet("the pinned tile $key of `$set` (root $root)", "06")
}
