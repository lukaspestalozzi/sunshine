package sunshine.app.ui.look

import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.animation.core.SnapSpec
import androidx.compose.animation.core.TweenSpec
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/**
 * The motions of LOOK-4 and the website's decision 6: a place 300 ms, a zoom step 200 ms, a fling
 * at most 500 ms, a page and the details within 300 ms; each at once with reduced motion.
 */
@RunWith(RobolectricTestRunner::class)
class MotionTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    @Test
    fun theDurationsAreThoseOfLook4() {
        assertEquals(300, Motion.PLACE_MS)
        assertEquals(200, Motion.ZOOM_STEP_MS)
        assertTrue(Motion.FLING_MAX_MS <= 500)
        for (ms in listOf(Motion.PLACE_MS, Motion.ZOOM_STEP_MS, Motion.PAGE_MS, Motion.EXPAND_MS, Motion.MAX_MS)) assertTrue(ms in 1..300)
    }

    @Test
    fun aMotionTakesItsDurationOrNoneWithReducedMotion() {
        val tween = Motion.spec<Float>(Motion.PLACE_MS, reduced = false)
        assertTrue(tween is TweenSpec<*>)
        assertEquals(300, (tween as TweenSpec<*>).durationMillis)
        assertTrue(Motion.spec<Float>(Motion.PLACE_MS, reduced = true) is SnapSpec<*>)
        assertTrue(Motion.spec<Float>(0, reduced = false) is SnapSpec<*>)
        assertThrows(IllegalArgumentException::class.java) { Motion.spec<Float>(Motion.FLING_MAX_MS + 1, reduced = false) }
    }

    @Test
    fun theThemeGivesReducedMotionToEveryMotion() {
        var normal: FiniteAnimationSpec<Float>? = null
        compose.showLook(reducedMotion = false) { normal = motion(Motion.ZOOM_STEP_MS) }
        assertEquals(200, (normal as TweenSpec<*>).durationMillis)
        var reduced: FiniteAnimationSpec<Float>? = null
        compose.showLook(reducedMotion = true) { reduced = motion(Motion.ZOOM_STEP_MS) }
        assertTrue(reduced is SnapSpec<*>)
    }
}
