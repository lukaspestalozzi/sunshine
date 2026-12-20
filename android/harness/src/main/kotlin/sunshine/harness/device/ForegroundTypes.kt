package sunshine.harness.device

import android.content.pm.ServiceInfo

/**
 * The types of a foreground service as the platform names them (STEPS.md 4.8, steps 244 and 245),
 * from the platform's record of the app's services or from the manifest's declaration; shared by
 * the in-process run and the driver.
 */
object ForegroundTypes {
    /** `ServiceInfo.FOREGROUND_SERVICE_TYPE_…`: the platform's names of the types, by their bit. */
    private val TYPES = linkedMapOf(
        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC to "dataSync",
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK to "mediaPlayback",
        ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL to "phoneCall",
        ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION to "location",
        ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE to "connectedDevice",
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION to "mediaProjection",
        64 to "camera",
        128 to "microphone",
        256 to "health",
        512 to "remoteMessaging",
        1024 to "systemExempted",
        2048 to "shortService",
        4096 to "fileManagement",
        8192 to "mediaProcessing",
        1 shl 30 to "specialUse"
    )

    /** The names of the types of [mask], joined by `|`, or null for none. */
    fun names(mask: Int): String? = TYPES.filterKeys { mask and it != 0 }.values.joinToString("|").ifEmpty { null }

    /**
     * The types of the first service in the platform's record (`dumpsys activity services
     * <package>`) that runs in the foreground (`isForeground=true`), or null when none does or the
     * record names no types.
     */
    fun inRecord(dump: String): String? {
        val blocks = dump.split(Regex("(?m)^\\s*\\* ServiceRecord\\{")).drop(1)
        for (block in blocks) {
            if (!block.contains("isForeground=true")) continue
            val mask =
                Regex("(?:foregroundServiceType|types)=0x([0-9a-fA-F]+)").find(block)?.groupValues?.get(1)?.toLong(16)?.toInt()
                    ?: return null
            return names(mask) ?: "none"
        }
        return null
    }
}
