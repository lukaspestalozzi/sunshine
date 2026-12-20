package sunshine.driver

import android.os.Bundle
import androidx.test.runner.AndroidJUnitRunner
import sunshine.emulator.OnDevice

/**
 * The driver's instrumentation (change emulator-driver, step 3b.2): AndroidJUnit's runner in the
 * driver's own process, with the arguments `sunshine.*` as system properties, as the in-process
 * emulator's runner has them ([OnDevice.takeArguments]).
 */
class DriverRunner : AndroidJUnitRunner() {
    override fun onCreate(arguments: Bundle?) {
        OnDevice.takeArguments(arguments)
        super.onCreate(arguments)
    }
}
