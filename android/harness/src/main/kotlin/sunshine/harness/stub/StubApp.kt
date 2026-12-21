package sunshine.harness.stub

import android.content.Context
import androidx.activity.ComponentActivity
import androidx.compose.runtime.mutableStateMapOf
import androidx.work.WorkManager
import sunshine.app.platform.HttpEvents
import sunshine.app.platform.HttpRequest
import sunshine.app.testhook.TestIds
import sunshine.harness.app.FaultyStorage
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.run.Json
import sunshine.harness.run.JsonObject
import sunshine.harness.world.RequestChecks

/**
 * The self-test's stand-in for the app (design D6.2, GEN-13): a table of elements, one per test
 * id of STEPS.md 10.2 that Android has, each with a text, whether it is hidden or absent, and the
 * readable states of 10.3. It has no behaviour of its own: a stage (`@stage-<name>`, the file
 * `harness/src/main/assets/selftest/stages/<name>.json`) sets the table and says what a tap on an
 * element does, in actions that use the app's platform as the app would (requests, timers, pool
 * work) and, for the harness's own proofs, the world (a server's plan, a release).
 *
 * A stage file:
 *
 * ```json
 * { "elements": { "<id>": { "text": "…", "hidden": true, "absent": true, "states": { "<state>": … } } },
 *   "launch": [ <action>, … ],
 *   "taps": { "<id>": [ <action>, … ] } }
 * ```
 *
 * Actions: `{"set": id, "text"?, "hidden"?, "absent"?}`; `{"append": id, "text": t}` (adds a word);
 * `{"request": url, "into": id, "as": word, "headers"?: {name: value}, "show"?: [items], "then"?: [actions]}`
 * (appends `word:<status>` or `word:failed` when it ends, then runs `then`; each item of `show` appends
 * more: `connected` (`word:connected` when connected), `reason` (`reason=<why>` of a failure),
 * `header:<name>` (`<name>=<value>` or `<name>=none`), `size` (`size=<bytes>`), `image` (`image=<w>x<h>`
 * or `image=none` as the platform decodes the body), `pixel` (`pixel=<metres>`, the Terrarium height
 * of the decoded image's top-left pixel), `places` (`places=<n>` and the features' names, comma
 * separated)); `{"network": id}` (the network as the app reads it: `online`, `online metered` or
 * `offline`); `{"watch-network": id}` (from now on appends each change of it, as the platform's
 * callbacks report it); `{"time": id}` (S as
 * `HH:mm:ss` in the app's zone);
 * `{"pref": "<file>/<key>", "into": id}` (a stored preference's value, or `none`);
 * `{"timer": ms, "do": [actions]}` (on S); `{"compute": label, "do": [actions]}` (on the app's
 * pool, then on the main thread); `{"plan": server, "outcome": "held"|"not-accepted"|"error"|"answer",
 * "delayMs": n}` and `{"release": server}` (the world's servers, for the harness's proofs);
 * `{"busy": label}` (work that never ends); `{"crash": "work"}` (an exception on WorkManager's
 * thread); `{"crash": "main"}` (on the main thread); `{"repeat": ms}` (a timer that never stops).
 */
class StubApp(private val world: StubWorld, private val context: Context, stageName: String?) {
    /** One element's state. */
    data class Element(
        val text: String = "",
        val hidden: Boolean = false,
        val absent: Boolean = false,
        val states: Map<String, Any?> = emptyMap()
    )

    /** The elements by test id, in the order of [ids]; each change is kept in the world (D9). */
    val elements = Elements { keep() }

    /** The elements' state, read by the stub's views; each write is kept in the world ([StubWorld.keep]). */
    class Elements(private val changed: () -> Unit) {
        private val map = mutableStateMapOf<String, Element>()

        operator fun get(id: String): Element? = map[id]

        operator fun set(id: String, e: Element) {
            map[id] = e
            changed()
        }

        internal fun all(): Map<String, Element> = map.toMap()

        internal fun restore(id: String, e: Element) {
            map[id] = e
        }
    }

    /** The watches that the stub registered (`StubLifecycle`'s `lifecycle`, `watch-zone`), as their actions, in order. */
    private val watches = ArrayList<JsonObject>()

    /** False while the stub builds its state, which is then kept once. */
    private var keeping = false

    /**
     * Every id that the stub shows, in order: the stage's `only` list, where it has one, in its
     * order; then every fixed id of 10.2 by the name of its constant; then the stage's own
     * (repeated elements). The order is the same on the JVM and on the emulator: reflection lists
     * a class's fields in their declaration order on the JVM and by name on ART, and the emulator's
     * round 10 laid the stub out in another order than the JVM (step 101's covering element and
     * step 113's second tap missed their element there).
     */
    val ids: List<String>

    /** The ids tapped so far, in order. */
    val taps = ArrayList<String>()

    /** The stage as read, for the stub's parts in files of their own. */
    val stage: JsonObject?
    private var platform: HarnessPlatform? = null

    init {
        stage = stageName?.let { load(context, it) }
        val fixed = TestIds::class.java.declaredFields
            .filter { java.lang.reflect.Modifier.isStatic(it.modifiers) && it.type == String::class.java }
            .sortedBy { it.name }
            .map { it.get(null) as String }
        val staged = stage?.takeIf { it.has("elements") }?.obj("elements")?.keys()?.toList() ?: emptyList()
        val only = stage?.takeIf { it.has("only") }?.list("only")?.map { it as String } ?: emptyList()
        ids = (only + fixed + staged).distinct()
        for (id in ids) elements[id] = Element()
        stage?.takeIf { it.has("elements") }?.obj("elements")?.let { e ->
            for (id in e.keys()) elements[id] = element(Element(), e.obj(id))
        }
        // An earlier process of this scenario kept the stub's state (D9): its elements, and its
        // watches, registered again before the platform creates the activity of this process.
        world.kept()?.let { restore(JsonObject.of(Json.parse(it), "the stub's kept state")) }
        keeping = true
    }

    /** The stand-in for the map and the time tape, when the stage has `"gestures"` (package 09: `StubGestures`). */
    val gestures: StubGestures? = stage?.takeIf { it.has("gestures") }?.let { StubGestures(context, it.obj("gestures")) }

    /** The stand-in for the layout and drawing, when the stage has `"layout"` (package 12: `StubLayout`). */
    val layout: StubLayout? = stage?.takeIf { it.has("layout") }?.let { StubLayout(it.obj("layout")) }

    /** The stage's controls (package 10: `StubControls`), or null. */
    val controls: StubControls? = stage?.takeIf { it.has("controls") }?.let { StubControls(this, it) }

    /** The activity was created: the launch's actions run. */
    fun launched(platform: HarnessPlatform) {
        this.platform = platform
        stage?.takeIf { it.has("launch") }?.let { run(it.objects("launch")) }
    }

    /** The user tapped the element [id]. */
    fun tapped(id: String) {
        taps.add(id)
        stage?.takeIf { it.has("taps") }?.obj("taps")?.takeIf { it.has(id) }?.let { run(it.objects(id)) }
    }

    private fun run(actions: List<JsonObject>) {
        for (a in actions) {
            // Step 61's cut or step 219's loss of power ended the process during an earlier action: nothing of the app runs after it (the product owner, 2026-12-21).
            if ((platform?.storage as? FaultyStorage)?.cut == true) return
            act(a)
        }
    }

    private fun act(a: JsonObject) {
        val p = platform ?: throw IllegalStateException("the stub acts only after its launch")
        when {
            a.has("set") -> {
                val id = a.string("set")
                elements[id] = element(elements[id] ?: Element(), a)
            }

            a.has("append") -> append(a.string("append"), a.string("text"))

            a.has("request") -> {
                val into = a.string("into")
                val word = a.string("as")
                val then = if (a.has("then")) a.objects("then") else emptyList()
                // The stub identifies itself as the app does (NETW-2): `<version>` and `<application id>` are its own.
                val headers =
                    if (a.has("headers")) {
                        a.obj("headers").toMap().mapValues { (_, v) ->
                            val text = v as String
                            if ('<' in text) RequestChecks.substitute(text, RequestChecks.placeholders(context)) else text
                        }
                    } else {
                        emptyMap()
                    }
                val show = if (a.has("show")) a.list("show").map { it as String } else emptyList()
                p.http.start(
                    HttpRequest(a.string("request"), headers = headers),
                    object : HttpEvents {
                        override fun connected() {
                            if ("connected" in show) append(into, "$word:connected")
                        }

                        override fun firstByte() {}

                        override fun done(status: Int, headers: Map<String, String>, body: ByteArray) {
                            append(into, "$word:$status")
                            for (item in show) Observe.answer(item, headers, body)?.let { append(into, it) }
                            run(then)
                        }

                        override fun failed(reason: String) {
                            append(into, "$word:failed")
                            if ("reason" in show) append(into, "reason=$reason")
                            run(then)
                        }
                    }
                )
            }

            a.has("network") -> {
                val id = a.string("network")
                elements[id] = (elements[id] ?: Element()).copy(text = Observe.network(context, p))
            }

            a.has("watch-network") -> {
                val id = a.string("watch-network")
                Observe.watch(context, p) { word -> append(id, word) }
            }

            a.has("time") -> {
                val at = java.time.Instant.ofEpochMilli(p.clock.nowMs()).atZone(p.clock.zone())
                elements[a.string("time")] = (elements[a.string("time")] ?: Element()).copy(text = TIME.format(at))
            }

            a.has("pref") -> {
                val (name, key) = a.string("pref").split('/', limit = 2)
                val value = context.getSharedPreferences(name, Context.MODE_PRIVATE).all[key]
                val id = a.string("into")
                elements[id] = (elements[id] ?: Element()).copy(text = value?.toString() ?: "none")
            }

            a.has("timer") -> {
                val then = a.objects("do")
                p.clock.schedule(a.long("timer"), "stub timer") { run(then) }
            }

            a.has("compute") -> {
                val then = a.objects("do")
                p.tasks.compute(a.string("compute"), { _ -> Unit }, { run(then) })
            }

            a.has("plan") -> world.plan(a.string("plan"), a.string("outcome"), if (a.has("delayMs")) a.long("delayMs") else 0L)

            a.has("release") -> world.release(a.string("release"))

            a.has("busy") -> p.tasks.busy.begin(a.string("busy"))

            a.has("crash") ->
                when (a.string("crash")) {
                    "work" -> WorkManager.getInstance(context).configuration.executor.execute {
                        throw IllegalStateException("the stub's work failed")
                    }

                    else -> throw IllegalStateException("the stub failed on the main thread")
                }

            a.has("repeat") -> repeat(p, a.long("repeat"))

            // Location and storage (package 07): StubDevice.kt.
            StubDevice.act(this, a, p, context) -> Unit

            // The device's window, settings, lifecycle and background work (package 08): StubLifecycle.kt.
            StubLifecycle.act(this, a, p, context) -> Unit

            // The controls' dialogs (package 10): StubControls.kt.
            controls?.act(a) == true -> Unit

            // Dialogs and addresses outside the app (package 11): StubElements.kt.
            StubElements.act(this, a, p) -> Unit

            // Notifications, foreground jobs and the stored settings (package 32): StubPlatform.kt.
            StubPlatform.act(a, p, context) -> Unit

            else -> throw IllegalArgumentException("the stub has no action ${a.keys()}")
        }
    }

    private fun repeat(p: HarnessPlatform, everyMs: Long) {
        p.clock.schedule(everyMs, "stub: a timer that never stops") { repeat(p, everyMs) }
    }

    private fun append(id: String, word: String) {
        val e = elements[id] ?: Element()
        elements[id] = e.copy(text = if (e.text.isEmpty()) word else "${e.text} $word")
    }

    /** A watch of `StubLifecycle` was registered: it is part of the stub's kept state. */
    internal fun watched(action: JsonObject) {
        watches.add(action)
        keep()
    }

    /** Keeps the stub's state in the world (D9): the elements and the watches. */
    private fun keep() {
        if (!keeping) return
        val state =
            linkedMapOf(
                "elements" to elements.all().mapValues { (_, e) ->
                    linkedMapOf("text" to e.text, "hidden" to e.hidden, "absent" to e.absent, "states" to e.states)
                },
                "watches" to watches.map { it.toMap() }
            )
        world.keep(Json.write(state))
    }

    private fun restore(kept: JsonObject) {
        val e = kept.obj("elements")
        for (id in e.keys()) elements.restore(id, element(Element(), e.obj(id)))
        for (w in kept.objects("watches")) StubLifecycle.rewatch(this, w, context)
    }

    private fun element(base: Element, o: JsonObject): Element = base.copy(
        text = if (o.has("text")) o.string("text") else base.text,
        hidden = if (o.has("hidden")) o.boolean("hidden") else base.hidden,
        absent = if (o.has("absent")) o.boolean("absent") else base.absent,
        states = if (o.has("states")) o.obj("states").toMap() else base.states
    )

    companion object {
        private val TIME = java.time.format.DateTimeFormatter.ofPattern("HH:mm:ss", java.util.Locale.ROOT)

        /** The stub of the scenario that runs now; the self-test sets it before the launch. */
        @Volatile var current: StubApp? = null

        /**
         * The stub's activity where no instrumentation runs in the app's process (the driver's
         * agent, change emulator-driver): there AndroidX's lifecycle monitor is not registered.
         * Null under instrumentation, where the monitor knows the activity.
         */
        @Volatile var activityLookup: (() -> ComponentActivity?)? = null

        /**
         * The stage [name]: from the assets of the APK under test (the emulator), else from the
         * repository (the JVM: a library's assets do not reach the app's unit tests).
         */
        fun load(context: Context, name: String): JsonObject {
            val path = "selftest/stages/$name.json"
            val text =
                try {
                    context.assets.open(path).use { it.readBytes().toString(Charsets.UTF_8) }
                } catch (e: java.io.IOException) {
                    val root = System.getProperty("sunshine.root")
                    val file = root?.let { java.io.File(it, "android/harness/src/main/assets/$path") }
                    if (file == null || !file.isFile) throw IllegalArgumentException("no stage $name: $path is missing")
                    file.readText()
                }
            return JsonObject.of(Json.parse(text), path)
        }
    }
}
