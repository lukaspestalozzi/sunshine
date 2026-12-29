package com.sunshine.app

import android.Manifest.permission.ACCESS_COARSE_LOCATION
import android.Manifest.permission.ACCESS_FINE_LOCATION
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.Looper
import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts.RequestMultiplePermissions
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import androidx.core.location.LocationListenerCompat
import androidx.core.location.LocationManagerCompat
import androidx.core.location.LocationRequestCompat

/**
 * Where the phone is, by its own service and without a library of Google (ANDROID-3). Positions go to the page and nowhere
 * else, neither into a file nor into the log (PRIVACY-2). The words are those of `app/src/platform/shell.ts`.
 */
class Locator(private val screen: ComponentActivity, private val state: SharedPreferences, private val page: Page) {
    interface Page {
        /** The access or the phone's switch for the location is another one, perhaps. */
        fun changed()

        /** How the question for access has ended. */
        fun asked(how: String)

        /** A position, as JavaScript. */
        fun found(fix: String)
    }

    private val manager = screen.getSystemService(LocationManager::class.java)
    private val listener = LocationListenerCompat(::take)
    private var isWanted = false
    private var isInFront = false
    private var last: Location? = null
    private var lastBySatellites: Location? = null

    val isOn
        get() = manager.isLocationEnabled

    val access
        get() =
            when {
                has(ACCESS_FINE_LOCATION) -> "precise"
                has(ACCESS_COARSE_LOCATION) -> "approximate"
                else -> "missing"
            }

    private fun has(permission: String) = screen.checkSelfPermission(permission) == PERMISSION_GRANTED

    /** The user can take away and give access only outside the app. The switch is in reach from everywhere. */
    private val switched =
        object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) = page.changed()
        }

    private val question =
        screen.registerForActivityResult(RequestMultiplePermissions()) {
            page.changed()
            listen()
            // Once the user has refused for good, Android answers by itself. It doesn't say so: a question that ends without
            // a choice looks the same. The first one is never answered by Android.
            val isFirst = !state.getBoolean(HAS_ASKED, false)
            state.edit { putBoolean(HAS_ASKED, true) }
            val isAnsweredByAndroid = !isFirst && !couldExplain && !canExplain
            page.asked(if (access != "missing") "allowed" else if (isAnsweredByAndroid) "refused before" else "refused")
        }

    /** Whether Android would like an explanation: after the user has refused once, and until they refuse for good. */
    private val canExplain
        get() = screen.shouldShowRequestPermissionRationale(ACCESS_COARSE_LOCATION)

    private var couldExplain = false

    /** Both together, so that the user can choose between them from Android 12 on. */
    fun ask() {
        couldExplain = canExplain
        question.launch(arrayOf(ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION))
    }

    /** What the page sends about positions. */
    fun give(wish: String) {
        isWanted = wish != "stop"
        // A new question takes the place of the same one before, without a stop that would disturb the satellites' receiver.
        listen()
    }

    fun comeToFront() {
        isInFront = true
        val filter = IntentFilter(LocationManager.MODE_CHANGED_ACTION)
        ContextCompat.registerReceiver(screen, switched, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
        page.changed()
        listen()
    }

    fun leaveFront() {
        isInFront = false
        screen.unregisterReceiver(switched)
        listen()
    }

    /** Asks anew, too: a phone that stands still may be silent, but it answers a new question. */
    @SuppressLint("MissingPermission")
    private fun listen() {
        if (!isWanted || !isInFront || access == "missing") {
            manager.removeUpdates(listener)
            return
        }
        for (source in SOURCES.filter { it in manager.allProviders && (it != LocationManager.GPS_PROVIDER || access == "precise") }) {
            LocationManagerCompat.requestLocationUpdates(manager, source, EACH_SECOND, listener, Looper.getMainLooper())
            // Android gives an approximate position only ten minutes after the last one, and until then nothing.
            manager.getLastKnownLocation(source)?.takeIf { age(it) < APPROXIMATE_COUNTS_MS }?.let(::take)
        }
    }

    private fun take(location: Location) {
        // Without its accuracy, the page couldn't say how far off it can be (INV-1).
        if (!location.hasAccuracy() || last.let { it != null && location.elapsedRealtimeNanos < it.elapsedRealtimeNanos }) return
        if (location.provider == LocationManager.GPS_PROVIDER) {
            lastBySatellites = location
        } else if (location.provider == LocationManager.NETWORK_PROVIDER) {
            // The network is far less exact, and comes in between.
            if (lastBySatellites.let { it != null && age(it) < SATELLITES_COUNT_MS }) return
        }
        last = location
        page.found(
            "{ lat: ${location.latitude}, lon: ${location.longitude}, accuracyM: ${location.accuracy}, " +
                "ageMs: ${age(location)}, time: ${location.elapsedRealtimeNanos / 1_000_000} }",
        )
    }

    private fun age(location: Location) = (SystemClock.elapsedRealtimeNanos() - location.elapsedRealtimeNanos) / 1_000_000

    private companion object {
        const val HAS_ASKED = "hasAskedForLocation"

        /** From Android 12 on, the phone joins all its sources to one. */
        val SOURCES =
            if (Build.VERSION.SDK_INT >= 31) listOf(LocationManager.FUSED_PROVIDER)
            else listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)

        /** As exact as the phone can, at most once a second (POS-5). */
        val EACH_SECOND = LocationRequestCompat.Builder(1000).setQuality(LocationRequestCompat.QUALITY_HIGH_ACCURACY).build()

        /** So long after a position by satellites, one of the network doesn't count, as in Android 12. */
        const val SATELLITES_COUNT_MS = 10_000

        const val APPROXIMATE_COUNTS_MS = 10 * 60_000
    }
}
