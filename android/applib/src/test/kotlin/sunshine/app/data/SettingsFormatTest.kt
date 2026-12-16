package sunshine.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import sunshine.core.Camera
import sunshine.core.CoordFormat
import sunshine.core.LatLon

/** The stored format of the settings (STATE-4, CFG-1, design D4.6) and the texts of step 33 (STEPS 6.5). */
class SettingsFormatTest {
    private val defaults = StoredSettings()

    /** Settings with every value other than its default. */
    private val changed =
        StoredSettings(
            coordinates = CoordFormat.LV95,
            keepScreenOn = true,
            startAt = StartAt.ALPS_OVERVIEW,
            overlayOpacityPercent = 20,
            shadeResolution = ShadeResolution.CUSTOM,
            customResolution = Resolution(8, 30),
            browsedLimitMiB = 128,
            reuseSearches = ReuseSearches.HOUR_1,
            debug = DebugSwitches(timings = true, tiles = true, dayState = true, agreement = true),
            lastView = Camera(LatLon(46.6863, 7.8632), 12.0),
            detailsExpanded = true,
            hintDismissed = true
        )

    /** One value of each setting other than the default, as step 33 writes it, with what it reads as. */
    private val oneRowEach: List<Pair<Pair<String, String>, (StoredSettings) -> StoredSettings>> =
        listOf(
            ("Coordinates" to "Degrees, minutes, seconds") to { s -> s.copy(coordinates = CoordFormat.DMS) },
            ("Keep screen on" to "on") to { s -> s.copy(keepScreenOn = true) },
            ("Start at" to "My location") to { s -> s.copy(startAt = StartAt.MY_LOCATION) },
            ("Overlay opacity" to "90 %") to { s -> s.copy(overlayOpacityPercent = 90) },
            ("Shade resolution" to "Fast") to { s -> s.copy(shadeResolution = ShadeResolution.FAST) },
            ("Sun & shade cell" to "6 pt") to { s -> s.copy(customResolution = s.customResolution.copy(cellPt = 6)) },
            ("Sun & shade step" to "15 min") to { s -> s.copy(customResolution = s.customResolution.copy(stepMinutes = 15)) },
            ("Browsed tiles limit" to "2048 MiB") to { s -> s.copy(browsedLimitMiB = 2048) },
            ("Reuse searches for" to "7 days") to { s -> s.copy(reuseSearches = ReuseSearches.DAYS_7) },
            ("Timings" to "on") to { s -> s.copy(debug = s.debug.copy(timings = true)) },
            ("Tiles" to "on") to { s -> s.copy(debug = s.debug.copy(tiles = true)) },
            ("Day state" to "on") to { s -> s.copy(debug = s.debug.copy(dayState = true)) },
            ("Agreement check" to "on") to { s -> s.copy(debug = s.debug.copy(agreement = true)) },
            ("Last view" to "46.6863° N, 7.8632° E at map zoom 14") to { s -> s.copy(lastView = Camera(LatLon(46.6863, 7.8632), 14.0)) },
            ("Details" to "expanded") to { s -> s.copy(detailsExpanded = true) },
            ("First-run hint" to "dismissed") to { s -> s.copy(hintDismissed = true) }
        )

    private fun read(rows: Map<String, String>, position: (String) -> Pair<Double, Double>? = { null }) =
        SettingsFormat.fromEntries(SettingsFormat.toEntries(rows, position))

    @Test
    fun anEmptyFileReadsAsTheDefaultsOfCfg1() {
        val read = SettingsFormat.fromEntries(emptyMap<String, Any>())
        assertEquals(defaults, read)
        assertEquals(CoordFormat.DECIMAL, read.coordinates)
        assertEquals(false, read.keepScreenOn)
        assertEquals(StartAt.LAST_VIEW, read.startAt)
        assertEquals(60, read.overlayOpacityPercent)
        assertEquals(ShadeResolution.NORMAL, read.shadeResolution)
        assertEquals(Resolution(2, 5), read.resolution)
        assertEquals(512, read.browsedLimitMiB)
        assertEquals(ReuseSearches.DAYS_30, read.reuseSearches)
        assertEquals(DebugSwitches(), read.debug)
        assertNull(read.lastView)
        assertEquals(false, read.detailsExpanded)
        assertEquals(false, read.hintDismissed)
    }

    @Test
    fun everyLabelIsAKeyAndEveryKeyHasALabel() {
        assertEquals(SettingsFormat.KEYS.toSet(), SettingsFormat.LABELS.values.toSet())
        assertEquals(SettingsFormat.KEYS.size, SettingsFormat.LABELS.size)
        assertEquals(SettingsFormat.LABELS.keys, oneRowEach.map { it.first.first }.toSet())
    }

    @Test
    fun everySettingRoundTripsThroughTheStoredEntries() {
        assertEquals(defaults, SettingsFormat.fromEntries(SettingsFormat.toEntries(defaults)))
        assertEquals(changed, SettingsFormat.fromEntries(SettingsFormat.toEntries(changed)))
        assertEquals(SettingsFormat.KEYS, SettingsFormat.toEntries(changed).keys.toList())
    }

    @Test
    fun everySettingRoundTripsThroughTheTextsOfTheSettingsPage() {
        for (settings in listOf(defaults, changed)) {
            assertEquals(settings, read(SettingsFormat.texts(settings)))
        }
    }

    @Test
    fun everyValueOfEveryListRoundTrips() {
        for (format in CoordFormat.entries) assertRoundTrip(defaults.copy(coordinates = format))
        for (start in StartAt.entries) assertRoundTrip(defaults.copy(startAt = start))
        for (percent in SettingsFormat.OPACITIES) assertRoundTrip(defaults.copy(overlayOpacityPercent = percent))
        for (resolution in ShadeResolution.entries) assertRoundTrip(defaults.copy(shadeResolution = resolution))
        for (cell in SettingsFormat.CUSTOM_CELLS) assertRoundTrip(defaults.copy(customResolution = Resolution(cell, 5)))
        for (step in SettingsFormat.CUSTOM_STEPS) assertRoundTrip(defaults.copy(customResolution = Resolution(2, step)))
        for (limit in SettingsFormat.BROWSED_LIMITS) assertRoundTrip(defaults.copy(browsedLimitMiB = limit))
        for (reuse in ReuseSearches.entries) assertRoundTrip(defaults.copy(reuseSearches = reuse))
        assertRoundTrip(defaults.copy(lastView = Camera(LatLon(-33.8568, -151.2153), 5.5)))
        assertRoundTrip(defaults.copy(lastView = Camera(LatLon(85.0511287798, 180.0), 17.0)))
    }

    private fun assertRoundTrip(settings: StoredSettings) {
        assertEquals(settings, SettingsFormat.fromEntries(SettingsFormat.toEntries(settings)))
        assertEquals(settings, read(SettingsFormat.texts(settings)))
    }

    @Test
    fun eachRowOfStep33SetsItsSettingAndNoOther() {
        for ((row, expected) in oneRowEach) {
            assertEquals(row.first, expected(defaults), read(mapOf(row)))
        }
    }

    @Test
    fun theChoicesAreTheOptionsOfCfg1InOrder() {
        assertEquals(
            listOf("Decimal", "Degrees, minutes, seconds", "Swiss grid LV95"),
            SettingsFormat.CHOICES.getValue("Coordinates")
        )
        assertEquals(listOf("Last view", "My location", "Alps overview"), SettingsFormat.CHOICES.getValue("Start at"))
        assertEquals(listOf("Fast", "Normal", "Detailed", "Custom"), SettingsFormat.CHOICES.getValue("Shade resolution"))
        assertEquals(
            listOf("128 MiB", "256 MiB", "512 MiB", "1024 MiB", "2048 MiB"),
            SettingsFormat.CHOICES.getValue("Browsed tiles limit")
        )
        assertEquals(
            listOf("1 hour", "1 day", "7 days", "30 days", "365 days"),
            SettingsFormat.CHOICES.getValue("Reuse searches for")
        )
        assertEquals((20..90 step 10).toList(), SettingsFormat.OPACITIES)
        assertEquals((1..8).toList(), SettingsFormat.CUSTOM_CELLS)
        assertEquals(listOf(5, 10, 15, 20, 30), SettingsFormat.CUSTOM_STEPS)
    }

    @Test
    fun aDamagedValueFallsBackAloneAndTheOthersStay() {
        // STATE-4: each damaged value of [changed] in turn, with every other value kept.
        val good = SettingsFormat.toEntries(changed)
        val damages: List<Pair<String, Any>> =
            listOf(
                SettingsFormat.COORDINATES to "furlongs",
                SettingsFormat.COORDINATES to 7,
                SettingsFormat.KEEP_SCREEN_ON to "yes",
                SettingsFormat.START_AT to true,
                SettingsFormat.OVERLAY_OPACITY to 65,
                SettingsFormat.OVERLAY_OPACITY to "unreadable",
                SettingsFormat.SHADE_RESOLUTION to "ultra",
                SettingsFormat.CUSTOM_CELL to 9,
                SettingsFormat.CUSTOM_CELL to 0,
                SettingsFormat.CUSTOM_STEP to 7,
                SettingsFormat.BROWSED_LIMIT to 100,
                SettingsFormat.BROWSED_LIMIT to 512L,
                SettingsFormat.REUSE_SEARCHES to 2,
                SettingsFormat.DEBUG_TIMINGS to 1,
                SettingsFormat.DEBUG_TILES to "on",
                SettingsFormat.DEBUG_DAY_STATE to 1.5f,
                SettingsFormat.DEBUG_AGREEMENT to "unreadable",
                SettingsFormat.LAST_VIEW to "46.6863,7.8632,25.0",
                SettingsFormat.LAST_VIEW to "46.6863,7.8632",
                SettingsFormat.LAST_VIEW to "north,east,12",
                SettingsFormat.LAST_VIEW to 0,
                SettingsFormat.DETAILS_EXPANDED to "expanded",
                SettingsFormat.HINT_DISMISSED to 0
            )
        for ((key, bad) in damages) {
            val read = SettingsFormat.fromEntries(good + (key to bad))
            val expected = SettingsFormat.fromEntries(good - key)
            assertEquals("$key = $bad", expected, read)
            assertEquals("$key = $bad: one value fell back", 1, differences(changed, read))
        }
    }

    /** The number of stored entries in which two values of the settings differ. */
    private fun differences(a: StoredSettings, b: StoredSettings): Int = SettingsFormat.changedEntries(a, b).size

    @Test
    fun aMissingValueFallsBackAlone() {
        val good = SettingsFormat.toEntries(changed)
        for (key in SettingsFormat.KEYS) {
            val read = SettingsFormat.fromEntries(good - key)
            assertEquals(key, 1, differences(changed, read))
        }
    }

    @Test
    fun aValueTheSettingDoesNotAllowIsStoredAsWrittenAndReadsAsTheDefault() {
        val entries = SettingsFormat.toEntries(mapOf("Coordinates" to "Furlongs", "Overlay opacity" to "65 %"))
        assertEquals("Furlongs", entries[SettingsFormat.COORDINATES])
        assertEquals(65, entries[SettingsFormat.OVERLAY_OPACITY])
        assertEquals(defaults, SettingsFormat.fromEntries(entries))
        val alone = read(mapOf("Coordinates" to "Furlongs", "Keep screen on" to "on"))
        assertEquals(defaults.copy(keepScreenOn = true), alone)
    }

    @Test
    fun unreadableStoresAValueOfAnotherType() {
        for (label in SettingsFormat.LABELS.keys) {
            val entries = SettingsFormat.toEntries(mapOf(label to SettingsFormat.UNREADABLE))
            val key = SettingsFormat.LABELS.getValue(label)
            val stored = entries.getValue(key)
            val usual = SettingsFormat.toEntries(changed).getValue(key)
            assertTrue("$label: ${stored::class} is not ${usual::class}", stored::class != usual::class)
            assertEquals(label, defaults, SettingsFormat.fromEntries(entries))
        }
    }

    @Test
    fun aLastViewAtAZoomTheMapDoesNotHaveIsNone() {
        // The website's decision 35: the app then starts at the Alps overview (VIEW-9).
        assertNull(read(mapOf("Last view" to "46.6863° N, 7.8632° E at map zoom 25")).lastView)
        assertNull(read(mapOf("Last view" to "46.6863° N, 7.8632° E at map zoom 4")).lastView)
        assertNull(read(mapOf("Last view" to "86° N, 7.8632° E at map zoom 12")).lastView)
        assertEquals(
            Camera(LatLon(46.6863, 7.8632), 5.0),
            read(mapOf("Last view" to "46.6863° N, 7.8632° E at map zoom 5")).lastView
        )
        assertEquals(
            Camera(LatLon(-46.5, -7.25), 17.0),
            read(mapOf("Last view" to "46.5° S, 7.25° W at map zoom 17")).lastView
        )
    }

    @Test
    fun aLastViewAtANamedPlaceTakesItsPositionFromTheCaller() {
        val places = mapOf("Interlaken" to (46.6863 to 7.8632))
        assertEquals(
            Camera(LatLon(46.6863, 7.8632), 12.0),
            read(mapOf("Last view" to "Interlaken at map zoom 12")) { places[it] }.lastView
        )
        assertEquals("Atlantis at map zoom 12", SettingsFormat.toEntries(mapOf("Last view" to "Atlantis at map zoom 12"))["last_view"])
        assertNull(read(mapOf("Last view" to "Atlantis at map zoom 12")) { places[it] }.lastView)
    }

    @Test
    fun aLastViewIsWrittenAsStep33WritesIt() {
        assertEquals("46.6863° N, 7.8632° E at map zoom 12", SettingsFormat.lastViewText(Camera(LatLon(46.6863, 7.8632), 12.0)))
        assertEquals("0.00001° S, 120.5° W at map zoom 13.25", SettingsFormat.lastViewText(Camera(LatLon(-0.00001, -120.5), 13.25)))
    }

    @Test
    fun anUnknownLabelFails() {
        try {
            SettingsFormat.toEntries(mapOf("Units" to "metric"))
            fail("the label Units is no setting")
        } catch (e: IllegalArgumentException) {
            assertTrue(e.message!!, e.message!!.contains("\"Units\""))
        }
    }

    @Test
    fun theChangedEntriesAreThoseThatDiffer() {
        assertEquals(emptyMap<String, Any?>(), SettingsFormat.changedEntries(changed, changed))
        assertEquals(
            mapOf(SettingsFormat.KEEP_SCREEN_ON to true),
            SettingsFormat.changedEntries(defaults, defaults.copy(keepScreenOn = true))
        )
        assertEquals(
            mapOf(SettingsFormat.LAST_VIEW to null),
            SettingsFormat.changedEntries(defaults.copy(lastView = Camera(LatLon(1.0, 2.0), 9.0)), defaults)
        )
        assertEquals(SettingsFormat.KEYS, SettingsFormat.changedEntries(defaults, changed).keys.toList())
    }

    @Test
    fun theResolutionIsThatOfTheSettingOrTheCustomOne() {
        assertEquals(Resolution(4, 10), defaults.copy(shadeResolution = ShadeResolution.FAST).resolution)
        assertEquals(Resolution(2, 5), defaults.copy(shadeResolution = ShadeResolution.NORMAL).resolution)
        assertEquals(Resolution(1, 5), defaults.copy(shadeResolution = ShadeResolution.DETAILED).resolution)
        assertEquals(Resolution(8, 30), changed.resolution)
        assertEquals(Resolution(2, 5), changed.copy(shadeResolution = ShadeResolution.NORMAL).resolution)
    }
}
