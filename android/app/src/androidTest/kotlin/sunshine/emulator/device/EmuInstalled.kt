package sunshine.emulator.device

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.res.XmlResourceParser
import android.os.Build
import java.io.File
import org.xmlpull.v1.XmlPullParser
import sunshine.app.data.SettingsFormat
import sunshine.harness.device.Device
import sunshine.harness.run.Kept
import sunshine.harness.run.StepFailed
import sunshine.harness.steps.BackupFiles
import sunshine.harness.steps.SystemPackages
import sunshine.harness.world.StoredFormats

/**
 * The installed app as the platform holds it (design D6.2; STEPS.md 4.8: steps 183, 184, 263,
 * 259), read from `PackageManager` in the app's process:
 *
 * - **The identity** (step 183): the application id, the name (the application's label) and the
 *   version (name and code).
 * - **The permissions** (step 184): what the installed app requests, without the permissions that
 *   the app defines itself (AndroidX's `…DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`).
 * - **The lowest version** (step 263): `ApplicationInfo.minSdkVersion`.
 * - **The backup** (step 259, PRIVACY-3): the installed app's backup rules as the platform parsed
 *   them (the resource ids that `ApplicationInfo` holds: the data extraction rules from Android 12
 *   on, the full-backup content before; read from the installed package's resources), applied to
 *   the files that hold [Kept] now, by their domain (`root`, `file`, `database`, `sharedpref`,
 *   `external` and their `device_` forms) and path, as the platform's backup agent applies them:
 *   an `include` limits the backup to what it names, an `exclude` takes away; the folders
 *   `no_backup`, `cache` and `code_cache` are never taken. Where the files lie: the saved places,
 *   the offline regions and the tiles in `noBackupFilesDir` (`places.db`, `regions.db`,
 *   `tiles.db`, `tiles/`), the settings in the shared preferences `settings.xml`
 *   ([StoredFormats], `SettingsFormat`). [backupFiles] names the files of each for the step's
 *   message ([BackupFiles]).
 * - **The system image's packages** (step 212, [SystemPackages]): `pm path <package>` as the shell
 *   user, who sees every package; the app's own `PackageManager` sees from Android 11 on only the
 *   packages that its manifest queries.
 */
class EmuInstalled(private val device: EmuDevice) :
    Device.Installed,
    BackupFiles,
    SystemPackages {
    private val app: Context get() = device.process.app

    override fun identity(): Map<String, String> {
        val pm = app.packageManager

        @Suppress("DEPRECATION")
        val info = pm.getPackageInfo(app.packageName, 0)
        return linkedMapOf(
            "application id" to info.packageName,
            "name" to (info.applicationInfo?.loadLabel(pm)?.toString() ?: ""),
            "version name" to (info.versionName ?: ""),
            "version code" to info.longVersionCode.toString()
        )
    }

    override fun permissions(): List<String> {
        val pm = app.packageManager

        @Suppress("DEPRECATION")
        val info = pm.getPackageInfo(app.packageName, PackageManager.GET_PERMISSIONS)
        val own = info.permissions?.map { it.name }?.toSet() ?: emptySet()
        return (info.requestedPermissions?.toList() ?: emptyList()).filter { it !in own }
    }

    override fun minSdk(): Int = app.applicationInfo.minSdkVersion

    /** Whether a cloud backup of the device, or a transfer to a new device, would take a file that holds [kept]. */
    override fun backup(kept: Kept): Boolean = backupReport(kept).let { it.cloud.isNotEmpty() || it.transfer.isNotEmpty() }

    override fun backupFiles(kept: Kept): BackupFiles.Taken {
        val report = backupReport(kept)
        val root = app.dataDir.absolutePath + File.separator
        fun named(files: List<File>) = files.map { it.absolutePath.removePrefix(root) }
        return BackupFiles.Taken(named(report.files), named(report.cloud), named(report.transfer))
    }

    override fun installed(name: String): Boolean {
        val out = device.shell.run("pm", "path", name)
        return out.out.lineSequence().any { it.startsWith("package:") }
    }

    /** What a backup and a transfer would take of [kept]: the files of each, and every file that holds it. */
    class BackupReport(val files: List<File>, val cloud: List<File>, val transfer: List<File>)

    fun backupReport(kept: Kept): BackupReport {
        val files = filesOf(kept)
        val info = app.applicationInfo
        val allowBackup = info.flags and ApplicationInfo.FLAG_ALLOW_BACKUP != 0
        val (cloudRules, transferRules) = rules(info)
        val cloud = if (allowBackup) files.filter { cloudRules.takes(it) } else emptyList()
        val transfer =
            if (allowBackup || Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) files.filter { transferRules.takes(it) } else emptyList()
        return BackupReport(files, cloud, transfer)
    }

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device

    // --- the files of each kind of data ----------------------------------------------------------

    private fun filesOf(kept: Kept): List<File> {
        val noBackup = app.noBackupFilesDir
        fun database(name: String) = noBackup.listFiles()?.filter { it.isFile && it.name.startsWith(name) } ?: emptyList()
        return when (kept) {
            Kept.SAVED_PLACES -> database(StoredFormats.PLACES_DB)

            Kept.OFFLINE_REGIONS -> database(StoredFormats.REGIONS_DB)

            Kept.STORED_TILES ->
                database(StoredFormats.TILES_DB) + File(noBackup, StoredFormats.TILES).walkTopDown().filter { it.isFile }.toList()

            Kept.SETTINGS -> {
                // The app stores its settings with `apply()`, which the platform's QueuedWork writes
                // to the file 100 ms later or more. Where the process's preferences hold entries, an
                // empty `commit()` of the same instance writes them now, after any pending `apply()`;
                // it stores nothing that the app did not, and without entries nothing is written.
                val preferences = app.getSharedPreferences(SettingsFormat.PREFERENCES, Context.MODE_PRIVATE)
                if (preferences.all.isNotEmpty()) preferences.edit().commit()
                listOf(File(File(app.dataDir, "shared_prefs"), "${SettingsFormat.PREFERENCES}.xml")).filter { it.isFile }
            }
        }
    }

    // --- the backup rules --------------------------------------------------------------------------

    private class Rule(val domain: String, val path: String)

    /** One section of the rules: what it includes (nothing: everything) and what it excludes. */
    private inner class Rules(val includes: List<Rule>, val excludes: List<Rule>) {
        fun takes(file: File): Boolean {
            if (never(file)) return false
            val place = placeOf(file) ?: return false
            val included = includes.isEmpty() || includes.any { matches(it, place) }
            return included && excludes.none { matches(it, place) }
        }
    }

    /** The cloud backup's rules and the transfer's, as the installed package declares them. */
    private fun rules(info: ApplicationInfo): Pair<Rules, Rules> {
        val pm = app.packageManager
        val resources = pm.getResourcesForApplication(info)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val id = hiddenInt(info, "dataExtractionRulesRes")
            if (id > 0) {
                val sections = parse(resources.getXml(id))
                return (sections["cloud-backup"] ?: Rules(emptyList(), emptyList())) to
                    (sections["device-transfer"] ?: Rules(emptyList(), emptyList()))
            }
        }
        val id = hiddenInt(info, "fullBackupContent")
        if (id < 0) return Rules(listOf(Rule("none", "")), emptyList()).let { it to it }
        if (id == 0) return Rules(emptyList(), emptyList()).let { it to it }
        val all = parse(resources.getXml(id))["full-backup-content"] ?: Rules(emptyList(), emptyList())
        return all to all
    }

    private fun hiddenInt(info: ApplicationInfo, name: String): Int = try {
        ApplicationInfo::class.java.getField(name).getInt(info)
    } catch (e: Throwable) {
        throw StepFailed("the platform's ApplicationInfo.$name could not be read: $e")
    }

    /** The sections of a rules file (`cloud-backup`, `device-transfer`, or the root `full-backup-content`). */
    private fun parse(parser: XmlResourceParser): Map<String, Rules> {
        val sections = LinkedHashMap<String, Pair<MutableList<Rule>, MutableList<Rule>>>()
        var section: String? = null
        parser.use { p ->
            while (p.next() != XmlPullParser.END_DOCUMENT) {
                if (p.eventType != XmlPullParser.START_TAG) continue
                when (p.name) {
                    "full-backup-content", "cloud-backup", "device-transfer" -> {
                        section = p.name
                        if (p.name !in sections) sections[p.name] = ArrayList<Rule>() to ArrayList()
                    }

                    "include", "exclude" -> {
                        val s = sections[section ?: continue] ?: continue
                        val rule = Rule(p.getAttributeValue(null, "domain") ?: "", p.getAttributeValue(null, "path") ?: "")
                        if (p.name == "include") s.first.add(rule) else s.second.add(rule)
                    }
                }
            }
        }
        return sections.mapValues { (_, v) -> Rules(v.first, v.second) }
    }

    /** The folders that no backup takes. */
    private fun never(file: File): Boolean {
        val path = file.absolutePath
        return listOf(app.noBackupFilesDir, app.cacheDir, app.codeCacheDir).any { path.startsWith(it.absolutePath + File.separator) }
    }

    /** The file's domain and its path within it, the most specific domain first. */
    private fun placeOf(file: File): Pair<String, String>? {
        val path = file.absolutePath
        val dp = app.createDeviceProtectedStorageContext()
        val domains = listOf(
            "sharedpref" to File(app.dataDir, "shared_prefs"),
            "database" to app.getDatabasePath("x").parentFile,
            "file" to app.filesDir,
            "external" to app.getExternalFilesDir(null)?.parentFile,
            "device_sharedpref" to File(dp.dataDir, "shared_prefs"),
            "device_database" to dp.getDatabasePath("x").parentFile,
            "device_file" to dp.filesDir,
            "root" to app.dataDir,
            "device_root" to dp.dataDir
        )
        for ((domain, folder) in domains) {
            val root = folder?.absolutePath ?: continue
            if (path.startsWith(root + File.separator)) return domain to path.removePrefix(root + File.separator)
        }
        return null
    }

    private fun matches(rule: Rule, place: Pair<String, String>): Boolean {
        if (rule.domain != place.first) return false
        val p = rule.path.trim('/')
        return p.isEmpty() || p == "." || place.second == p || place.second.startsWith("$p/")
    }
}
