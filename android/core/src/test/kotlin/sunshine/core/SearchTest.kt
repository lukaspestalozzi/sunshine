package sunshine.core

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SearchTest {
    private val interlaken = LatLon(46.6863, 7.8632)

    /** One row of step 18's table as Photon's GeoJSON feature, read into maps (as package 17 reads it). */
    private fun feature(osm: String, lat: Double, lon: Double, vararg properties: Pair<String, Any?>): Map<String, Any?> {
        val props = LinkedHashMap<String, Any?>()
        props["osm_type"] = osm.substring(0, 1)
        props["osm_id"] = osm.substring(1).toLong()
        for ((k, v) in properties) props[k] = v
        return mapOf(
            "type" to "Feature",
            "geometry" to mapOf("type" to "Point", "coordinates" to listOf(lon, lat)),
            "properties" to props
        )
    }

    private fun rows(places: List<Place>): List<String> =
        places.map { "${it.title} | ${secondLine(it)} | ${distanceText(distanceM(interlaken, it.position))}" }

    // --- NETW-7 ------------------------------------------------------------------------------------------

    @Test
    fun theTextIsTrimmedCollapsedAndInLowerCase() {
        assertEquals("eiger", normalizeQuery(" Eiger  "))
        assertEquals("kleine scheidegg", normalizeQuery("  Kleine   Scheidegg "))
        assertEquals("grosse scheidegg", normalizeQuery("\tGROSSE \nScheidegg"))
        assertEquals("mürren", normalizeQuery("MÜRREN"))
        assertEquals("", normalizeQuery("   "))
    }

    @Test
    fun theBiasIsTheCentreRoundedHalfUpToATenth() {
        assertEquals(LatLon(46.7, 7.9), roundedBias(LatLon(46.6863, 7.8632)))
        assertEquals(LatLon(-41.3, -72.3), roundedBias(LatLon(-41.26, -72.34)))
        // Half up: towards the larger value, also below zero; the half of the value as written.
        assertEquals(LatLon(46.7, -41.2), roundedBias(LatLon(46.65, -41.25)))
        assertEquals(LatLon(-0.0 + 0.0, 0.1), roundedBias(LatLon(-0.04, 0.05)))
        assertEquals(LatLon(46.6, 8.0), roundedBias(LatLon(46.6, 7.95)))
    }

    @Test
    fun thePhotonAddressCarriesTextBiasAndLimitAndNoLanguage() {
        assertEquals(
            "https://photon.komoot.io/api/?q=eiger&lat=46.7&lon=7.9&limit=10",
            photonUrl(" Eiger  ", roundedBias(interlaken))
        )
        assertEquals(
            "https://photon.komoot.io/api/?q=kleine%20scheidegg&lat=46.7&lon=7.9&limit=10",
            photonUrl("kleine scheidegg", LatLon(46.7, 7.9))
        )
        assertEquals(
            "https://photon.komoot.io/api/?q=osorno&lat=-41.3&lon=-72.3&limit=10",
            photonUrl("osorno", roundedBias(LatLon(-41.26, -72.34)))
        )
        assertEquals(
            "https://photon.komoot.io/api/?q=m%C3%BCrren%20%26%20co%3F%2B&lat=46.6&lon=8.0&limit=10",
            photonUrl("Mürren & co?+", LatLon(46.6, 8.0))
        )
        assertFalse(photonUrl("eiger", LatLon(46.7, 7.9)).contains("lang"))
    }

    // --- FIND-4: titles, second lines, distances ---------------------------------------------------

    @Test
    fun anEntryShowsItsTitleSecondLineAndDistance() {
        val places = placesOf(
            listOf(
                feature(
                    "N1", 46.57763, 8.00547, "osm_key" to "natural", "osm_value" to "peak", "name" to "Eiger",
                    "city" to "Grindelwald", "state" to "Bern", "countrycode" to "CH"
                )
            ),
            interlaken
        )
        assertEquals(listOf("Eiger | peak · Grindelwald, Bern, CH | 16 km"), rows(places))
        assertEquals("N1", places[0].key)
    }

    @Test
    fun withoutANameTheTitleIsStreetAndHouseNumberOrTheStreet() {
        val places = placesOf(
            listOf(
                feature(
                    "N11", 46.68377, 7.84393, "osm_key" to "building", "osm_value" to "yes", "type" to "house",
                    "street" to "Eigerstrasse", "housenumber" to "12", "city" to "Interlaken", "state" to "Bern", "countrycode" to "CH"
                ),
                feature(
                    "W12", 46.6242, 8.0414, "osm_key" to "highway", "osm_value" to "residential", "type" to "street",
                    "street" to "Dorfstrasse", "city" to "Grindelwald", "state" to "Bern", "countrycode" to "CH"
                )
            ),
            interlaken
        )
        assertEquals(listOf("Eigerstrasse 12", "Dorfstrasse"), places.map { it.title })
        assertEquals(listOf("address · Interlaken, Bern, CH", "street · Grindelwald, Bern, CH"), places.map { secondLine(it) })
    }

    @Test
    fun anEmptyOrBlankNameCountsAsNoName() {
        val places = placesOf(
            listOf(
                feature(
                    "W21",
                    46.6242,
                    8.0414,
                    "osm_key" to "highway",
                    "osm_value" to "residential",
                    "name" to "",
                    "street" to "Dorfstrasse",
                    "city" to "Grindelwald"
                ),
                feature("N22", 46.63, 8.05, "osm_key" to "natural", "osm_value" to "peak", "name" to "  ", "city" to "Grindelwald")
            ),
            interlaken
        )
        assertEquals(listOf("Dorfstrasse"), places.map { it.title })
        assertEquals("street · Grindelwald", secondLine(places[0]))
    }

    @Test
    fun theKindIsOsmValueWithSpacesOrOsmKeyForYes() {
        val places = placesOf(
            listOf(
                feature(
                    "N31", 46.61, 7.9, "osm_key" to "tourism", "osm_value" to "alpine_hut", "name" to "Berghaus Alpenrose",
                    "city" to "Wilderswil", "state" to "Bern", "countrycode" to "CH"
                ),
                feature(
                    "W32", 46.6242, 8.0414, "osm_key" to "building", "osm_value" to "yes", "name" to "Kirche Grindelwald",
                    "city" to "Grindelwald", "state" to "Bern", "countrycode" to "CH"
                ),
                feature(
                    "N33", 46.6863, 7.8632, "osm_key" to "tourism", "osm_value" to "hotel", "name" to "Hotel Eiger", "street" to "Höheweg",
                    "housenumber" to "5", "city" to "Interlaken", "state" to "Bern", "countrycode" to "CH"
                )
            ),
            interlaken
        )
        assertEquals(
            listOf(
                "Berghaus Alpenrose · alpine hut · Wilderswil, Bern, CH",
                "Kirche Grindelwald · building · Grindelwald, Bern, CH",
                "Hotel Eiger · hotel · Interlaken, Bern, CH"
            ),
            places.map { "${it.title} · ${secondLine(it)}" }
        )
    }

    @Test
    fun aNamedStreetIsAStreet() {
        // FIND-4: `street` for a street; Photon's `type` names it (a reading, GEN-6).
        val p = resultsOf(
            listOf(
                feature(
                    "W2",
                    46.68377,
                    7.84393,
                    "osm_key" to "highway",
                    "osm_value" to "residential",
                    "type" to "street",
                    "name" to "Eigerstrasse"
                )
            )
        )
        assertEquals("street", p.single().kind)
        val q = resultsOf(
            listOf(
                feature(
                    "W2",
                    46.68377,
                    7.84393,
                    "osm_key" to "highway",
                    "osm_value" to "residential",
                    "name" to "Eigerstrasse"
                )
            )
        )
        assertEquals("residential", q.single().kind)
    }

    @Test
    fun thePlaceIsTheCityElseTheCountyAndMissingPartsAreLeftOut() {
        val places = placesOf(
            listOf(
                feature(
                    "N41", 46.57763, 8.00547, "osm_key" to "natural", "osm_value" to "peak", "name" to "Eiger", "city" to "Grindelwald",
                    "county" to "Interlaken-Oberhasli", "state" to "Bern", "countrycode" to "CH"
                ),
                feature(
                    "N42", 46.5585, 7.9973, "osm_key" to "natural", "osm_value" to "peak", "name" to "Mönch",
                    "county" to "Interlaken-Oberhasli", "state" to "Bern", "countrycode" to "CH"
                ),
                feature(
                    "N43",
                    46.5367,
                    7.9626,
                    "osm_key" to "natural",
                    "osm_value" to "peak",
                    "name" to "Jungfrau",
                    "state" to "Bern",
                    "countrycode" to "CH"
                ),
                feature(
                    "N44",
                    46.5933,
                    8.0733,
                    "osm_key" to "natural",
                    "osm_value" to "peak",
                    "name" to "Mittellegi",
                    "city" to "Grindelwald",
                    "countrycode" to "CH"
                ),
                feature(
                    "N45",
                    46.638,
                    8.115,
                    "osm_key" to "natural",
                    "osm_value" to "peak",
                    "name" to "Wetterhorn",
                    "city" to "Grindelwald",
                    "state" to "Bern"
                ),
                feature("N46", 46.685, 8.053, "osm_key" to "natural", "osm_value" to "peak", "name" to "Schwarzhorn")
            ),
            interlaken
        )
        assertEquals(
            listOf(
                "peak · Grindelwald, Bern, CH",
                "peak · Interlaken-Oberhasli, Bern, CH",
                "peak · Bern, CH",
                "peak · Grindelwald, CH",
                "peak · Grindelwald, Bern",
                "peak"
            ),
            places.map { secondLine(it) }
        )
    }

    @Test
    fun distancesInTensOfMetresTenthsOfAKilometreOrKilometres() {
        // The scenarios' positions from Interlaken (EARTH-6), then the edges of each form.
        fun from(lat: Double) = distanceText(distanceM(interlaken, LatLon(lat, 7.8632)))
        assertEquals("170 m", from(46.68783))
        assertEquals("1.5 km", distanceText(distanceM(interlaken, LatLon(46.68377, 7.84393))))
        assertEquals("16 km", distanceText(distanceM(interlaken, LatLon(46.57763, 8.00547))))
        assertEquals("990 m", from(46.69524))
        assertEquals("1.0 km", from(46.69526))
        assertEquals("9.9 km", from(46.7757))
        assertEquals("10 km", from(46.7759))
        assertEquals("0 m", distanceText(0.0))
        assertEquals("0 m", distanceText(4.9))
        assertEquals("10 m", distanceText(5.0))
        assertEquals("990 m", distanceText(994.9))
        assertEquals("1.0 km", distanceText(995.0))
        assertEquals("1.0 km", distanceText(1_049.9))
        assertEquals("1.1 km", distanceText(1_050.0))
        assertEquals("9.9 km", distanceText(9_949.9))
        assertEquals("10 km", distanceText(9_950.0))
        assertEquals("10 km", distanceText(10_499.9))
        assertEquals("11 km", distanceText(10_500.0))
        assertEquals("1234 km", distanceText(1_234_400.0))
    }

    // --- FIND-4: dropped and merged entries --------------------------------------------------------

    @Test
    fun resultsWithoutNameOrStreetOrBeyondTheLimitAreDropped() {
        val places = placesOf(
            listOf(
                feature(
                    "N61",
                    46.6242,
                    8.0414,
                    "osm_key" to "building",
                    "osm_value" to "yes",
                    "housenumber" to "7",
                    "city" to "Grindelwald"
                ),
                feature("N1", 46.57763, 8.00547, "osm_key" to "natural", "osm_value" to "peak", "name" to "Eiger", "city" to "Grindelwald"),
                feature("N62", 85.06, 8.0, "osm_key" to "place", "osm_value" to "locality", "name" to "Far north"),
                feature("N63", -85.06, 8.0, "osm_key" to "place", "osm_value" to "locality", "name" to "Far south"),
                feature("N64", 85.05, 8.0, "osm_key" to "place", "osm_value" to "locality", "name" to "Near the limit")
            ),
            interlaken
        )
        assertEquals(listOf("Eiger", "Near the limit"), places.map { it.title })
        assertTrue(placesOf(listOf(feature("N61", 46.6242, 8.0414, "housenumber" to "7")), interlaken).isEmpty())
        // A feature without a position is no result.
        assertTrue(resultsOf(listOf(mapOf("type" to "Feature", "properties" to mapOf("name" to "X")))).isEmpty())
    }

    @Test
    fun twoEntriesOfTheSameNameWithin300MetresAreOneAndTheFirstIsKept() {
        val murren = LatLon(46.559, 7.892)
        val near = placesOf(
            listOf(
                feature("N71", 46.559, 7.892, "osm_key" to "place", "osm_value" to "village", "name" to "Mürren"),
                feature("N72", 46.56035, 7.892, "osm_key" to "railway", "osm_value" to "station", "name" to "MURREN")
            ),
            murren
        )
        assertEquals(listOf("Mürren · village"), near.map { "${it.title} · ${secondLine(it)}" })
        val apart = placesOf(
            listOf(
                feature("N71", 46.559, 7.892, "osm_key" to "place", "osm_value" to "village", "name" to "Mürren"),
                feature("N73", 46.5644, 7.892, "osm_key" to "railway", "osm_value" to "station", "name" to "MURREN")
            ),
            murren
        )
        assertEquals(listOf("Mürren · village", "MURREN · station"), apart.map { "${it.title} · ${secondLine(it)}" })
        // The edge: within 300 m they merge, beyond it they do not.
        val a = Place("N1", "Same", "peak", null, null, null, LatLon(46.0, 8.0), null)
        val inside = a.copy(key = "N2", position = destination(a.position, 0.0, 299.9))
        val outside = a.copy(key = "N3", position = destination(a.position, 0.0, 300.1))
        assertEquals(listOf("N1"), mergeSameNames(listOf(a, inside)).map { it.key })
        assertEquals(listOf("N1", "N3"), mergeSameNames(listOf(a, outside)).map { it.key })
        // Another name at the same position stays.
        assertEquals(2, mergeSameNames(listOf(a, a.copy(key = "N4", title = "Other"))).size)
    }

    @Test
    fun anAnswerKeepsPhotonsOrder() {
        val places = placesOf(
            listOf(
                feature("N1", 46.57763, 8.00547, "osm_key" to "natural", "osm_value" to "peak", "name" to "Eiger"),
                feature("N51", 46.68783, 7.8632, "osm_key" to "tourism", "osm_value" to "guest_house", "name" to "Eiger Guesthouse")
            ),
            interlaken
        )
        assertEquals(listOf("Eiger | peak | 16 km", "Eiger Guesthouse | guest house | 170 m"), rows(places))
    }

    @Test
    fun keysExtentsAndNumbersOfAnyType() {
        val places = resultsOf(
            listOf(
                feature(
                    "R1",
                    46.7,
                    8.0,
                    "osm_key" to "boundary",
                    "osm_value" to "administrative",
                    "name" to "Wide area",
                    "extent" to listOf(7.45, 46.75, 8.55, 46.65)
                ),
                mapOf(
                    "geometry" to mapOf("coordinates" to listOf(8, 46)),
                    "properties" to mapOf("osm_type" to "W", "osm_id" to 12.0, "name" to "Ints", "extent" to listOf(7, 46, 9, 47))
                )
            )
        )
        assertEquals(listOf("R1", "W12"), places.map { it.key })
        assertArrayEquals(doubleArrayOf(7.45, 46.65, 8.55, 46.75), places[0].extent!!, 0.0)
        assertArrayEquals(doubleArrayOf(7.0, 46.0, 9.0, 47.0), places[1].extent!!, 0.0)
        assertEquals(LatLon(46.0, 8.0), places[1].position)
        assertNull(places[1].region)
    }

    @Test
    fun anEntryForTypedCoordinates() {
        val p = coordinatesPlace(parseCoords("2'632'479, 1'170'652")!!)
        assertEquals("2'632'479, 1'170'652", p.title)
        assertEquals("coordinates", secondLine(p))
        assertNull(p.extent)
    }

    // --- FIND-5: folding and matching -------------------------------------------------------------

    @Test
    fun foldingIgnoresCaseAndAccents() {
        assertEquals("murren", foldTitle("Mürren"))
        assertEquals("murren", foldTitle("MURREN"))
        assertEquals("bluemlisalphutte", foldTitle("Blüemlisalphütte"))
        assertEquals("saint luc vs", foldTitle("Saint-Luc (VS)"))
        assertEquals("grosser mythen", foldTitle("Großer  Mythen"))
        assertEquals("oeschinensee", foldTitle("Œschinensee"))
        assertEquals("tromso", foldTitle("Tromsø"))
        assertEquals("lodz", foldTitle("Łódź"))
        assertEquals("zurich hb", foldTitle("Zürich HB"))
        assertEquals("", foldTitle(" - "))
    }

    @Test
    fun aSavedPlaceMatchesWhenEveryTypedWordStartsAWordOfItsTitle() {
        val kleine = foldTitle("Kleine Scheidegg")
        val grosse = foldTitle("Grosse Scheidegg")
        assertTrue(matchesSaved(kleine, "sch kl"))
        assertFalse(matchesSaved(grosse, "sch kl"))
        assertTrue(matchesSaved(kleine, "scheidegg"))
        assertTrue(matchesSaved(grosse, "scheidegg"))
        assertFalse(matchesSaved(kleine, "eidegg"))
        assertFalse(matchesSaved(kleine, "kleine gr"))
        assertFalse(matchesSaved(grosse, "kleine gr"))
        assertTrue(matchesSaved(kleine, "  KLEINE   scheidegg "))
        assertFalse(matchesSaved(kleine, ""))
        assertFalse(matchesSaved(kleine, " - "))
        assertTrue(matchesSaved(foldTitle("Saint-Luc"), "luc"))
    }

    @Test
    fun aSavedPlaceMatchesIgnoringCaseAndAccents() {
        val murren = foldTitle("Mürren")
        val murten = foldTitle("Murten")
        assertTrue(matchesSaved(murren, "MUR"))
        assertTrue(matchesSaved(murten, "MUR"))
        assertFalse(matchesSaved(murren, "mürt"))
        assertTrue(matchesSaved(murten, "mürt"))
        assertTrue(matchesSaved(murren, "MÜRREN"))
    }

    @Test
    fun theNearestMatchesComeFirstAtMostTen() {
        val titles = listOf("Eiger", "Eigerstrasse", "Mönch", "Eiger Guesthouse").map { foldTitle(it) }
        val positions = listOf(LatLon(46.57763, 8.00547), LatLon(46.68377, 7.84393), LatLon(46.5585, 7.9973), LatLon(46.68783, 7.8632))
        assertArrayEquals(intArrayOf(3, 1, 0), nearestMatches(titles, positions, "eig", interlaken))
        assertArrayEquals(intArrayOf(3, 1), nearestMatches(titles, positions, "eig", interlaken, limit = 2))
        assertArrayEquals(intArrayOf(), nearestMatches(titles, positions, "", interlaken))
        val many = List(25) { "Generated place $it" }.map { foldTitle(it) }
        val spots = List(25) { LatLon(46.0 + it * 0.01, 8.0) }
        assertArrayEquals(IntArray(10) { 24 - it }, nearestMatches(many, spots, "generated", LatLon(47.0, 8.0)))
        // Equal distances keep the places' order.
        val same = List(12) { LatLon(46.0, 8.0) }
        assertArrayEquals(IntArray(10) { it }, nearestMatches(List(12) { "x" }, same, "x", interlaken))
    }

    @Test
    fun twentyThousandSavedPlacesMatchWithinTheBudget() {
        // BUDGET-4: saved places matching a changed text, with 20 000 saved places, ≤ 50 ms (device).
        // The titles are folded once, when the places are read (design D4.6); the matching and the
        // order by distance are measured.
        val words = listOf("alp", "berg", "see", "horn", "matt", "egg", "wald", "bach", "fluh", "stock", "Hütte", "Sankt-Moritz")
        val titles = List(20_000) { i -> foldTitle("${words[i % words.size]}${i % 97} ${words[(i / 7) % words.size]} Generated place $i") }
        val positions = List(20_000) { i -> LatLon(45.0 + (i % 200) * 0.02, 6.0 + (i / 200) * 0.05) }
        val typed = listOf("generated", "gen pla", "hutte", "berg1 see", "s", "zzz", "generated place 1999")
        repeat(20) { for (t in typed) nearestMatches(titles, positions, t, interlaken) }
        var worst = 0.0
        for (t in typed) {
            val times = (1..5).map {
                val start = System.nanoTime()
                nearestMatches(titles, positions, t, interlaken)
                (System.nanoTime() - start) / 1e6
            }.sorted()
            worst = maxOf(worst, times[2])
        }
        println("BUDGET-4 saved places: worst median ${"%.2f".format(java.util.Locale.ROOT, worst)} ms for 20 000 places")
        assertTrue("matching 20 000 saved places took $worst ms", worst <= 50.0)
        assertEquals(10, nearestMatches(titles, positions, "generated", interlaken).size)
    }

    // --- FIND-7 -----------------------------------------------------------------------------------------

    private fun place(lat: Double, lon: Double, extent: DoubleArray? = null) =
        Place("N1", "X", "peak", null, null, null, LatLon(lat, lon), extent)

    @Test
    fun anEntryWithoutAnExtentKeepsTheCurrentZoomWithin13To17() {
        val eiger = place(46.57763, 8.00547)
        fun zoomFrom(z: Double) = resultCamera(eiger, Camera(interlaken, z), 400.0, 850.0)
        assertEquals(Camera(LatLon(46.57763, 8.00547), 14.0), zoomFrom(14.0))
        assertEquals(13.0, zoomFrom(10.0).zoom, 0.0)
        assertEquals(15.5, zoomFrom(15.5).zoom, 0.0)
        assertEquals(17.0, zoomFrom(17.0).zoom, 0.0)
    }

    @Test
    fun anEntryWhoseExtentFitsAtZoom13KeepsTheCurrentZoomWithin13To17() {
        // west, south, east, north (Photon's 8.0050, 46.5780, 8.0060, 46.5772).
        val eiger = place(46.57763, 8.00547, doubleArrayOf(8.005, 46.5772, 8.006, 46.578))
        assertEquals(13.0, resultCamera(eiger, Camera(interlaken, 12.0), 400.0, 850.0).zoom, 0.0)
        assertEquals(15.0, resultCamera(eiger, Camera(interlaken, 15.0), 400.0, 850.0).zoom, 0.0)
    }

    @Test
    fun anEntryWhoseExtentDoesNotFitAtZoom13GetsTheLargestZoomAtWhichItFits() {
        val wide = place(46.7, 8.0, doubleArrayOf(7.45, 46.65, 8.55, 46.75))
        val camera = resultCamera(wide, Camera(interlaken, 12.0), 400.0, 850.0)
        assertEquals(LatLon(46.7, 8.0), camera.center)
        // By hand: 1.1° across is 1.1 / 360 · 512 · 2^z pt; it fills 400 pt at 2^z = 400 · 360 / (1.1 · 512).
        val byHand = Math.log(400.0 * 360.0 / (1.1 * 512.0)) / Math.log(2.0)
        assertEquals(byHand, camera.zoom, 1e-9)
        assertEquals(8.0, camera.zoom, 0.01)
        // At that zoom the extent fills the width exactly; a little more zoom and it would not fit.
        val west = toWorld(LatLon(46.7, 7.45), camera.zoom)[0]
        val east = toWorld(LatLon(46.7, 8.55), camera.zoom)[0]
        assertEquals(400.0, east - west, 1e-6)
        // The iOS window of 402 pt (STEPS 4.1) gives 8.005: within the scenario's ±0.01.
        assertEquals(8.0, resultCamera(wide, Camera(interlaken, 12.0), 402.0, 874.0).zoom, 0.01)
    }

    @Test
    fun anExtentTallerThanWideIsFittedToTheHeight() {
        val tall = place(46.0, 8.0, doubleArrayOf(7.99, 45.0, 8.01, 47.0))
        val z = resultCamera(tall, Camera(interlaken, 12.0), 400.0, 850.0).zoom
        val north = toWorld(LatLon(47.0, 8.0), z)[1]
        val centre = toWorld(LatLon(46.0, 8.0), z)[1]
        val south = toWorld(LatLon(45.0, 8.0), z)[1]
        // The larger half (towards the north in Mercator) fills half the height.
        assertEquals(425.0, maxOf(centre - north, south - centre), 1e-6)
    }

    @Test
    fun anEntryWhoseExtentFitsAtNoZoomFrom5IsShownAtZoom5() {
        val earth = place(0.0, 0.0, doubleArrayOf(-180.0, -85.0, 180.0, 85.0))
        assertEquals(Camera(LatLon(0.0, 0.0), 5.0), resultCamera(earth, Camera(interlaken, 12.0), 400.0, 850.0))
    }

    @Test
    fun anExtentAcrossThe180thMeridianIsFittedAroundIt() {
        val fiji = place(-17.0, 179.0, doubleArrayOf(177.0, -19.0, -179.0, -15.0))
        val z = resultCamera(fiji, Camera(interlaken, 12.0), 400.0, 850.0).zoom
        // The farther side is 4° to the east of 179° (to 181° = −179°).
        val expected = Math.log(200.0 * 360.0 / (2.0 * 512.0)) / Math.log(2.0)
        assertEquals(expected, z, 1e-9)
    }
}
