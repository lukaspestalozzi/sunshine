package sunshine.app

import androidx.test.core.app.ApplicationProvider
import java.lang.reflect.Field
import java.lang.reflect.Modifier
import java.util.IdentityHashMap
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.data.AppService
import sunshine.app.data.SettingsFormat
import sunshine.app.platform.Platform
import sunshine.app.platform.RealPlatform
import sunshine.app.state.Page
import sunshine.core.AZIMUTHS
import sunshine.core.Horizon
import sunshine.core.LatLon

/**
 * The composition root (design D3, D4.5): a graph is built from the platform alone, and a second
 * graph of the same platform shares nothing with the first but the platform and constants, so that
 * dropping a graph and building a new one is the end of the app's memory (spike S4).
 */
@RunWith(RobolectricTestRunner::class)
class AppGraphTest {
    private val platform: Platform = RealPlatform(ApplicationProvider.getApplicationContext())

    @Test
    fun everyServiceIsInTheListOnceInTheOrderBuilt() {
        val graph = AppGraph(platform)
        // The fields of AppGraph are in the order of their declarations, which is the order built.
        val declared =
            AppGraph::class.java.declaredFields
                .filter { AppService::class.java.isAssignableFrom(it.type) }
                .onEach { it.isAccessible = true }
                .map { it.get(graph) }
        assertEquals(24, declared.size)
        assertEquals(declared.size, graph.services.size)
        for ((i, service) in declared.withIndex()) assertTrue("service $i", service === graph.services[i])
    }

    @Test
    fun aSecondGraphOfTheSamePlatformSharesNothingWithTheFirst() {
        val first = AppGraph(platform)
        val second = AppGraph(platform)
        assertTrue(first.platform === second.platform)
        for ((a, b) in first.services.zip(second.services)) assertNotSame(a, b)
        assertNotSame(first.overrides, second.overrides)

        assertEquals(emptyList<String>(), sharedMutable(first, second))
    }

    @Test
    fun theWalkFindsWhatTwoGraphsShare() {
        // The walk of the test above, shown to see a shared object: the second graph's overrides
        // are given the first one's list of horizons.
        val first = AppGraph(platform)
        val second = AppGraph(platform)
        val horizons = first.overrides.javaClass.getDeclaredField("horizons").apply { isAccessible = true }
        horizons.set(second.overrides, horizons.get(first.overrides))
        assertEquals(listOf("java.util.ArrayList via graph.overrides.horizons"), sharedMutable(first, second))
    }

    /** The objects that both graphs reach and that could change, with a path from the first graph. */
    private fun sharedMutable(first: AppGraph, second: AppGraph): List<String> {
        val reachedFirst = reach(first)
        val reachedSecond = reach(second)
        assertTrue("the walk reached ${reachedFirst.size} objects", reachedFirst.size > 100)
        return reachedFirst.keys
            .filter { reachedSecond.containsKey(it) && !isConstant(it, IdentityHashMap()) }
            .map { "${it.javaClass.name} via ${reachedFirst[it]}" }
    }

    @Test
    fun whatOneGraphChangesTheNextDoesNotSee() {
        val first = AppGraph(platform)
        first.settings.update { it.copy(keepScreenOn = true) }
        first.router.open(Page.SETTINGS)
        first.overrides.stateHorizon(LatLon(46.0, 7.0), Horizon(FloatArray(AZIMUTHS), FloatArray(AZIMUTHS)))
        first.close()
        // The stored settings are storage, not memory: clear them, as a new scenario's world does,
        // so that only what the first graph held in memory could reach the second.
        platform.storage.preferences(SettingsFormat.PREFERENCES).edit().clear().commit()
        val second = AppGraph(platform)
        assertEquals(false, second.settings.values.value.keepScreenOn)
        assertEquals(Page.MAP, second.router.page.value)
        assertNull(second.overrides.horizonAt(LatLon(46.0, 7.0)))
    }

    @Test
    fun theNextGraphReadsTheStoredSettings() {
        // STATE-4: a setting changed by one graph is stored and read at the next start.
        val first = AppGraph(platform)
        first.settings.update { it.copy(keepScreenOn = true) }
        first.close()
        assertEquals(true, AppGraph(platform).settings.values.value.keepScreenOn)
    }

    @Test
    fun theLifecycleReachesTheServicesAndCloseHappensOnce() {
        val graph = AppGraph(platform)
        graph.onForeground()
        graph.onBackground()
        graph.close()
        graph.close()
        graph.onForeground()
        graph.onBackground()
    }

    // --- The walk -------------------------------------------------------------------------------

    /** Every object that [graph] reaches without passing through the platform, with a path to it. */
    private fun reach(graph: AppGraph): IdentityHashMap<Any, String> {
        val seen = IdentityHashMap<Any, String>()
        val queue = ArrayDeque<Pair<Any, String>>()
        queue.add(graph to "graph")
        while (queue.isNotEmpty()) {
            val (obj, path) = queue.removeFirst()
            if (seen.containsKey(obj) || isPlatforms(obj)) continue
            seen[obj] = path
            for ((name, child) in children(obj)) queue.add(child to "$path.$name")
        }
        return seen
    }

    /** The platform and its parts: the one thing that graphs of a process share (design D5.1). */
    private fun isPlatforms(obj: Any): Boolean = obj === platform ||
        obj.javaClass.name.startsWith("sunshine.app.platform.") ||
        obj.javaClass.name.startsWith("sunshine.app.testhook.")

    private fun children(obj: Any): List<Pair<String, Any>> {
        val type = obj.javaClass
        return when {
            obj is Array<*> -> obj.withIndex().mapNotNull { (i, v) -> v?.let { "[$i]" to it } }
            type.isArray -> emptyList()
            obj is Map<*, *> -> obj.entries.flatMap { (k, v) -> listOfNotNull(k?.let { "key" to it }, v?.let { "[$k]" to it }) }
            obj is Iterable<*> && isLibraryClass(type) -> obj.withIndex().mapNotNull { (i, v) -> v?.let { "[$i]" to it } }
            isLibraryClass(type) -> emptyList()
            else -> fields(type).mapNotNull { f -> f.get(obj)?.let { f.name to it } }
        }
    }

    /** Classes of Java and Kotlin, whose insides are not walked: their elements are, for collections. */
    private fun isLibraryClass(type: Class<*>): Boolean = isJavaClass(type) ||
        (type.name.startsWith("kotlin.") && !type.name.startsWith("kotlin.jvm.internal."))

    private fun isJavaClass(type: Class<*>): Boolean =
        type.name.startsWith("java.") || type.name.startsWith("javax.") || type.name.startsWith("jdk.")

    /** The instance fields of a class and its superclasses up to the first of [stop]. */
    private fun fields(type: Class<*>, stop: (Class<*>) -> Boolean = ::isLibraryClass): List<Field> =
        generateSequence(type) { it.superclass }
            .takeWhile { !stop(it) }
            .flatMap { it.declaredFields.asSequence() }
            .filter { !Modifier.isStatic(it.modifiers) && opened(it) }
            .toList()

    /** The empty collections that cannot take an element: Kotlin's and Java's empty constants. */
    private fun isEmptyConstant(type: Class<*>): Boolean =
        type.name.startsWith("kotlin.collections.Empty") || type.name.startsWith("java.util.Collections\$Empty")

    /** Makes a field readable; false where Java's modules do not allow it. */
    private fun opened(field: Field): Boolean = try {
        field.isAccessible = true
        true
    } catch (_: RuntimeException) {
        false
    }

    /**
     * Whether an object can be shared because nothing can change it: a value of Java's immutable
     * types, an empty collection, or an object whose fields are all final and hold such objects (an
     * enum's constant, a Kotlin object without state, a constant data class, a lambda without
     * state).
     */
    private fun isConstant(obj: Any, visiting: IdentityHashMap<Any, Unit>): Boolean {
        if (visiting.containsKey(obj)) return true
        visiting[obj] = Unit
        val type = obj.javaClass
        return when {
            obj is String || obj is Boolean || obj is Char || obj is Class<*> -> true

            obj is Number && isJavaClass(type) -> true

            type.name.startsWith("java.time.") -> true

            obj is Collection<*> -> obj.isEmpty() && isEmptyConstant(type)

            obj is Map<*, *> -> obj.isEmpty() && isEmptyConstant(type)

            type.isArray -> java.lang.reflect.Array.getLength(obj) == 0

            isJavaClass(type) -> false

            else ->
                fields(type, ::isJavaClass).all { f ->
                    Modifier.isFinal(f.modifiers) && (f.type.isPrimitive || f.get(obj)?.let { isConstant(it, visiting) } ?: true)
                }
        }
    }
}
