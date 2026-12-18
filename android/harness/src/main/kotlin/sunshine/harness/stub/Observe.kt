package sunshine.harness.stub

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import java.math.BigDecimal
import java.util.Locale
import org.json.JSONObject
import sunshine.app.platform.PlatformDecoder
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.app.SimulatedConnectivity
import sunshine.harness.world.Terrarium

/**
 * What the stub shows of an answer and of the device's network (package 05's self-test,
 * `selftest/network.feature`), so that the network's steps are proved by what an app receives
 * through the platform, not by the harness's own state.
 */
internal object Observe {
    /** The text that the item [item] of a request's `show` adds for an answer, or null when it adds none. */
    fun answer(item: String, headers: Map<String, String>, body: ByteArray): String? = when {
        item == "connected" || item == "reason" -> null

        item.startsWith("header:") -> {
            val name = item.removePrefix("header:")
            "$name=${headers[name.lowercase(Locale.ROOT)] ?: "none"}"
        }

        item == "size" -> "size=${body.size}"

        item == "image" -> PlatformDecoder().decodeImage(body)?.let { "image=${it.width}x${it.height}" } ?: "image=none"

        item == "pixel" ->
            PlatformDecoder().decodeImage(body)?.let {
                "pixel=${BigDecimal.valueOf(Terrarium.height(it.pixels[0])).stripTrailingZeros().toPlainString()}"
            } ?: "pixel=none"

        item == "places" -> places(body)

        else -> throw IllegalArgumentException("the stub shows no `$item` of an answer")
    }

    /** `places=<n>` and the names of the features, from a GeoJSON `FeatureCollection`. */
    private fun places(body: ByteArray): String {
        val features =
            try {
                JSONObject(String(body, Charsets.UTF_8)).getJSONArray("features")
            } catch (e: org.json.JSONException) {
                return "places=none"
            }
        val names = (0 until features.length()).map { features.getJSONObject(it).getJSONObject("properties").optString("name", "?") }
        return "places=${features.length()}${if (names.isEmpty()) "" else " " + names.joinToString(",")}"
    }

    /**
     * The device's network as an app reads it (ANDROID-3): `online` while the default network has
     * validated internet access, `online metered` on a metered one, else `offline`. From the
     * harness's simulated source where the device's radio sets one (the emulator, design D9 gap 2),
     * else from the platform's `ConnectivityManager`.
     */
    fun network(context: Context, p: HarnessPlatform): String {
        val simulated = p.connectivity as? SimulatedConnectivity
        if (simulated != null) return words(simulated.online(), simulated.metered())
        val manager = context.getSystemService(ConnectivityManager::class.java)
        val network = manager.activeNetwork ?: return "offline"
        return words(manager.getNetworkCapabilities(network))
    }

    private fun words(online: Boolean, metered: Boolean) = if (!online) {
        "offline"
    } else if (metered) {
        "online metered"
    } else {
        "online"
    }

    private fun words(caps: NetworkCapabilities?): String = words(
        caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true,
        caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) == false
    )

    /**
     * Calls [report] with each change of the network as an app reads it ([network]'s words), from
     * the platform's callbacks of the default network: on the JVM the first report is the
     * callbacks' that a registration gets at once, so it shows that they come.
     */
    fun watch(context: Context, p: HarnessPlatform, report: (String) -> Unit) {
        var last: String? = null
        val changed = { words: String ->
            if (words != last) {
                last = words
                report(words)
            }
        }
        val simulated = p.connectivity as? SimulatedConnectivity
        if (simulated != null) {
            // As the platform's callbacks of the default network: a registration hears at once of
            // the network there is, and of none while there is none (round 4, group N).
            if (simulated.online()) changed(words(true, simulated.metered()))
            simulated.listen { changed(words(simulated.online(), simulated.metered())) }
            return
        }
        val manager = context.getSystemService(ConnectivityManager::class.java)
        manager.registerDefaultNetworkCallback(
            object : ConnectivityManager.NetworkCallback() {
                override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) = changed(words(caps))

                override fun onLost(network: Network) = changed("offline")
            }
        )
    }
}
