package sunshine.harness.run

import java.io.File

/**
 * Which scenarios a run of a suite runs (DX-2): the options of `node android/scripts/run.mjs`, which
 * reach the test JVM as the system properties `sunshine.rule`, `sunshine.name`,
 * `sunshine.capability`, `sunshine.failed`, `sunshine.shard` and `sunshine.feature`. Each option
 * narrows; none selects anything that the suite does not hold. Trust-critical (QA-8).
 */
data class Selection(
    val rule: String? = null,
    val name: String? = null,
    val capability: String? = null,
    /** Only the scenarios that failed in the suite's last part ([Selection.lastFailed]). */
    val failed: Boolean = false,
    /** `n/m`: the scenarios of shard n of m ([Scenario.jvmShards], from `android/scripts/shards.mjs`). */
    val shard: Pair<Int, Int>? = null,
    /** Self-test: the feature file's name, without `.feature`. */
    val feature: String? = null
) {
    /** The scenarios of [scenarios] that this selection holds, in their order. */
    fun apply(scenarios: List<Scenario>, lastFailed: Set<String>): List<Scenario> = scenarios.filter { s ->
        (rule == null || s.rule == rule) &&
            (name == null || s.name == name) &&
            (capability == null || s.capability == capability) &&
            (feature == null || File(s.file).name.removeSuffix(".feature") == feature || s.capability == feature) &&
            (!failed || s.id in lastFailed) &&
            (shard == null || s.jvmShards?.getOrNull(shard.second - 1) == shard.first)
    }

    /** The part's name for this selection: `<base>` or `<base>-shard-<n>` (docs/test-report.md 4). */
    fun partName(base: String): String = shard?.let { "$base-shard-${it.first}" } ?: base

    companion object {
        /** The selection that the system properties give. */
        fun fromSystem(): Selection {
            fun prop(name: String) = System.getProperty("sunshine.$name")?.takeIf { it.isNotEmpty() }
            val shard =
                prop("shard")?.let { text ->
                    val m =
                        Regex("^([1-9]\\d*)/([1-9]\\d*)$").find(text) ?: throw IllegalArgumentException("--shard is n/m, found \"$text\"")
                    val n = m.groupValues[1].toInt()
                    val of = m.groupValues[2].toInt()
                    require(n <= of) { "--shard $text: n is at most m" }
                    n to of
                }
            return Selection(
                rule = prop("rule"),
                name = prop("name"),
                capability = prop("capability"),
                failed = prop("failed") == "true",
                shard = shard,
                feature = prop("feature")
            )
        }

        /** The scenarios that failed in the last parts of a suite, as `android/scripts/features.mjs` read them before the run. */
        fun lastFailed(root: File, parts: (String) -> Boolean): Set<String> {
            val file = File(root, "android/build/last-failed.json")
            if (!file.isFile) return emptySet()
            val o = JsonObject.of(Json.parse(file.readText()), file.path)
            val result = HashSet<String>()
            for (part in o.keys()) {
                if (parts(part)) result.addAll(o.list(part).map { it as String })
            }
            return result
        }
    }
}
