package sunshine.harness.side

import android.content.Context
import java.io.File
import sunshine.app.data.SettingsFormat
import sunshine.harness.geo.NamedPositions
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.Kept
import sunshine.harness.steps.AppFormat
import sunshine.harness.world.StoredFormats

/**
 * The app's private files as the steps write and read them (change emulator-driver,
 * design-stages-2-3.md S2-D1): one [StoreOp] a call, its arguments and its result as data, so
 * that the remote side (stage 3) can send it to the app's process.
 */
interface AppStore {
    fun <R> run(op: StoreOp<R>): R
}

/** One operation on the app's files: today's call of [StoredFormats] or [AppFormat], applied to the app's [Context]. */
sealed class StoreOp<R> {
    abstract fun apply(context: Context): R

    /** Step 36 and the generated answers: [StoredFormats.saveAnswers]. */
    class SaveAnswers(val answers: List<StoredFormats.Answer>, val extraPlaces: List<Pair<StoredFormats.Place, Long>> = emptyList()) :
        StoreOp<Unit>() {
        override fun apply(context: Context) = StoredFormats.saveAnswers(context, answers, extraPlaces)
    }

    /** [StoredFormats.writeTile]. */
    class WriteTile(
        val kind: String,
        val key: TileKeyH,
        val answer: StoredFormats.TileAnswer,
        val receivedMs: Long,
        val claimBy: Long? = null
    ) : StoreOp<Unit>() {
        override fun apply(context: Context) = StoredFormats.writeTile(context, kind, key, answer, receivedMs, claimBy)
    }

    /** [StoredFormats.tileBytes]. */
    class TileBytes(val kind: String) : StoreOp<Long>() {
        override fun apply(context: Context) = StoredFormats.tileBytes(context, kind)
    }

    /** [StoredFormats.placeCount]. */
    class PlaceCount(val title: String?) : StoreOp<Int>() {
        override fun apply(context: Context) = StoredFormats.placeCount(context, title)
    }

    /** [StoredFormats.answerTexts]. */
    object AnswerTexts : StoreOp<List<String>>() {
        override fun apply(context: Context) = StoredFormats.answerTexts(context)
    }

    /** A kept tile's file (its length, null when there is no file) and its row of the index. */
    class TileState(val kind: String, val key: TileKeyH) : StoreOp<TileState.Reading>() {
        data class Reading(val fileBytes: Long?, val row: StoredFormats.TileRow?)

        override fun apply(context: Context): Reading {
            val file = StoredFormats.tileFile(context, kind, key)
            val row = StoredFormats.tileRow(context, kind, key)
            return Reading(if (file.isFile) file.length() else null, row)
        }
    }

    /** [StoredFormats.nextRegionId]. */
    object NextRegionId : StoreOp<Long>() {
        override fun apply(context: Context) = StoredFormats.nextRegionId(context)
    }

    /** [StoredFormats.writeRegion]. */
    class WriteRegion(val id: Long, val region: StoredFormats.Region) : StoreOp<Unit>() {
        override fun apply(context: Context) = StoredFormats.writeRegion(context, id, region)
    }

    /**
     * Writes the settings' [rows] through the app's `SettingsFormat` (steps 33, 35, 52), each
     * named position by [NamedPositions]. With [lastViewOnly], first reads the stored `start_at`
     * and writes nothing when it is neither absent nor `last-view` (step 52, VIEW-9).
     */
    class CommitSettings(val rows: Map<String, String>, val lastViewOnly: Boolean = false) : StoreOp<CommitSettings.Result>() {
        /** [startAt] the stored `start_at` that stopped the write; [notWritten] the preferences file that was not written. */
        data class Result(val startAt: Any?, val notWritten: String?)

        override fun apply(context: Context): Result {
            val format = AppFormat.settings()
            val names: (String) -> Pair<Double, Double>? = { name -> NamedPositions.byName[name]?.let { it.lat to it.lon } }
            val entries = format.toEntries(rows, names)
            if (lastViewOnly) {
                val startAt = context.getSharedPreferences(format.preferencesName, Context.MODE_PRIVATE).all["start_at"]
                if (startAt != null && startAt != "last-view") return Result(startAt, null)
            }
            return Result(null, format.commit(context, entries))
        }
    }

    /** Step 43 (KEEP-1): what the app's `cacheDir` and `code_cache` hold is deleted, and nothing else, as the platform's "Clear cache" does. */
    object ClearCache : StoreOp<Unit>() {
        override fun apply(context: Context) {
            for (folder in listOf(context.cacheDir, context.codeCacheDir)) folder.listFiles()?.forEach { it.deleteRecursively() }
        }
    }

    /** Every file of the app's data folder (`Device.Files.appFiles`), by its absolute path. */
    object AppFiles : StoreOp<List<String>>() {
        override fun apply(context: Context): List<String> =
            context.dataDir.walkTopDown().filter { it.isFile }.map { it.absolutePath }.toList()
    }

    /**
     * Step 259 (PRIVACY-3): the files that hold [kept] now and the app's folders by their backup
     * domain, which the installed app's backup rules are applied to (`EmuInstalled`). Where the
     * files lie: the saved places, the offline regions and the tiles in `noBackupFilesDir`
     * (`places.db`, `regions.db`, `tiles.db`, `tiles/`), the settings in the shared preferences
     * `settings.xml` ([StoredFormats], `SettingsFormat`).
     */
    class BackupPlaces(val kept: Kept) : StoreOp<BackupPlaces.Placed>() {
        /** The files (absolute paths), the data folder, the folders that no backup takes, and each domain's folder, the most specific first. */
        class Placed(val files: List<String>, val dataDir: String, val never: List<String>, val domains: List<Pair<String, String?>>)

        override fun apply(context: Context): Placed {
            val noBackup = context.noBackupFilesDir
            fun database(name: String) = noBackup.listFiles()?.filter { it.isFile && it.name.startsWith(name) } ?: emptyList()
            val files =
                when (kept) {
                    Kept.SAVED_PLACES -> database(StoredFormats.PLACES_DB)

                    Kept.OFFLINE_REGIONS -> database(StoredFormats.REGIONS_DB)

                    Kept.STORED_TILES ->
                        database(StoredFormats.TILES_DB) + File(noBackup, StoredFormats.TILES).walkTopDown().filter { it.isFile }.toList()

                    Kept.SETTINGS -> {
                        // The app stores its settings with `apply()`, which the platform's QueuedWork writes
                        // to the file 100 ms later or more. Where the process's preferences hold entries, an
                        // empty `commit()` of the same instance writes them now, after any pending `apply()`;
                        // it stores nothing that the app did not, and without entries nothing is written.
                        val preferences = context.getSharedPreferences(SettingsFormat.PREFERENCES, Context.MODE_PRIVATE)
                        if (preferences.all.isNotEmpty()) preferences.edit().commit()
                        listOf(File(File(context.dataDir, "shared_prefs"), "${SettingsFormat.PREFERENCES}.xml")).filter { it.isFile }
                    }
                }
            val dp = context.createDeviceProtectedStorageContext()
            val domains =
                listOf(
                    "sharedpref" to File(context.dataDir, "shared_prefs"),
                    "database" to context.getDatabasePath("x").parentFile,
                    "file" to context.filesDir,
                    "external" to context.getExternalFilesDir(null)?.parentFile,
                    "device_sharedpref" to File(dp.dataDir, "shared_prefs"),
                    "device_database" to dp.getDatabasePath("x").parentFile,
                    "device_file" to dp.filesDir,
                    "root" to context.dataDir,
                    "device_root" to dp.dataDir
                ).map { (domain, folder) -> domain to folder?.absolutePath }
            return Placed(
                files.map { it.absolutePath },
                context.dataDir.absolutePath,
                listOf(context.noBackupFilesDir, context.cacheDir, context.codeCacheDir).map { it.absolutePath },
                domains
            )
        }
    }

    /** Step 34: every preferences file of the settings made unreadable (STATE-4). */
    object BreakSettings : StoreOp<Unit>() {
        override fun apply(context: Context) {
            // Every file of the app's preferences: the settings' and that of the last view, the
            // details' state and the hint's (SettingsFormat.FILES).
            for (name in AppFormat.settings().files) {
                context.deleteSharedPreferences(name)
                val file = File(context.dataDir, "shared_prefs/$name.xml")
                file.parentFile?.mkdirs()
                // Not XML: the platform's reader of the preferences cannot read the file.
                file.writeBytes(byteArrayOf(0x3C, 0x3F, 0x78, 0x00, 0x7F, 0x13) + "map><string name=\"".toByteArray())
            }
        }
    }
}
