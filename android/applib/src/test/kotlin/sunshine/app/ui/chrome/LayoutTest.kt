package sunshine.app.ui.chrome

import androidx.compose.ui.unit.IntRect
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The geometry of the map screen's layouts (VIEW-10, VIEW-11, the website's decision 2) in the
 * windows of the scenarios, at 2 px a pt with the insets of the JVM's phone (status bar 24 pt at
 * the top; navigation bar 48 pt at the bottom, or at the side in landscape below 600 pt), and the
 * order in which the elements give way.
 */
class LayoutTest {
    private val pt = 2f

    /** A window of [w] × [h] pt with the JVM phone's system bars. */
    private fun frame(w: Int, h: Int, top: Int = 24, bottom: Int = 48, right: Int = 0, left: Int = 0): ChromeFrame {
        val landscape = w > h && minOf(w, h) < 600
        val b = if (landscape) 0 else bottom
        val r = if (landscape) bottom + right else right
        return ChromeFrame((w * pt).toInt(), (h * pt).toInt(), IntRect(px(left), px(top), px(w - r), px(h - b)), pt)
    }

    private fun px(v: Int): Int = (v * pt).toInt()

    private fun inPt(r: IntRect): List<Float> = listOf(r.left / pt, r.top / pt, r.right / pt, r.bottom / pt)

    /** The windows of the `@window-…` scenarios and the phones of the others. */
    private val windows =
        listOf(
            400 to 850, 850 to 400, 820 to 1180, 375 to 667, 667 to 375, 850 to 320, 320 to 568, 568 to 320, 360 to 640,
            600 to 500, 1280 to 800, 4000 to 3000
        )

    @Test
    fun aPhoneInPortraitIsCompactWithTheControlsAboveTheClearBox() {
        val f = frame(400, 850)
        assertEquals(ChromeKind.COMPACT, f.kind)
        assertFalse(f.veryLow)
        assertEquals(listOf(188f, 413f, 212f, 437f), inPt(f.crosshair))
        assertEquals(listOf(164f, 389f, 236f, 461f), inPt(f.clear))
        assertEquals(listOf(8f, 32f, 392f, 381f), inPt(f.controls))
        assertEquals(listOf(8f, 469f, 392f, 802f), inPt(f.panelArea))
    }

    @Test
    fun aPhoneInLandscapeIsWideWithAColumnOnEachSide() {
        val f = frame(850, 400)
        assertEquals(ChromeKind.WIDE, f.kind)
        assertEquals(listOf(8f, 32f, 352f, 392f), inPt(f.controls))
        assertEquals(listOf(469f, 32f, 794f, 392f), inPt(f.panelArea))
    }

    @Test
    fun aWidePortraitWindowIsWide() {
        val f = frame(820, 1180)
        assertEquals(ChromeKind.WIDE, f.kind)
        assertEquals(listOf(8f, 32f, 352f, 1124f), inPt(f.controls))
        assertEquals(listOf(468f, 32f, 812f, 1124f), inPt(f.panelArea))
    }

    @Test
    fun compactNeedsANarrowWindowTallerThanWide() {
        assertEquals(ChromeKind.COMPACT, frame(599, 800).kind)
        assertEquals(ChromeKind.WIDE, frame(600, 800).kind)
        assertEquals(ChromeKind.WIDE, frame(500, 500).kind)
        assertEquals(ChromeKind.COMPACT, frame(320, 568).kind)
        assertEquals(ChromeKind.WIDE, frame(568, 320).kind)
    }

    @Test
    fun aWindowLowerThan400PtIsVeryLowAndItsFixedElementsMayComeCloserToTheCrosshair() {
        assertTrue(frame(850, 320).veryLow)
        assertFalse(frame(850, 400).veryLow)
        val f = frame(568, 320)
        assertEquals(240f, f.controls.right / pt)
        // Up to the margin from the crosshair's own box (272 pt), not from its clear box.
        assertEquals(264f, f.fixedRight / pt)
        val g = frame(850, 400)
        assertEquals(g.controls.right, g.fixedRight)
    }

    @Test
    fun inEveryWindowTheColumnsStayInsideTheSafeAreaAndAMarginAwayFromTheClearBox() {
        for ((w, h) in windows) {
            val f = frame(w, h)
            val m = f.margin
            val name = "$w × $h"
            assertTrue("$name: controls inside the safe area", f.controls.left >= f.safe.left + m && f.controls.top >= f.safe.top + m)
            assertTrue("$name: controls inside the safe area", f.controls.right <= f.safe.right - m)
            assertTrue(
                "$name: panel area inside the safe area",
                f.panelArea.right <= f.safe.right - m && f.panelArea.bottom <= f.safe.bottom
            )
            if (f.kind == ChromeKind.COMPACT) {
                assertTrue("$name: controls above the clear box", f.controls.bottom <= f.clear.top - m)
                assertTrue("$name: panel area below the clear box", f.panelArea.top >= f.clear.bottom + m)
            } else {
                assertTrue("$name: controls left of the clear box", f.controls.right <= f.clear.left - m)
                assertTrue("$name: panel area right of the clear box", f.panelArea.left >= f.clear.right + m)
                assertTrue("$name: columns at most 344 pt", f.controls.width <= f.px(344f) && f.panelArea.width <= f.px(344f))
                assertTrue("$name: fixed elements clear of the crosshair", f.fixedRight <= f.crosshair.left - m)
            }
        }
    }

    @Test
    fun theCrosshairBoxIsCentredAsTheMapCentresIt() {
        val f = ChromeFrame(801, 1701, IntRect(0, 0, 801, 1701), 2f)
        // Alignment.Center: (801 - 48) / 2 = 376.5, rounded half up.
        assertEquals(IntRect(377, 827, 425, 875), f.crosshair)
    }

    @Test
    fun everythingFitsAtItsNaturalHeightWhenThereIsRoom() {
        assertEquals(Allotment(100, 100, 100), allocate(400, 10, 100, 100, 100, 72, 36))
        assertEquals(Allotment(null, 100, null), allocate(110, 10, null, 100, null, 72, 36))
    }

    @Test
    fun theDebugLinesGiveWayFirst() {
        assertEquals(Allotment(100, 100, 70), allocate(300, 10, 100, 100, 100, 72, 36))
    }

    @Test
    fun thenTheTopCardScrolls() {
        assertEquals(Allotment(100, 84, 36), allocate(250, 10, 100, 100, 100, 72, 36))
    }

    @Test
    fun thenTheStatusCardScrolls() {
        assertEquals(Allotment(82, 72, 36), allocate(220, 10, 100, 100, 100, 72, 36))
    }

    @Test
    fun thenTheTopCardHides() {
        assertEquals(Allotment(100, null, 36), allocate(180, 10, 100, 100, 100, 72, 36))
        assertEquals(Allotment(74, null, 36), allocate(130, 10, 100, 100, 100, 72, 36))
    }

    @Test
    fun thenTheStatusCardHidesAndLastTheDebugBox() {
        assertEquals(Allotment(null, null, 36), allocate(100, 10, 100, 100, 100, 72, 36))
        assertEquals(Allotment(null, null, null), allocate(30, 10, 100, 100, 100, 72, 36))
    }

    @Test
    fun theTopCardAloneScrollsThenHides() {
        assertEquals(Allotment(null, 90, null), allocate(100, 10, null, 200, null, 72, 36))
        assertEquals(Allotment(null, null, null), allocate(60, 10, null, 200, null, 72, 36))
    }

    @Test
    fun aCardShorterThanTheLeastHeightDoesNotScrollBelowItsOwnHeight() {
        assertEquals(Allotment(90, null, null), allocate(100, 10, 100, 50, null, 72, 36))
        assertEquals(Allotment(80, 50, null), allocate(150, 10, 200, 50, null, 72, 36))
    }

    @Test
    fun theAttributionCardOpenedByItsButtonScrollsButNeverHides() {
        // VIEW-11 and VIEW-13 (draft 0.13): it scrolls first, as any top card; then the status card hides in its place.
        assertEquals(Allotment(100, 84, 36), allocate(250, 10, 100, 100, 100, 72, 36, raised = true))
        assertEquals(Allotment(null, 100, 36), allocate(180, 10, 100, 100, 100, 72, 36, raised = true))
        assertEquals(Allotment(null, 74, 36), allocate(130, 10, 100, 100, 100, 72, 36, raised = true))
        // Then the debug box hides, and the card scrolls in what is left.
        assertEquals(Allotment(null, 50, null), allocate(60, 10, 100, 100, 100, 72, 36, raised = true))
    }

    @Test
    fun theTopCardIsTheHintUntilGotItElseTheExpandedAttributionCard() {
        assertEquals(TopCard.HINT, topCardOf(hintDismissed = false, overlayOn = false, expanded = true, raised = false))
        assertEquals(TopCard.ATTRIBUTION, topCardOf(hintDismissed = false, overlayOn = true, expanded = true, raised = false))
        assertEquals(TopCard.NONE, topCardOf(hintDismissed = false, overlayOn = true, expanded = false, raised = false))
        assertEquals(TopCard.ATTRIBUTION, topCardOf(hintDismissed = true, overlayOn = false, expanded = true, raised = false))
        assertEquals(TopCard.NONE, topCardOf(hintDismissed = true, overlayOn = false, expanded = false, raised = false))
        // Opened by its button, the card shows even before the hint.
        assertEquals(TopCard.ATTRIBUTION, topCardOf(hintDismissed = false, overlayOn = false, expanded = true, raised = true))
    }
}
