package sunshine.harness.steps

import java.io.File
import java.util.Locale
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import org.json.JSONArray
import org.json.JSONObject
import sunshine.core.Bounds
import sunshine.core.LatLon
import sunshine.core.ViewArea
import sunshine.harness.device.NotYet
import sunshine.harness.geo.Mercator
import sunshine.harness.geo.NamedPositions
import sunshine.harness.geo.Position
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.Count
import sunshine.harness.run.InstantSpec
import sunshine.harness.run.Params
import sunshine.harness.run.RegionState
import sunshine.harness.run.Registry
import sunshine.harness.run.StepContext
import sunshine.harness.run.StoredWord
import sunshine.harness.run.Target
import sunshine.harness.run.Tolerance
import sunshine.harness.world.LoggedRequest
import sunshine.harness.world.Outcome
import sunshine.harness.world.Servers
import sunshine.harness.world.StorageCondition
import sunshine.harness.world.StoredFormats

/**
 * The steps of stored data (package 07; STEPS.md 6.5 and the JVM steps of 6.14): data in the
 * app's own formats before a launch (33 to 37, 257, 258; 4.5), the storage's conditions and faults
 * (38, 41), clearing the data and the cache (42, 43), and the checks of what the device's storage
 * holds (177 to 180, 248) and of a region's status (260).
 *
 * The settings are written through the app's own `SettingsFormat` (design D4.6). Kept tiles, saved
 * places and answers and offline regions are written in the layout that [StoredFormats] gives
 * (D4.6, D9 gap 6), which the app's `TileStore`, `Places` and `Regions` keep; a region's tiles are
 * the app's own list (`regionMapTiles`, `regionElevationTiles` of `sunshine.core`). What a tile
 * holds is what the world's server answers for it (4.1, 4.3, the answer rules given before). The
 * checks read the device's files and databases, never the app's memory, at idle, and never wait.
 */
fun storageSteps(r: Registry) = StorageSteps.register(r)

/**
 * Clearing the app's data as the platform does (step 42): the device's part implements it (the
 * JVM's `JvmFiles`; the emulator's, package 32, with `pm clear`'s effect in the process).
 */
interface DataClearing {
    /** The app's data are deleted, its background work cancelled, its permissions reset: a fresh install. */
    fun clearData()
}

private object StorageSteps {
    private const val MIB = 1024.0 * 1024.0

    fun register(r: Registry) {
        // 33 `the stored settings are:`: before the launch, through the app's SettingsFormat.
        r.step(33) {
            val rows = LinkedHashMap<String, String>()
            val header = table.firstOrNull() ?: fail("the step has no table")
            if (header != listOf("setting", "value")) fail("the table's columns are ${header.joinToString()}, expected setting, value")
            for (row in table.drop(1)) rows[row[0]] = row[1]
            storeSettings(this, rows)
        }

        // 34 `the stored settings cannot be read as a whole`: before the launch (STATE-4).
        r.step(34) {
            beforeLaunch(this, "the stored settings")
            val app = device.process.app
            // Every file of the app's preferences: the settings' and that of the last view, the
            // details' state and the hint's (SettingsFormat.FILES).
            for (name in AppFormat.settings().files) {
                app.deleteSharedPreferences(name)
                val file = File(app.dataDir, "shared_prefs/$name.xml")
                file.parentFile?.mkdirs()
                // Not XML: the platform's reader of the preferences cannot read the file.
                file.writeBytes(byteArrayOf(0x3C, 0x3F, 0x78, 0x00, 0x7F, 0x13) + "map><string name=\"".toByteArray())
            }
            world.storage.store("settings that cannot be read")
        }

        // 35 `the first-run hint has been dismissed`: as the row `First-run hint`, `dismissed` of step 33.
        r.step(35) { storeSettings(this, mapOf("First-run hint" to "dismissed")) }

        // 36 `the app has saved the answer to {text} for the rounded crosshair {n}, {n}, received {duration} ago, with these places:`
        r.step(36) {
            beforeLaunch(this, "a saved answer")
            val text = sent(param<String>(0))
            val receivedMs = world.clock.s.nowMs() - param<Long>(3)
            val features = table.drop(1).map { feature(table.first(), it) }
            val places = features.filter { !dropped(it) }.map { place(it) }.distinctBy { it.obj }
            val answer = StoredFormats.Answer(
                text,
                param<Double>(1),
                param<Double>(2),
                StoredFormats.featureCollection(features),
                places,
                receivedMs
            )
            StoredFormats.saveAnswers(device.process.app, listOf(answer))
            world.storage.store("the answer to `$text` with ${places.size} places")
        }

        // 37 `the device has stored the map/elevation tile {key}( as not published), received {duration} ago( with the header {text})`
        r.step(37) {
            beforeLaunch(this, "a kept tile")
            val kind = if (alt(0) == "map") StoredFormats.MAP else StoredFormats.ELEVATION
            val key = param<TileKeyH>(0)
            val notPublished = opt(0)
            val receivedMs = world.clock.s.nowMs() - param<Long>(1)
            var answer = answerFor(this, kind, key, notPublished)
            if (has(2)) {
                val header = param<String>(2)
                val name = header.substringBefore(':', "").trim()
                if (name.isEmpty()) fail("the header `$header` has no name")
                answer = StoredFormats.TileAnswer(answer.body, answer.headers + (name to header.substringAfter(':').trim()))
            }
            StoredFormats.writeTile(device.process.app, kind, key, answer, receivedMs)
            world.storage.store("the $kind tile ${key.z}/${key.x}/${key.y}${if (notPublished) " as not published" else ""}")
        }

        // 38 `the device's storage is low/full/sufficient`.
        r.step(38) {
            val files = device.files
            when (alt(0)) {
                "low" -> {
                    world.storage.condition = StorageCondition.LOW
                    run.appCode { files.low(true) }
                }

                "full" -> {
                    // Full is no lack of the platform's low condition on Android (STEPS.md 6.5: only iOS counts it as low).
                    world.storage.condition = StorageCondition.FULL
                    run.appCode {
                        files.low(false)
                        files.fill()
                    }
                }

                else -> {
                    world.storage.condition = StorageCondition.AVAILABLE
                    run.appCode { files.low(false) }
                }
            }
        }

        // 41 `removing {stored} fails`: the next removal of them fails (CFG-2), or leaves some (REG-7).
        r.step(41) { world.storage.failNextRemoval(param<StoredWord>(0)) }

        // 42 `the user clears the app's data`: while the app is closed; a fresh install.
        r.step(42) {
            if (device.process.running) fail("the app's data are cleared while the app is closed (STEPS.md 6.5), and the app is running")
            val clearing = device.files as? DataClearing ?: throw NotYet("clearing the app's data on the emulator", "32")
            run.appCode { clearing.clearData() }
        }

        // 43 `the app's cache is cleared`: by the system or the user (KEEP-1).
        r.step(43) { run.appCode { device.files.clearCache() } }

        // 257 `the device has stored the offline region of {position} at map zoom {zoom}, {region-state}`
        r.step(257) { storeRegion(this) }

        // 258 `the app has saved {n} generated places and {n} generated answers, the newest received {duration} ago`
        r.step(258) { storeGenerated(this) }

        // 177 `the device has( not) stored the map/elevation tile {key}( as not published)`
        r.step(177) { storedTile(this) }

        // 178 `the stored map/elevation tiles take {n} MiB( {tolerance})`: the sum of their data (KEEP-4).
        r.step(178) {
            val kind = if (alt(0) == "map") StoredFormats.MAP else StoredFormats.ELEVATION
            val expected = param<Double>(0)
            val bytes = StoredFormats.tileBytes(device.process.app, kind)
            val actual = bytes / MIB
            val tolerance = if (has(1)) param<Tolerance>(1) else null
            val allowed = when {
                tolerance == null -> 0.0
                tolerance.unit == "%" -> abs(expected) * tolerance.value / 100.0
                tolerance.unit.isEmpty() -> tolerance.value
                else -> fail("a tolerance in ${tolerance.unit} does not fit a size in MiB")
            }
            if (abs(actual - expected) > allowed + 1e-9) {
                val shown = String.format(Locale.ROOT, "%.4f", actual)
                val within = if (has(1)) " ${arg(1).text}" else ""
                fail("the stored ${alt(0)} tiles take $shown MiB ($bytes bytes), expected ${arg(0).text} MiB$within")
            }
        }

        // 179 `the app has saved {count} place/places( titled {text})`
        r.step(179) {
            val count = param<Count>(0)
            val title = if (has(1)) param<String>(1) else null
            val actual = StoredFormats.placeCount(device.process.app, title)
            if (!count.holds(actual)) fail("the app has saved $actual place(s)${title?.let { " titled `$it`" } ?: ""}, expected $count")
        }

        // 180 `the app has( not) saved an answer to {text}`: the text as NETW-7 sends it.
        r.step(180) {
            val not = opt(0)
            val text = sent(param<String>(0))
            val texts = StoredFormats.answerTexts(device.process.app)
            val saved = text in texts
            if (not && saved) fail("the app has saved an answer to `$text`, expected it not to")
            if (!not &&
                !saved
            ) {
                fail("the app has not saved an answer to `$text`, expected it to (saved: ${texts.take(10).joinToString { "`$it`" }})")
            }
        }

        // 248 `{count} stored map/elevation tile/tiles has/have been read( between {instant} and {instant})`
        r.step(248) {
            val count = param<Count>(0)
            val kind = if (alt(0) == "map") StoredFormats.MAP else StoredFormats.ELEVATION
            val range = if (has(1)) instantOf(this, 1)..instantOf(this, 2) else null
            val reads = world.storage.reads.filter { it.kind == kind && (range == null || it.atMs in range) }
            if (!count.holds(reads.size)) {
                val within = range?.let { " between ${arg(1).text} and ${arg(2).text}" } ?: ""
                val which = reads.take(10).joinToString { "${it.key.z}/${it.key.x}/${it.key.y} at ${it.atMs - world.clock.startMs} ms" }
                fail(
                    "${reads.size} stored ${alt(
                        0
                    )} tile(s) have been read$within${if (which.isEmpty()) "" else " ($which)"}, expected $count"
                )
            }
        }

        // 260 `the offline region {n} has the status {text}`
        r.step(260) { regionStatus(this) }
    }

    // --- settings ------------------------------------------------------------------------------------

    private fun beforeLaunch(c: StepContext, what: String) {
        if (c.device.process.running) c.fail("$what can be stored only while the app is not running (STEPS.md 4.5)")
    }

    private fun storeSettings(c: StepContext, rows: Map<String, String>) {
        beforeLaunch(c, "the settings")
        val format = AppFormat.settings()
        val names: (String) -> Pair<Double, Double>? = { name -> NamedPositions.byName[name]?.let { it.lat to it.lon } }
        val entries = format.toEntries(rows, names)
        format.commit(c.device.process.app, entries)?.let { c.fail("the preferences `$it` were not written") }
        c.world.storage.store("settings: ${rows.entries.joinToString { "${it.key} = ${it.value}" }}")
    }

    // --- places and answers ----------------------------------------------------------------------------

    /** The text as NETW-7 sends it: trimmed, its whitespace collapsed, in lower case. */
    fun sent(text: String): String = text.trim().replace(Regex("\\s+"), " ").lowercase(Locale.ROOT)

    /** One row of step 18's table as Photon's GeoJSON feature. */
    private fun feature(header: List<String>, row: List<String>): JSONObject {
        val cells = header.zip(row).toMap()
        val osm = cells["osm"]?.takeIf { it.isNotEmpty() } ?: throw Params.BadParameter("table", row.joinToString(" | "), "no `osm`")
        val m = Regex("([NWR])(\\d+)").matchEntire(osm) ?: throw Params.BadParameter("table", osm, "`osm` is N, W or R and an id")
        val lat = cells["lat"]?.toDoubleOrNull() ?: throw Params.BadParameter("table", row.joinToString(" | "), "no `lat`")
        val lon = cells["lon"]?.toDoubleOrNull() ?: throw Params.BadParameter("table", row.joinToString(" | "), "no `lon`")
        val properties = JSONObject()
            .put("osm_type", m.groupValues[1])
            .put("osm_id", m.groupValues[2].toLong())
        val names = mapOf("key" to "osm_key", "value" to "osm_value")
        for ((column, raw) in cells) {
            if (column in setOf("osm", "lat", "lon") || raw.isEmpty()) continue
            val value = when (raw) {
                "<empty>" -> ""
                "<blank>" -> "  "
                else -> raw
            }
            if (column == "extent") {
                properties.put("extent", JSONArray(value.split(',').map { it.trim().toDouble() }))
            } else {
                properties.put(names[column] ?: column, value)
            }
        }
        return JSONObject()
            .put("type", "Feature")
            .put("geometry", JSONObject().put("type", "Point").put("coordinates", JSONArray(listOf(lon, lat))))
            .put("properties", properties)
    }

    /** FIND-4: a result without a name or street, or beyond the map's latitude limit, is dropped. */
    private fun dropped(feature: JSONObject): Boolean {
        val p = feature.getJSONObject("properties")
        val lat = feature.getJSONObject("geometry").getJSONArray("coordinates").getDouble(1)
        val name = p.optString("name", "").trim()
        val street = p.optString("street", "").trim()
        return (name.isEmpty() && street.isEmpty()) || abs(lat) > Mercator.LAT_LIMIT
    }

    /** A saved place: its map object and its title (FIND-4: the name, else street and house number, else the street). */
    private fun place(feature: JSONObject): StoredFormats.Place {
        val p = feature.getJSONObject("properties")
        val name = p.optString("name", "").trim()
        val street = p.optString("street", "").trim()
        val number = p.optString("housenumber", "").trim()
        val title = when {
            name.isNotEmpty() -> p.getString("name")
            number.isNotEmpty() -> "$street $number"
            else -> street
        }
        return StoredFormats.Place("${p.getString("osm_type")}${p.getLong("osm_id")}", title, feature)
    }

    private fun storeGenerated(c: StepContext) {
        beforeLaunch(c, "generated places and answers")
        val places = whole(c, 0)
        val answers = whole(c, 1)
        val newestMs = c.world.clock.s.nowMs() - c.param<Long>(2)
        val generated = (1..places).map { i ->
            val properties = JSONObject()
                .put("osm_type", "N")
                .put("osm_id", GENERATED_ID + i)
                .put("osm_key", "place")
                .put("osm_value", "locality")
                .put("name", "Generated place $i")
            val feature = JSONObject()
                .put("type", "Feature")
                .put("geometry", JSONObject().put("type", "Point").put("coordinates", JSONArray(listOf(8.0, 46.0))))
                .put("properties", properties)
            StoredFormats.Place("N${GENERATED_ID + i}", "Generated place $i", feature) to newestMs - (places - i) * 1000L
        }
        val empty = StoredFormats.featureCollection(emptyList())
        val saved = (1..answers).map { i ->
            StoredFormats.Answer("generated $i", 46.8, 8.2, empty, emptyList(), newestMs - (answers - i) * 1000L)
        }
        StoredFormats.saveAnswers(c.device.process.app, saved, generated)
        c.world.storage.store("$places generated places and $answers generated answers")
    }

    private fun whole(c: StepContext, i: Int): Int {
        val n = c.param<Double>(i)
        if (n < 0 || n != floor(n)) c.fail("`${c.arg(i).text}` is not a whole number of at least 0")
        return n.toInt()
    }

    // --- kept tiles ------------------------------------------------------------------------------------

    /**
     * What the server answers for the tile at the launch (step 37: 4.1, 4.3, the answer rules given
     * before): the rules' plan for a request that is not logged; an answer that is not HTTP 200 or
     * 404 (held, refused, failed, an error status) gives the defaults of 4.1 instead, which is what
     * the tile held when it was received.
     */
    private fun answerFor(c: StepContext, kind: String, key: TileKeyH, notPublished: Boolean): StoredFormats.TileAnswer {
        val url = if (kind == StoredFormats.MAP) {
            "https://${Servers.MAP}/${key.z}/${key.x}/${key.y}.png"
        } else {
            "https://${Servers.ELEVATION}/${key.z}/${key.x}/${key.y}.webp"
        }
        val request = LoggedRequest(0, c.world.clock.s.nowMs(), url, "GET", emptyMap())
        val default = c.world.servers.defaultAnswer(request)
        if (notPublished) {
            return StoredFormats.TileAnswer(
                null,
                if (default.status ==
                    404
                ) {
                    default.headers
                } else {
                    Servers.headers("text/plain")
                }
            )
        }
        var planned = c.world.rules.plan(request, false).outcome
        if (planned == Outcome.Held) planned = c.world.rules.plan(request, true).outcome
        val answer = (planned as? Outcome.Answer)?.takeIf { it.status == 200 } ?: default
        if (answer.status != 200) {
            c.fail(
                "the server publishes no $kind tile ${key.z}/${key.x}/${key.y} (HTTP ${answer.status}), so it cannot be stored but as not published"
            )
        }
        return StoredFormats.TileAnswer(answer.body, answer.headers)
    }

    private fun storedTile(c: StepContext) {
        val kind = if (c.alt(0) == "map") StoredFormats.MAP else StoredFormats.ELEVATION
        val key = c.param<TileKeyH>(0)
        val not = c.opt(0)
        val asNotPublished = c.opt(1)
        val app = c.device.process.app
        val file = StoredFormats.tileFile(app, kind, key)
        val row = StoredFormats.tileRow(app, kind, key)
        val name = "the ${c.alt(0)} tile `${key.z}/${key.x}/${key.y}`"
        val actual = when {
            file.isFile -> "stored (${file.length()} bytes${if (row == null) ", without a row in the index" else ""})"
            row?.notPublished == true -> "stored as not published"
            row != null -> "in the index without its file"
            else -> "not stored"
        }
        val holds = if (asNotPublished) !file.isFile && row?.notPublished == true else file.isFile
        val expected = if (asNotPublished) "stored as not published" else "stored"
        if (not && holds) {
            val detail = if (asNotPublished) " as not published" else " (${file.length()} bytes)"
            c.fail("the device has stored $name$detail, expected it not to")
        }
        if (!not && !holds) c.fail("$name is $actual on the device, expected it $expected")
    }

    // --- offline regions -------------------------------------------------------------------------------

    private fun storeRegion(c: StepContext) {
        beforeLaunch(c, "an offline region")
        val centre = c.param<Position>(0)
        val zoom = c.param<Double>(1)
        val state = c.param<RegionState>(2)
        val screen = c.device.screen
        val widthPt = screen.widthPx / screen.density.toDouble()
        val heightPt = screen.heightPx / screen.density.toDouble()
        val area = ViewArea(LatLon(centre.lat, centre.lon), zoom, widthPt, heightPt)
        val bounds = RegionCode.bounds(area, centre)
        val list = RegionCode.tiles(bounds)
        val now = c.world.clock.s.nowMs()
        val done = when (state) {
            is RegionState.Complete -> list.size

            is RegionState.Incomplete -> RegionCode.doneFor(state.percent, list.size)
                ?: c.fail("a region of ${list.size} tiles cannot show ${state.percent} % (REG-5: rounded down)")
        }
        val completedMs = (state as? RegionState.Complete)?.let { now - it.agoMs }
        val receivedMs = completedMs ?: now
        val app = c.device.process.app
        val id = StoredFormats.nextRegionId(app)
        var bytes = 0L
        list.take(done).forEach { (kind, key) ->
            val answer = answerForRegion(c, kind, key)
            bytes += answer.body?.size?.toLong() ?: 0L
            StoredFormats.writeTile(app, kind, key, answer, receivedMs, claimBy = id)
        }
        val tiles = list.mapIndexed { i, (kind, key) -> Triple(kind, key, i < done) }
        StoredFormats.writeRegion(
            app,
            id,
            StoredFormats.Region(
                centre.lat, centre.lon, zoom, widthPt, heightPt,
                bounds.south, bounds.west, bounds.north, bounds.east,
                addedMs = completedMs ?: now,
                bytes = bytes,
                completedMs = completedMs,
                tiles = tiles
            )
        )
        c.world.storage.store("the offline region $id of ${c.arg(0).text} at map zoom ${c.arg(1).text}: $done of ${list.size} tiles")
    }

    /** A region's tile as the server answers it at the launch: a 404 stays not published, other failures give 4.1's default. */
    private fun answerForRegion(c: StepContext, kind: String, key: TileKeyH): StoredFormats.TileAnswer {
        val url = if (kind == StoredFormats.MAP) {
            "https://${Servers.MAP}/${key.z}/${key.x}/${key.y}.png"
        } else {
            "https://${Servers.ELEVATION}/${key.z}/${key.x}/${key.y}.webp"
        }
        val request = LoggedRequest(0, c.world.clock.s.nowMs(), url, "GET", emptyMap())
        var planned = c.world.rules.plan(request, false).outcome
        if (planned == Outcome.Held) planned = c.world.rules.plan(request, true).outcome
        val answer = (planned as? Outcome.Answer)?.takeIf { it.status == 200 || it.status == 404 } ?: c.world.servers.defaultAnswer(request)
        return StoredFormats.TileAnswer(if (answer.status == 200) answer.body else null, answer.headers)
    }

    private fun regionStatus(c: StepContext) {
        val n = whole(c, 0)
        val expected = c.param<String>(1)
        val id = "region-$n-status"
        val node = c.run.find.oneOrNull(Target.Id(id))
        val actual = if (node != null) {
            node.visibleText()
        } else {
            if (!c.device.process.running) c.fail("the app is not running, so the status of region $n cannot be read through it")
            val lines = RegionCode.statusLines(c)
            lines.getOrNull(n - 1) ?: c.fail("the app has ${lines.size} offline region(s), so there is no region $n")
        }
        if (actual != expected) c.fail("the offline region $n has the status `$actual`, expected `$expected`")
    }

    /** An instant parameter, resolved against S and the request log. */
    private fun instantOf(c: StepContext, i: Int): Long {
        val spec = c.param<InstantSpec>(i)
        return c.world.clock.resolve(spec, c.world.log) ?: c.fail("${c.arg(i).text} has not happened yet")
    }

    /** The first ids of the generated places' map objects, beyond those of the scenarios. */
    private const val GENERATED_ID = 9_000_000_000L
}

/**
 * The app's own code for offline regions, as far as the definitions use it (step 257: REG-3, REG-4,
 * D9 gap 5; step 260): the view's bounds and the region's tiles from `sunshine.core`, the status
 * lines from the app's `RegionsState`. Until package 16 writes the core's functions, their reading
 * of D9 gap 5 stands in here, so that the self-test runs; once they exist they are used.
 */
internal object RegionCode {
    /** The bounds of the view [area] (REG-3). */
    fun bounds(area: ViewArea, centre: Position): Bounds = try {
        sunshine.core.viewBounds(area)
    } catch (e: NotImplementedError) {
        val nw = Mercator.at(centre, -area.widthPt / 2, -area.heightPt / 2, area.zoom)
        val se = Mercator.at(centre, area.widthPt / 2, area.heightPt / 2, area.zoom)
        Bounds(se.lat, nw.lon, nw.lat, se.lon)
    }

    /** The region's tiles in the order of its download: its map tiles, then its elevation tiles (REG-4). */
    fun tiles(b: Bounds): List<Pair<String, TileKeyH>> {
        val map = try {
            sunshine.core.regionMapTiles(b).map { TileKeyH(it.z, it.x, it.y) }.toList()
        } catch (e: NotImplementedError) {
            (6..17).flatMap { z -> cover(b, z) }
        }
        val elevation = try {
            sunshine.core.regionElevationTiles(b).map { TileKeyH(it.z, it.x, it.y) }.toList()
        } catch (e: NotImplementedError) {
            // D9 gap 5: z14 with 1.5 km, z12 with 6 km, z11 with 25 km, z10 with 150 km around the area.
            listOf(14 to 1_500.0, 12 to 6_000.0, 11 to 25_000.0, 10 to 150_000.0).flatMap { (z, m) -> cover(grow(b, m), z) }
        }
        return map.map { StoredFormats.MAP to it } + elevation.map { StoredFormats.ELEVATION to it }
    }

    /** The number of done tiles of [total] whose progress, rounded down, is [percent] (REG-5), the fewest; null where none is. */
    fun doneFor(percent: Int, total: Int): Int? = (0 until total).firstOrNull { it * 100 / total == percent }

    /** Each line of the app's region list, from the top, read through the app (step 260; 4.6 item 10). */
    fun statusLines(c: StepContext): List<String> {
        val state = c.device.process.app.graph.regionsState
        val method = try {
            state.javaClass.getMethod("statusLines")
        } catch (e: NoSuchMethodException) {
            throw NotYet("the regions' status lines while the list is not on the screen (`RegionsState.statusLines()`)", "31")
        }
        @Suppress("UNCHECKED_CAST")
        return c.run.appCode { method.invoke(state) as List<String> }
    }

    private fun cover(b: Bounds, z: Int): List<TileKeyH> {
        val nw = Mercator.tileOf(Position(b.north, b.west), z)
        val se = Mercator.tileOf(Position(b.south, b.east), z)
        return (nw.y..se.y).flatMap { y -> (nw.x..se.x).map { x -> TileKeyH(z, x, y) } }
    }

    private fun grow(b: Bounds, metres: Double): Bounds {
        val dLat = metres / 111_320.0
        val lat = maxOf(abs(b.north), abs(b.south))
        val dLon = metres / (111_320.0 * cos(Math.toRadians(lat)))
        return Bounds(
            (b.south - dLat).coerceAtLeast(-Mercator.LAT_LIMIT),
            b.west - dLon,
            (b.north + dLat).coerceAtMost(Mercator.LAT_LIMIT),
            b.east + dLon
        )
    }
}
