package sunshine.app.platform

/**
 * Whether the device is online (ANDROID-3: its default network has validated internet access) and
 * metered. Read on the main thread.
 */
interface ConnectivitySource {
    fun online(): Boolean

    fun metered(): Boolean

    /** Calls [onChange] on the main thread after each change of [online] or [metered]. */
    fun listen(onChange: () -> Unit): Cancellable
}
