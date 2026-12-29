package com.sunshine.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import java.util.concurrent.CopyOnWriteArraySet

/** Whether the phone's storage is low. Its job scheduler learns it from the same messages (KEEP-3). */
class Storage(context: Context) : BroadcastReceiver() {
    @Volatile
    var isLow: Boolean
        private set

    /** Called at every change, on the main thread. */
    val listeners = CopyOnWriteArraySet<() -> Unit>()

    init {
        val messages = IntentFilter(LOW).apply { addAction(OK) }
        // While the storage is low, the phone gives its message to every new listener.
        isLow = context.registerReceiver(this, messages)?.action == LOW
    }

    override fun onReceive(context: Context, message: Intent) {
        isLow = message.action == LOW
        listeners.forEach { it() }
    }

    @Suppress("DEPRECATION")
    private companion object {
        const val LOW = Intent.ACTION_DEVICE_STORAGE_LOW
        const val OK = Intent.ACTION_DEVICE_STORAGE_OK
    }
}
