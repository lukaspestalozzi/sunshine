package sunshine.harness.device

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SystemUiTest {
    @Test
    fun theAgeFromTheStartTimeAfterTheName() {
        val rest = "S 310 310 0 0 -1 1077936448 90412 0 21 0 812 304 0 0 20 0 61 0 1200 15841234944 60000"
        assertEquals(40.5, SystemUi.ageS("1265 (ndroid.systemui) $rest\n", 52_500)!!, 1e-9)
        assertEquals(40.5, SystemUi.ageS("1265 (a) b (c) $rest\n", 52_500)!!, 1e-9)
    }

    @Test
    fun noAgeForAProcessThatEndedBeforeItWasRead() {
        assertNull(SystemUi.ageS("", 52_500))
        assertNull(SystemUi.ageS("cat: /proc/1265/stat: No such file or directory\n", 52_500))
    }
}
