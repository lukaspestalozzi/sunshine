package sunshine.app.testhook

import org.junit.Assert.assertEquals
import org.junit.Test

class SunshineSemanticsTest {
    @Test
    fun onePropertyPerReadableStateNamedAsTheState() {
        val states = Vocabulary.readableStates.map { it.second }.distinct()
        assertEquals(states, SunshineSemantics.all.map { it.name })
    }

    @Test
    fun theKeysAreThoseOfTheirStates() {
        assertEquals("steps", SunshineSemantics.Steps.name)
        assertEquals("needle-time", SunshineSemantics.NeedleTime.name)
        assertEquals("symbol-set", SunshineSemantics.SymbolSet.name)
        // The symbol of the location button and of every icon is one state (10.3).
        val symbolElements = Vocabulary.readableStates.filter { it.second == "symbol" }.map { it.first }
        assertEquals(2, symbolElements.size)
    }
}
