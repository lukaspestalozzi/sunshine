package sunshine.harness.run

/**
 * The step definitions, by the number of their row in `openspec/STEPS.md` section 6 (design D6.2).
 * Each file `harness/steps/<Name>.kt` declares the top-level function `fun <name>Steps(r: Registry)`
 * (`baseSteps`, `networkSteps`, …), which registers its steps: `r.step(79) { … }`. The registry
 * finds the files of [FILES] by name (the JVM's class `sunshine.harness.steps.<Name>Kt`), so a
 * package of wave 3 adds its file and touches no list; a number registered twice fails at the
 * start. A function and not an object, so that ktlint's file name rule holds for a file named
 * after its package's part. Trust-critical (QA-8): it decides which code a step runs.
 */
class Registry {
    private val definitions = LinkedHashMap<Int, Definition>()
    private var currentFile = "?"

    /**
     * Registers the definition of step [number]. [emulatorOnly] marks a definition that uses a
     * member of `Device` that only the emulator has (STEPS.md 4.8): the JVM run never reaches one,
     * and the self-test holds that these are exactly the steps of 4.8's list.
     */
    fun step(number: Int, emulatorOnly: Boolean = false, body: StepContext.() -> Unit) {
        val earlier = definitions[number]
        if (earlier != null) throw DuplicateStep("step $number is registered twice: in ${earlier.file} and in $currentFile")
        definitions[number] = Definition(number, emulatorOnly, currentFile, body)
    }

    /** The definition of step [number], or null when it has none yet. */
    operator fun get(number: Int): Definition? = definitions[number]

    /** Every registered definition, by number. */
    val all: Map<Int, Definition> get() = definitions.toMap()

    /** Registers the steps that [register] registers; [name] names their file in diagnostics. */
    fun load(name: String, register: (Registry) -> Unit) {
        currentFile = name
        try {
            register(this)
        } finally {
            currentFile = "?"
        }
    }

    class DuplicateStep(message: String) : IllegalStateException(message)

    companion object {
        /**
         * The files of `harness/steps/`, one per package of wave 3 and the emulator's (design D6.2).
         * A file that does not exist yet is left out.
         */
        val FILES =
            listOf(
                "Base", "Network", "Terrain", "Location", "Storage", "Device", "Gestures",
                "Controls", "Elements", "Layout", "Map", "Timing", "Platform"
            )

        /** The registry with every file of [FILES] that exists. */
        fun load(): Registry {
            val registry = Registry()
            for (name in FILES) {
                val type =
                    try {
                        Class.forName("sunshine.harness.steps.${name}Kt")
                    } catch (e: ClassNotFoundException) {
                        continue
                    }
                val function = "${name.replaceFirstChar { it.lowercaseChar() }}Steps"
                val method =
                    try {
                        type.getMethod(function, Registry::class.java)
                    } catch (e: NoSuchMethodException) {
                        throw IllegalStateException("harness/steps/$name.kt declares no top-level `fun $function(r: Registry)`")
                    }
                registry.load("steps/$name.kt") { r ->
                    try {
                        method.invoke(null, r)
                    } catch (e: java.lang.reflect.InvocationTargetException) {
                        throw e.targetException
                    }
                }
            }
            return registry
        }
    }
}

/** One step's definition. */
class Definition(val number: Int, val emulatorOnly: Boolean, val file: String, val body: StepContext.() -> Unit)
