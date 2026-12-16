package sunshine.app.platform

import android.content.Context

/**
 * The platform's connectivity: the default network's validated capability and its meteredness,
 * changes posted to the main thread through [tasks] (design D5.2, D9 gap 2).
 *
 * Package 17 fills the body. Until then the device counts as online and not metered.
 */
class AndroidConnectivity(private val context: Context, private val tasks: Tasks) : ConnectivitySource {
    override fun online(): Boolean = true

    override fun metered(): Boolean = false

    override fun listen(onChange: () -> Unit): Cancellable = Cancellable {}
}
