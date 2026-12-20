package sunshine.driver

import android.content.pm.PackageManager
import androidx.test.platform.app.InstrumentationRegistry
import sunshine.emulator.device.InstalledApp
import sunshine.harness.run.Kept
import sunshine.harness.side.AppStore
import sunshine.harness.side.StoreOp

/**
 * The installed app as `EmuInstalled` reads it from the driver: the platform's record of the
 * package through the driver's package manager (its `<queries>` names the app's store, which makes
 * the package visible), and the app's files through its storage, in the app's process while it runs,
 * else in its process `:store` (O6). The installed package is the agent build, which the release
 * build initialises (`app/build.gradle.kts`): the same application id, label, version and
 * requested permissions.
 */
class DriverInstalledApp(private val store: () -> AppStore) : InstalledApp {
    override val packageManager: PackageManager get() = InstrumentationRegistry.getInstrumentation().context.packageManager
    override val packageName: String get() = WorldProvider.APP

    override fun placed(kept: Kept): StoreOp.BackupPlaces.Placed = store().run(StoreOp.BackupPlaces(kept))
}
