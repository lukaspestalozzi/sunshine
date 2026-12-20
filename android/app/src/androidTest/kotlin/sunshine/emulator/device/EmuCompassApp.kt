package sunshine.emulator.device

import android.app.Instrumentation
import android.hardware.SensorManager

/**
 * The app's process as the in-process run's compass reads it: its own. The injection goes through
 * the application's sensor manager, and the listeners are read from each sensor manager of the
 * process (hidden API). Each context has a sensor manager of its own: the application's, the
 * instrumentation's target context (which the self-test's stub uses; PR 53's CI: its listener was
 * not seen through the application's), and the current activity's.
 */
class EmuCompassApp(private val device: EmuDevice) : CompassApp {
    override val modePackage: String get() = device.process.app.packageName

    override val sensors: SensorManager get() = device.process.app.getSystemService(SensorManager::class.java)

    override val instrumentation: Instrumentation get() = device.instrumentation

    override fun listeners(): Set<Any> {
        val managers = listOfNotNull(
            sensors,
            device.instrumentation.targetContext.getSystemService(SensorManager::class.java),
            device.process.activity?.getSystemService(SensorManager::class.java)
        ).distinct()
        val all = HashSet<Any>()
        for (m in managers) {
            val map = LISTENERS.get(m) as Map<*, *>
            synchronized(map) { map.keys.filterNotNullTo(all) }
        }
        return all
    }

    private companion object {
        /** `SystemSensorManager.mSensorListeners`: each listener of a sensor manager and its event queue (hidden API). */
        val LISTENERS by lazy {
            Class.forName("android.hardware.SystemSensorManager").getDeclaredField("mSensorListeners").also { it.isAccessible = true }
        }
    }
}
