package sunshine.emulator

import android.app.ForegroundServiceStartNotAllowedException
import android.content.ComponentName
import android.content.Intent
import android.os.Build
import sunshine.harness.app.HarnessApplication

/**
 * The app's application in the emulator run (design D5.1): the harness's [HarnessApplication], and
 * the fall-back of step 213 (risk R6, `EmuJobs`): while [refuseForeground] holds, the app's start
 * of a foreground service fails as Android 12 and newer fail it for an app in the background, with
 * `ForegroundServiceStartNotAllowedException`. Step 213's default; with
 * `sunshine.foregroundRefusal=appops` step 213 sets the platform's own app op instead (`EmuJobs`).
 */
class EmuApplication : HarnessApplication() {
    override fun startForegroundService(service: Intent): ComponentName? {
        if (refuseForeground) {
            val message = "startForegroundService() not allowed due to the platform's refusal of the app's data-sync foreground jobs " +
                "(step 213, injected by the emulator run): $service"
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) throw ForegroundServiceStartNotAllowedException(message)
            throw IllegalStateException(message)
        }
        return super.startForegroundService(service)
    }

    companion object {
        /** Step 213 with the injected refusal (EmuJobs). */
        @Volatile var refuseForeground = false
    }
}
