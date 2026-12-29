package com.sunshine.app

import android.content.Context
import android.os.Build
import androidx.startup.Initializer
import androidx.work.Configuration
import androidx.work.WorkManager

/** Starts WorkManager with the app, but only where it has a use (ANDROID-3). */
class WorkInitializer : Initializer<Unit> {
    override fun create(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) WorkManager.initialize(context, Configuration.Builder().build())
    }

    override fun dependencies() = emptyList<Class<out Initializer<*>>>()
}
