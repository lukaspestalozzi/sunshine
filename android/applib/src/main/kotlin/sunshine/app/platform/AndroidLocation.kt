package sunshine.app.platform

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.location.LocationRequest
import android.os.Build
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.RequiresApi
import sunshine.app.testhook.PositionRequest

/**
 * The platform's own location service, `LocationManager` (ANDROID-3: not Google Play services),
 * and the permission's dialog (POS-2, POS-5, ANDROID-2). Called on the main thread; positions
 * arrive there.
 *
 * - **Access** is the platform's grant: precise with `ACCESS_FINE_LOCATION`, approximate with
 *   `ACCESS_COARSE_LOCATION` alone. Only while in use: the app never names background location.
 * - **The request** names both precisions in one request (design D8 7), so that Android 12 and
 *   newer offer precise and approximate access in one dialog; Android 10 and 11 have no such
 *   choice. The platform answers at once, without a dialog, where it remembers a refusal.
 * - **A remembered refusal** ([wouldAsk]): the platform tells the app only through its
 *   rationale flag, set after a refusal that it would still ask about and cleared once it stops
 *   asking. So a refusal is taken as remembered when a request of the app was answered with no
 *   access and without that flag; a later grant or the flag clears it.
 * - **Positions** ([start]): at the platform's highest accuracy, at most one a second (POS-5),
 *   from the platform's fused provider where it has one (Android 12 and newer), else from the
 *   satellite and the network provider, each as far as the access allows. Satellite positions
 *   need no network. The device's last known position is never read: a position counts only when
 *   it arrives after the request (POS-4, the checkers' reading of STATE-3).
 */
class AndroidLocation(private val context: Context, private val tasks: Tasks) : LocationSource {
    private val manager: LocationManager? = context.getSystemService(LocationManager::class.java)
    private var asks = 0

    /** A request of the app was answered with no access and without the rationale flag. */
    private var refusalRemembered = false

    /** The running request for positions as the app made it (STEPS 4.6 item 8), null while none runs. */
    var requested: PositionRequest? = null
        private set

    override fun access(): Access = when {
        granted(FINE) -> Access.PRECISE
        granted(COARSE) -> Access.APPROXIMATE
        else -> Access.NONE
    }

    override fun wouldAsk(activity: Activity): Boolean {
        if (access() == Access.PRECISE) return false
        if (rationale(activity)) {
            refusalRemembered = false
            return true
        }
        return !refusalRemembered
    }

    override fun ask(activity: ComponentActivity, onAnswer: (Access) -> Unit) {
        val key = "$ASK_KEY.${asks++}"
        var launcher: ActivityResultLauncher<Array<String>>? = null
        launcher =
            activity.activityResultRegistry.register(key, ActivityResultContracts.RequestMultiplePermissions()) {
                launcher?.unregister()
                val access = access()
                refusalRemembered = access == Access.NONE && !rationale(activity)
                onAnswer(access)
            }
        try {
            launcher.launch(arrayOf(FINE, COARSE))
        } catch (e: IllegalStateException) {
            // The activity cannot start the platform's dialog now: no answer but the access as it is.
            launcher.unregister()
            tasks.post("location: no dialog") { onAnswer(access()) }
        }
    }

    override fun switchedOn(): Boolean = manager?.isLocationEnabled ?: false

    override fun start(onPosition: (Position) -> Unit): Cancellable {
        val m = manager ?: return Cancellable {}
        val access = access()
        if (access == Access.NONE) return Cancellable {}
        val listener = Listener(onPosition)
        val providers = ArrayList<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && m.hasProvider(LocationManager.FUSED_PROVIDER)) {
            val fused = LocationRequest.Builder(INTERVAL_MS)
                .setQuality(LocationRequest.QUALITY_HIGH_ACCURACY)
                .setMinUpdateIntervalMillis(INTERVAL_MS)
                .build()
            if (access == Access.APPROXIMATE) {
                // Spike only: register 1.5 s later, after the uid's app-op state is foreground.
                android.os.Handler(Looper.getMainLooper()).postDelayed({
                    if (listener.active) android.util.Log.i("SunshineLoc", "app delayed fused request ok=${requestFused(m, fused, listener)}")
                }, 1500)
                providers += LocationManager.FUSED_PROVIDER
            } else if (requestFused(m, fused, listener)) providers += LocationManager.FUSED_PROVIDER
        } else {
            // Satellites need precise access before Android 12; the network provider gives approximate positions.
            val candidates =
                if (access == Access.PRECISE) {
                    listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
                } else {
                    listOf(LocationManager.NETWORK_PROVIDER)
                }
            for (provider in candidates) {
                if (provider !in m.allProviders) continue
                if (requestProvider(m, provider, listener)) providers += provider
            }
        }
        if (providers.isEmpty()) {
            m.removeUpdates(listener)
            return Cancellable {}
        }
        android.util.Log.i("SunshineLoc", "app requested $providers access=$access")
        val made = PositionRequest(providers.toList(), highestAccuracy = true, minIntervalMs = INTERVAL_MS)
        requested = made
        return Cancellable {
            if (listener.active) {
                listener.active = false
                m.removeUpdates(listener)
            }
            if (requested === made) requested = null
        }
    }

    // Each request is false where the platform refuses it: the access changed meanwhile, or no such provider.

    /** Asks the platform's own location service for the highest accuracy (Android 12 and later). */
    @RequiresApi(Build.VERSION_CODES.S)
    private fun requestFused(m: LocationManager, request: LocationRequest, listener: Listener): Boolean = try {
        m.requestLocationUpdates(LocationManager.FUSED_PROVIDER, request, context.mainExecutor, listener)
        true
    } catch (e: SecurityException) {
        false
    } catch (e: IllegalArgumentException) {
        false
    }

    /** Asks one provider for a position at most once a second, on the main thread. */
    private fun requestProvider(m: LocationManager, provider: String, listener: Listener): Boolean = try {
        m.requestLocationUpdates(provider, INTERVAL_MS, 0f, listener, Looper.getMainLooper())
        true
    } catch (e: SecurityException) {
        false
    } catch (e: IllegalArgumentException) {
        false
    }

    private fun granted(permission: String): Boolean = context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    private fun rationale(activity: Activity): Boolean =
        activity.shouldShowRequestPermissionRationale(FINE) || activity.shouldShowRequestPermissionRationale(COARSE)

    /** Hands each position on, until removed. */
    private class Listener(private val onPosition: (Position) -> Unit) : LocationListener {
        var active = true

        override fun onLocationChanged(location: Location) {
            android.util.Log.i("SunshineLoc", "app delivered provider=${location.provider} time=${location.time} ageMs=${(android.os.SystemClock.elapsedRealtimeNanos() - location.elapsedRealtimeNanos) / 1_000_000} acc=${location.accuracy} active=$active")
            if (!active) return
            onPosition(Position(location.latitude, location.longitude, if (location.hasAccuracy()) location.accuracy.toDouble() else null))
        }

        override fun onLocationChanged(locations: MutableList<Location>) {
            locations.lastOrNull()?.let { onLocationChanged(it) }
        }

        // A provider switched on or off: the switch is read at a tap (POS-2); nothing to do here.
        override fun onProviderEnabled(provider: String) {}

        override fun onProviderDisabled(provider: String) {}
    }

    private companion object {
        const val FINE = Manifest.permission.ACCESS_FINE_LOCATION
        const val COARSE = Manifest.permission.ACCESS_COARSE_LOCATION
        const val ASK_KEY = "sunshine.location"

        /** At most one position a second (POS-5). */
        const val INTERVAL_MS = 1_000L
    }
}
