package sunshine.harness.run

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class RegistryTest {
    @Test
    fun findsTheStepFilesByNameAndTheirDefinitionsByNumber() {
        val registry = Registry.load()
        for (n in listOf(1, 3, 4, 51, 52, 54, 79, 100, 102)) {
            val definition = registry[n]
            assertNotNull("step $n", definition)
            assertEquals("steps/Base.kt", definition!!.file)
            assertFalse(definition.emulatorOnly)
        }
        // Step 47 is the web's only (STEPS.md 6.6): Android never defines it.
        assertNull(registry[47])
    }

    @Test
    fun aNumberRegisteredTwiceFailsNamingBothFiles() {
        val registry = Registry()
        registry.load("steps/A.kt") { it.step(7) {} }
        val e = assertThrows(Registry.DuplicateStep::class.java) { registry.load("steps/B.kt") { it.step(7) {} } }
        assertEquals("step 7 is registered twice: in steps/A.kt and in steps/B.kt", e.message)
    }

    @Test
    fun marksTheEmulatorsSteps() {
        val registry = Registry()
        registry.load("steps/P.kt") { it.step(205, emulatorOnly = true) {} }
        assertTrue(registry[205]!!.emulatorOnly)
    }
}
