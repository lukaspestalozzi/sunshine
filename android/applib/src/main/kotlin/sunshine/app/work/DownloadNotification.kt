package sunshine.app.work

import android.content.Context

/**
 * The download's notification (REG-5, design D8 8): title `Downloading offline map`, the percentage
 * and a progress bar, in the channel `Offline downloads` of low importance without sound, ongoing; a
 * tap opens `Offline maps`. Package 30 writes it.
 */
class DownloadNotification(private val context: Context)
