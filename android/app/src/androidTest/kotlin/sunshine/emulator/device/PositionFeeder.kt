package sunshine.emulator.device

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.location.Criteria
import android.location.Location
import android.location.LocationManager
import android.net.Uri
import android.os.Binder
import android.os.Bundle
import android.os.Process

/**
 * The test location providers of the emulator run (change `emulator-dialog-providers`), in the
 * test APK's own process, not in the app's.
 *
 * The platform records the package that adds a test provider as the provider's own. When the
 * instrumentation added them through the app's `LocationManager`, the app became a "location
 * provider package", and the permission controller granted a request for approximate access
 * alone without its dialog (probe of 2026-12-18; steps 29 and 256). A component of the test APK
 * runs in a process of the test package, with its uid, so the providers belong to the test
 * package and the app is what a real install is: a client of the platform's location service.
 *
 * [EmuPositions] calls it with `ContentResolver.call` ([AUTHORITY]); it answers only the app's
 * uid, which the instrumentation's process has. Each call returns when the platform has taken
 * it; a failure comes back as [KEY_ERROR]. The test package needs the app op
 * `android:mock_location`, which [EmuPositions] sets through the shell.
 */
class PositionFeeder : ContentProvider() {
    private val manager: LocationManager
        get() = requireNotNull(context).getSystemService(LocationManager::class.java)

    override fun onCreate(): Boolean = true

    override fun call(method: String, arg: String?, extras: Bundle?): Bundle {
        val out = Bundle()
        try {
            checkCaller()
            when (method) {
                METHOD_ADD -> add(requireNotNull(arg))
                METHOD_REMOVE -> remove(requireNotNull(arg))
                METHOD_SET -> set(requireNotNull(arg), requireNotNull(extras))
                else -> throw IllegalArgumentException("no method $method")
            }
        } catch (e: Throwable) {
            out.putString(KEY_ERROR, e.toString())
        }
        return out
    }

    /** Only the app's uid, which the instrumentation runs in, may feed positions. */
    private fun checkCaller() {
        val caller = Binder.getCallingUid()
        if (caller == Process.myUid()) return
        val app = requireNotNull(context).packageManager.getPackageUid(APP, 0)
        if (caller != app) throw SecurityException("uid $caller is not the app's ($app)")
    }

    @Suppress("DEPRECATION")
    private fun add(name: String) {
        try {
            manager.removeTestProvider(name)
        } catch (_: IllegalArgumentException) {
            // None was left by an earlier scenario.
        }
        manager.addTestProvider(
            name,
            false,
            name == LocationManager.GPS_PROVIDER,
            false,
            false,
            true,
            true,
            true,
            Criteria.POWER_LOW,
            Criteria.ACCURACY_FINE
        )
        manager.setTestProviderEnabled(name, true)
    }

    private fun remove(name: String) = manager.removeTestProvider(name)

    private fun set(name: String, e: Bundle) {
        val location = Location(name).apply {
            latitude = e.getDouble(KEY_LAT)
            longitude = e.getDouble(KEY_LON)
            accuracy = e.getFloat(KEY_ACCURACY)
            time = e.getLong(KEY_TIME_MS)
            elapsedRealtimeNanos = e.getLong(KEY_ELAPSED_NS)
        }
        manager.setTestProviderLocation(name, location)
    }

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?
    ): Cursor? = null

    override fun getType(uri: Uri): String? = null

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = 0

    /** The client side, in the instrumentation's process. */
    class Client(private val context: () -> Context) {
        fun add(name: String) = call(METHOD_ADD, name, null)

        fun remove(name: String) = call(METHOD_REMOVE, name, null)

        fun set(name: String, lat: Double, lon: Double, accuracyM: Float, timeMs: Long, elapsedNs: Long) = call(
            METHOD_SET,
            name,
            Bundle().apply {
                putDouble(KEY_LAT, lat)
                putDouble(KEY_LON, lon)
                putFloat(KEY_ACCURACY, accuracyM)
                putLong(KEY_TIME_MS, timeMs)
                putLong(KEY_ELAPSED_NS, elapsedNs)
            }
        )

        private fun call(method: String, arg: String, extras: Bundle?) {
            val out = context().contentResolver.call(Uri.parse("content://$AUTHORITY"), method, arg, extras)
                ?: throw IllegalStateException("the test APK's position feeder did not answer $method $arg")
            out.getString(KEY_ERROR)?.let { throw IllegalStateException("the test APK's position feeder: $method $arg: $it") }
        }
    }

    companion object {
        const val APP = "com.sunshine.app"
        const val AUTHORITY = "com.sunshine.app.test.positions"
        private const val METHOD_ADD = "add"
        private const val METHOD_REMOVE = "remove"
        private const val METHOD_SET = "set"
        private const val KEY_ERROR = "error"
        private const val KEY_LAT = "lat"
        private const val KEY_LON = "lon"
        private const val KEY_ACCURACY = "accuracy"
        private const val KEY_TIME_MS = "timeMs"
        private const val KEY_ELAPSED_NS = "elapsedNs"
    }
}
