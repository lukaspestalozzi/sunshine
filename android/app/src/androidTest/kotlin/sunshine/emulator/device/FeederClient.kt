package sunshine.emulator.device

import android.content.Context
import android.net.Uri
import android.os.Bundle

/** [PositionFeeder]'s client, in the instrumentation's process: each call waits for its answer and throws its failure. */
class FeederClient(private val context: () -> Context) {
    fun add(name: String) = call(PositionFeeder.METHOD_ADD, name, null)

    fun remove(name: String) = call(PositionFeeder.METHOD_REMOVE, name, null)

    fun set(name: String, lat: Double, lon: Double, accuracyM: Float, timeMs: Long, elapsedNs: Long) = call(
        PositionFeeder.METHOD_SET,
        name,
        Bundle().apply {
            putDouble(PositionFeeder.KEY_LAT, lat)
            putDouble(PositionFeeder.KEY_LON, lon)
            putFloat(PositionFeeder.KEY_ACCURACY, accuracyM)
            putLong(PositionFeeder.KEY_TIME_MS, timeMs)
            putLong(PositionFeeder.KEY_ELAPSED_NS, elapsedNs)
        }
    )

    private fun call(method: String, arg: String, extras: Bundle?) {
        val out = context().contentResolver.call(Uri.parse("content://${PositionFeeder.AUTHORITY}"), method, arg, extras)
            ?: throw IllegalStateException("the test APK's position feeder did not answer $method $arg")
        out.getString(PositionFeeder.KEY_ERROR)?.let { throw IllegalStateException("the test APK's position feeder: $method $arg: $it") }
    }
}
