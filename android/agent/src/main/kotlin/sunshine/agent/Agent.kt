package sunshine.agent

import android.os.Bundle
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getAllSemanticsNodes
import androidx.compose.ui.semantics.getOrNull
import org.json.JSONArray
import org.json.JSONObject
import sunshine.harness.side.local.ViewRoots

/**
 * What the agent answers the driver (change emulator-driver, design D3). The spike's methods: the
 * start state as the process applied it (3b.1), the clock, frames of T, and a snapshot of the
 * semantics trees of the app's windows.
 */
object Agent {
    fun handle(app: AgentApplication, method: String, args: Bundle): Bundle = when (method) {
        "start" -> Bundle().apply {
            val platform = app.platform
            putLong("s", app.start.s)
            putInt("attach", app.start.attach)
            putString("stage", app.start.stage)
            putBoolean("beforePlatform", app.startBeforePlatform)
            putLong("platformS", platform.clock.nowMs())
            putBoolean("online", platform.connectivity.online())
            putBoolean("metered", platform.connectivity.metered())
        }

        "clock" -> Bundle().apply {
            putLong("t", TestClock.nowMs)
            putInt("windows", TestClock.windows.get())
            putBoolean("pending", TestClock.pending)
        }

        "advance" -> {
            TestClock.advance(args.getLong("ms"))
            Bundle().apply { putLong("t", TestClock.nowMs) }
        }

        "snapshot" -> Bundle().apply { putString("json", TestClock.onMain { snapshot().toString() }) }

        else -> throw IllegalArgumentException("the agent has no method $method")
    }

    private fun snapshot(): JSONArray {
        val roots = JSONArray()
        for (root in ViewRoots.compose()) {
            val nodes = JSONArray()
            for (node in root.semanticsOwner.getAllSemanticsNodes(mergingEnabled = false)) nodes.put(describe(node))
            roots.put(JSONObject().put("nodes", nodes))
        }
        return roots
    }

    private fun describe(node: SemanticsNode): JSONObject {
        val c = node.config
        val b = node.boundsInWindow
        return JSONObject()
            .put("id", node.id)
            .put("parent", node.parent?.id ?: JSONObject.NULL)
            .put("tag", c.getOrNull(SemanticsProperties.TestTag) ?: JSONObject.NULL)
            .put("text", c.getOrNull(SemanticsProperties.Text)?.joinToString("\n") { it.text } ?: JSONObject.NULL)
            .put("bounds", JSONArray(listOf(b.left, b.top, b.right, b.bottom)))
    }
}
