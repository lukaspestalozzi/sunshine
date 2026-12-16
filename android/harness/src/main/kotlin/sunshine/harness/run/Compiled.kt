package sunshine.harness.run

import java.io.File

/**
 * The compiled scenarios (design D6.2): the reader of `android/build/scenarios.json` and
 * `android/build/selftest.json`, which `android/scripts/features.mjs` writes with the shared
 * tools of `tools/spec/`. The runner holds no Gherkin parser and no pattern matcher: each step
 * arrives with the number of the one row of `openspec/STEPS.md` section 6 that it matched, and
 * its parameters as the shared matcher captured them (QA-1). Trust-critical (QA-8).
 */
class CompiledFile(
    /** `features` (the generated copies of openspec/specs/) or `selftest` (the self-test's files). */
    val source: String,
    /** The commit that is tested, `git rev-parse HEAD` at the compile; null outside Git. */
    val commit: String?,
    /** New at every compile: the JVM's forks of one run write one part together. */
    val runId: String,
    /** The vocabulary's version (STEPS.md). */
    val vocabularyVersion: String,
    /** The steps of the vocabulary that Android has, by number. */
    val androidSteps: Map<Int, VocabularyStep>,
    /** Shards are precomputed for 1 to this many. */
    val maxShards: Int,
    val scenarios: List<Scenario>
) {
    companion object {
        const val FORMAT = 1L

        /** The default files, under the repository's root (`sunshine.root`). */
        fun scenariosFile(root: File) = File(root, "android/build/scenarios.json")

        fun selftestFile(root: File) = File(root, "android/build/selftest.json")

        /** Reads a compiled file; throws with the field that is wrong. */
        fun read(file: File): CompiledFile {
            if (!file.isFile) {
                throw IllegalStateException(
                    "$file does not exist: `node android/scripts/run.mjs` compiles the scenarios before every suite (android/scripts/features.mjs)"
                )
            }
            return parse(file.readText(), file.path)
        }

        fun parse(text: String, where: String = "compiled"): CompiledFile {
            val o = JsonObject.of(Json.parse(text), where)
            require(o.long("format") == FORMAT) { "$where: format ${o.raw("format")}, the runner reads $FORMAT" }
            require(o.string("platform") == "android") { "$where: platform ${o.raw("platform")}" }
            val vocabulary = o.obj("vocabulary")
            val steps =
                vocabulary.objects("steps").map {
                    VocabularyStep(
                        number = it.int("number"),
                        pattern = it.string("pattern"),
                        settle = Settle.of(it.string("settle")),
                        advances = it.boolean("advances"),
                        needsEmulator = it.boolean("needsEmulator"),
                        dataTable = it.boolean("dataTable")
                    )
                }
            return CompiledFile(
                source = o.string("source"),
                commit = o.stringOrNull("commit"),
                runId = o.string("runId"),
                vocabularyVersion = vocabulary.string("version"),
                androidSteps = steps.associateBy { it.number },
                maxShards = o.int("maxShards"),
                scenarios = o.objects("scenarios").map { scenario(it) }
            )
        }

        private fun scenario(o: JsonObject): Scenario = Scenario(
            id = o.string("id"),
            capability = o.string("capability"),
            name = o.string("name"),
            tags = o.list("tags").map { it as String },
            file = o.string("file"),
            line = o.int("line"),
            rule = o.stringOrNull("rule"),
            isCase = o.boolean("isCase"),
            timing = o.boolean("timing"),
            emulator = o.boolean("emulator"),
            failsWith = o.stringOrNull("failsWith"),
            jvmShards = o.listOrNull("jvmShards")?.map { (it as Long).toInt() },
            steps = o.objects("steps").map { step(it) }
        )

        private fun step(o: JsonObject): CompiledStep = CompiledStep(
            index = o.int("index"),
            keyword = o.string("keyword"),
            text = o.string("text"),
            number = o.int("number"),
            settle = Settle.of(o.string("settle")),
            advances = o.boolean("advances"),
            args =
                o.list("args").map { a ->
                    (a as Map<*, *>?)?.let { Arg(it["type"] as String, it["text"] as String) }
                },
            alts = o.list("alts").map { it as String? },
            opts = o.list("opts").map { it as Boolean },
            table = o.list("table").map { row -> (row as List<*>).map { it as String } }
        )
    }
}

/** Whether a step adds the settle second σ (STEPS.md 5.3), as its S column says. */
enum class Settle {
    /** Never (`0`, `+d`, `sets`). */
    NEVER,

    /** Always while the app runs (`σ`). */
    ALWAYS,

    /** For some targets only (`0; σ for …`): the definition decides ([StepContext.settle]). */
    CONDITIONAL;

    companion object {
        fun of(text: String): Settle = when (text) {
            "never" -> NEVER
            "always" -> ALWAYS
            "conditional" -> CONDITIONAL
            else -> throw IllegalArgumentException("settle \"$text\"")
        }
    }
}

/** A step of the vocabulary that Android has. */
data class VocabularyStep(
    val number: Int,
    val pattern: String,
    val settle: Settle,
    val advances: Boolean,
    /** One of the steps of STEPS.md 4.8 that run on the emulator only. */
    val needsEmulator: Boolean,
    val dataTable: Boolean
)

/** One scenario, as compiled. */
data class Scenario(
    /** `<capability>: <name>`: what identifies it (STEPS.md 2.3). */
    val id: String,
    val capability: String,
    val name: String,
    val tags: List<String>,
    val file: String,
    val line: Int,
    /** The rule of its requirement, from its tag `@<ID>`. */
    val rule: String?,
    val isCase: Boolean,
    val timing: Boolean,
    val emulator: Boolean,
    /** Self-test only: the sentence that its `@fails-at-<n>` step must fail with. */
    val failsWith: String?,
    /** For the JVM's suite `scenarios`: its shard for 1, 2, … shards (index m − 1). */
    val jvmShards: List<Int>?,
    val steps: List<CompiledStep>
) {
    /** The tag `@<prefix><value>`'s value, e.g. `@stage-empty` with `stage-` gives `empty`. */
    fun tagValue(prefix: String): String? = tags.firstOrNull { it.startsWith("@$prefix") }?.removePrefix("@$prefix")

    /** The window of a `@window-<w>x<h>` tag (STEPS.md 2.7), in pt. */
    val window: Pair<Int, Int>?
        get() = tagValue("window-")?.let { v ->
            val (w, h) = v.split("x").map { it.toInt() }
            w to h
        }
}

/** One step of a scenario, as compiled: the row it matched and the parameters as captured. */
data class CompiledStep(
    /** Its position among the scenario's steps, from 1. */
    val index: Int,
    /** `Given`, `When`, `Then` or `And`. */
    val keyword: String,
    /** The step's text exactly as written, without its keyword. */
    val text: String,
    /** The number of the step of STEPS.md section 6. */
    val number: Int,
    val settle: Settle,
    /** Whether the step can move S (its S column: σ, +d). */
    val advances: Boolean,
    /** One per parameter of the pattern, in order; null where its optional part is not written. */
    val args: List<Arg?>,
    /** One per alternative `a/b` of the pattern, in order: the word written (null inside an absent optional part). */
    val alts: List<String?>,
    /** One per optional part `( … )` of the pattern, in order: whether it is written. */
    val opts: List<Boolean>,
    /** The data table's rows, the header first, cells unescaped; empty without a table. */
    val table: List<List<String>>
)

/** A captured parameter: its type of STEPS.md section 3 and the text written. */
data class Arg(val type: String, val text: String)
