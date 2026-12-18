package sunshine.harness.ui

import androidx.compose.ui.geometry.Rect
import java.util.WeakHashMap
import sunshine.harness.device.NotYet
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepFailed
import sunshine.harness.world.World

/**
 * Noted texts and bounds (step 221), which later steps compare (222: the text, 226: the bounds).
 *
 * A note lives in the scenario's world for the rest of the scenario, under its `{label}`
 * (STEPS.md 3.2); a new note under a label replaces the earlier one of its kind. Texts and bounds
 * are kept apart, so that `the text of A` and `the bounds of B` may share a label. The text is the
 * element's visible text (3.4); the bounds are its visible bounds on the screen in pt (6.11): the
 * box that the layout steps measure (`Boxes.box`), or, while package 12 has not written it, the
 * part of the element that its window shows ([Node.visiblePx] in pt).
 */
class Notes(private val run: ScenarioRun) {
    /** Notes [node]'s text and bounds under [label]. */
    fun note(label: String, node: Node) {
        noteText(label, node)
        noteBounds(label, node)
    }

    /** Notes [node]'s visible text (3.4) under [label]. */
    fun noteText(label: String, node: Node) = put(run.world, label, text = node.visibleText())

    /** Notes [node]'s visible bounds (6.11), in pt, under [label]. */
    fun noteBounds(label: String, node: Node) = put(run.world, label, bounds = boundsOf(node))

    /** The text noted under [label]; fails the step when none was. */
    fun text(label: String): String = text(run.world, label)

    /** The bounds noted under [label], in pt; fails the step when none were. */
    fun bounds(label: String): Rect = bounds(run.world, label)

    /** [node]'s visible bounds in pt, as the layout steps measure them. */
    fun boundsOf(node: Node): Rect = try {
        Boxes(run).box(node)
    } catch (e: NotYet) {
        val density = run.device.screen.density
        node.visiblePx.let { Rect(it.left / density, it.top / density, it.right / density, it.bottom / density) }
    }

    /** The notes of one scenario. */
    internal class Kept {
        val texts = LinkedHashMap<String, String>()
        val bounds = LinkedHashMap<String, Rect>()
    }

    internal companion object {
        /** The notes by world: a world is one scenario's (STEPS.md 4), so nothing carries over. */
        private val byWorld = WeakHashMap<World, Kept>()

        private fun kept(world: World): Kept = synchronized(byWorld) { byWorld.getOrPut(world) { Kept() } }

        fun put(world: World, label: String, text: String? = null, bounds: Rect? = null) {
            val k = kept(world)
            synchronized(k) {
                if (text != null) k.texts[label] = text
                if (bounds != null) k.bounds[label] = bounds
            }
        }

        fun texts(world: World): Map<String, String> = kept(world).let { synchronized(it) { it.texts.toMap() } }

        fun boundsMap(world: World): Map<String, Rect> = kept(world).let { synchronized(it) { it.bounds.toMap() } }

        fun text(world: World, label: String): String = texts(world)[label]
            ?: throw StepFailed("no text is noted as `$label`${known(world)}")

        fun bounds(world: World, label: String): Rect = boundsMap(world)[label]
            ?: throw StepFailed("no bounds are noted as `$label`${known(world)}")

        private fun known(world: World): String {
            val k = kept(world)
            val labels = synchronized(k) { (k.texts.keys.map { "text `$it`" } + k.bounds.keys.map { "bounds `$it`" }) }
            return if (labels.isEmpty()) " (nothing is noted)" else " (noted: ${labels.joinToString(", ")})"
        }
    }
}
