package sunshine.emulator.device

import android.content.pm.PackageManager
import sunshine.harness.run.Kept
import sunshine.harness.side.StoreOp

/** The installed app as [EmuInstalled] reads it in the in-process run: the app's own process, as before the driver. */
class EmuInstalledApp(private val device: EmuDevice) : InstalledApp {
    override val packageManager: PackageManager get() = device.process.app.packageManager
    override val packageName: String get() = device.process.app.packageName

    override fun placed(kept: Kept): StoreOp.BackupPlaces.Placed = StoreOp.BackupPlaces(kept).apply(device.process.app)
}
