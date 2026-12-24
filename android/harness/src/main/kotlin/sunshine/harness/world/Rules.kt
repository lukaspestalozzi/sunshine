package sunshine.harness.world

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import java.io.ByteArrayOutputStream
import java.time.Instant
import java.time.ZoneOffset
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeParseException
import java.util.Locale
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.Defect
import sunshine.harness.run.JsonObject
import sunshine.harness.run.RequestsSpec

/**
 * The answer rules of STEPS.md 6.2 (steps 8 to 12 and 14 to 19), over the defaults of 4.1
 * ([Servers.defaultAnswer]). Trust-critical (QA-8): every answer of a scenario is planned here.
 *
 * - **Which rules apply.** A rule applies from the moment it is given, to the requests sent from
 *   then on and to held requests when they are answered (step 13). `the next n requests to X` are
 *   the first n requests to X that reach the server after the rule is given: each takes the rule
 *   when it is sent, and keeps it when a hold on it is released. A request that fails because the
 *   device is offline reaches no server and takes nothing. Step 14 removes every rule given before
 *   it for the requests it names: for a request that it names, only the rules given after it count.
 * - **Aspects.** A rule sets one aspect of an answer: its outcome (a status, a defect, a hold, no
 *   connection, a network error, places), its delay, an added header, or its size. For each aspect
 *   the latest rule that matches the request decides; for the added headers each header name is
 *   an aspect of its own, so that `ETag` and `Cache-Control` given in two steps both stand (the
 *   scenarios of NETW-5 rely on it; reading of GEN-6). When step 13 releases a held request, its
 *   outcome is the latest outcome rule other than a hold, else the default.
 * - **Answers.** Step 8's status comes with an empty body and its own header. Step 16's headers
 *   go on the 200 and 304 answers only. A tile's validators are the `ETag` and `Last-Modified`
 *   that step 16 adds to it; a request whose `If-None-Match` names its ETag (RFC 9110's weak
 *   comparison, `*` included), or whose `If-Modified-Since` is not before its Last-Modified, gets
 *   `304 Not Modified` with no body, when no outcome rule decides (STEPS.md 4.2). Searches carry no
 *   validators. An answer with places carries the default search answer's `Cache-Control`.
 * - **Defects** (step 15), each as bytes a real server could send, with the server's usual content
 *   type, so that the app finds the defect by reading the body: `an unreadable body` is an HTML
 *   error page; `an undecodable file` starts as the format does (a RIFF WebP whose VP8L header
 *   names a version that does not exist; a PNG whose header names a colour type that does not
 *   exist), so that the platform's decoder refuses it; `an image of
 *   w × h px` is a valid image of that size in the colour of the tile's top-left pixel; `a pixel
 *   of h` is the terrain's tile, decoded and encoded again losslessly with its top-left pixel at h.
 * - **Sizes** (step 17): a valid image padded to exactly n KiB with a chunk that decoders skip (a
 *   private PNG chunk; in WebP's extended format, an unknown chunk). A size rule pads only valid
 *   images (the normal tile, `an image of`, `a pixel of`); a tile larger than the size is a fault
 *   of the scenario (4.7).
 * - **A changed tile** (step 19): its body gets a chunk that holds the number of its changes, so
 *   that its bytes differ and its pixels stay; each validator given before the change gets a new
 *   value: an ETag `"v1"` becomes `"v1.c1"`, a Last-Modified the instant of the change, at least
 *   one second after the old one.
 *
 * The servers call [plan] once when a request is sent, on the thread that sent it, and once more
 * for a held request when step 13 releases it ([released] true; the plan does not hold it again).
 */
class Rules(private val world: World) {
    /** One rule, in the order of giving. */
    class Rule internal constructor(val order: Int, val requests: RequestsSpec, val effect: Effect) {
        /** For `the next n requests`: the requests it took, by their number in the log. */
        internal val claimed = ArrayList<Int>()
    }

    /** What a rule sets (STEPS.md 6.2). */
    sealed interface Effect {
        /** Step 8: that status with an empty body, and its header. */
        data class Status(val code: Int, val header: Header?) : Effect

        /** Step 10. */
        data object Hold : Effect

        /** Step 11: no connection is made. */
        data object Refuse : Effect

        /** Step 12. */
        data object NetworkError : Effect

        /** Step 15. */
        data class Defective(val defect: Defect) : Effect

        /** Step 18: the GeoJSON of the places. */
        class Places(val body: ByteArray) : Effect

        /** Step 9. */
        data class Delay(val ms: Long) : Effect

        /** Step 16. */
        data class Header(val name: String, val value: String) : Effect

        /** Step 17. */
        data class Size(val kib: Int) : Effect

        /** Step 14: the rules given before no longer count for these requests. */
        data object Normal : Effect

        val isOutcome: Boolean get() = this is Status || this is Hold || this is Refuse || this is NetworkError || this is Defective ||
            this is Places
    }

    /** A change of a tile on the server (step 19). */
    private class Change(val order: Int, val atMs: Long)

    private val rules = ArrayList<Rule>()
    private val changes = HashMap<Pair<String, TileKeyH>, ArrayList<Change>>()
    private val everHeld = HashSet<String>()
    private var nextOrder = 1

    /** Whether the device's network is mobile data (step 6): the servers answer as online. */
    @Volatile var mobileData: Boolean = false

    /** Every rule given so far, in order. */
    fun all(): List<Rule> = synchronized(this) { rules.toList() }

    /**
     * What the next phase of a scenario needs after a restart of the device
     * ([sunshine.harness.run.Carry]): the rules of a status, a hold or step 14 for tiles, in their
     * order, and the servers that have held a request. Throws [IllegalStateException] naming the
     * first of what is not carried: mobile data, a changed tile, any other rule.
     */
    fun carry(): Map<String, Any?> = synchronized(this) {
        check(!mobileData) { "mobile data" }
        check(changes.isEmpty()) { "a tile changed on the server" }
        linkedMapOf(
            "rules" to rules.map { linkedMapOf("requests" to requestsJson(it.requests), "effect" to effectJson(it.effect)) },
            "held" to everHeld.sorted()
        )
    }

    /** The next phase takes up the rules that [carry] gave. */
    fun resume(carried: JsonObject) = synchronized(this) {
        check(rules.isEmpty()) { "the rules are taken up before the first rule" }
        for (r in carried.objects("rules")) rules.add(Rule(nextOrder++, requestsOf(r.obj("requests")), effectOf(r.raw("effect"))))
        carried.list("held").mapTo(everHeld) { it as String }
    }

    /**
     * Gives a rule. Throws [IllegalArgumentException], naming why, where the rule cannot apply to
     * the requests it names (a size or a defect of tiles for searches, places for tiles, `the next
     * 0 requests`).
     */
    fun give(requests: RequestsSpec, effect: Effect): Rule {
        check(effect !is Effect.Normal) { "step 14 is normalAgain" }
        validate(requests, effect)
        return synchronized(this) { Rule(nextOrder++, requests, effect).also { rules.add(it) } }
    }

    /**
     * Step 14: removes every rule given before for [requests]. Throws [IllegalArgumentException]
     * when no rule given before applies to any of them.
     */
    fun normalAgain(requests: RequestsSpec) {
        validate(requests, Effect.Normal)
        synchronized(this) {
            val earlier = rules.filter { it.effect !is Effect.Normal && overlap(it.requests, requests) }
            require(earlier.isNotEmpty()) { "no rule given before applies to ${describe(requests)}, so none can be removed" }
            rules.add(Rule(nextOrder++, requests, Effect.Normal))
        }
    }

    /**
     * Step 19: the tile [key] of [server] changes now: its content and each of its validators. An
     * elevation tile that the terrain does not publish cannot change.
     */
    fun change(server: String, key: TileKeyH) {
        require(server == Servers.MAP || server == Servers.ELEVATION) { "only a tile changes on the server" }
        val kind = if (server == Servers.MAP) "map" else "elevation"
        if (server == Servers.ELEVATION) {
            require(world.terrain.tile(key) != null) {
                "the elevation tile `$key` is not published by the terrain (404), so it cannot change"
            }
        }
        val at = world.clock.s.nowMs()
        synchronized(this) {
            // A tile that a rule answers with 404 is not published either (STEPS.md step 8).
            val probe = LoggedRequest(0, at, tileUrl(server, key), "GET", emptyMap())
            val outcome = applicable(probe, claim = false).lastOrNull { it.effect.isOutcome }?.effect
            require(!(outcome is Effect.Status && outcome.code == 404)) {
                "the $kind tile `$key` is answered with HTTP 404, so it is not published and cannot change"
            }
            changes.getOrPut(server to key) { ArrayList() }.add(Change(nextOrder++, at))
        }
    }

    /** Whether [server] has held a request by a rule of step 10 in this scenario (step 13). */
    fun hasHeld(server: String): Boolean = synchronized(this) { server in everHeld }

    /** What the server does with [request]. */
    fun plan(request: LoggedRequest, released: Boolean): Plan {
        val server = request.server ?: return Plan(world.servers.defaultAnswer(request))
        val applicable: List<Rule>
        val versions: Int
        val validatorChanges: (Int) -> Int
        val lastChangeMs: Long?
        synchronized(this) {
            applicable = applicable(request, claim = !released)
            val tileChanges = request.tile?.let { changes[server to it] }.orEmpty()
            versions = tileChanges.size
            validatorChanges = { order -> tileChanges.count { it.order > order } }
            lastChangeMs = tileChanges.lastOrNull()?.atMs
        }
        val outcome = applicable.lastOrNull { it.effect.isOutcome && !(released && it.effect is Effect.Hold) }?.effect
        val delayMs = (applicable.lastOrNull { it.effect is Effect.Delay }?.effect as Effect.Delay?)?.ms ?: 0L
        val size = (applicable.lastOrNull { it.effect is Effect.Size }?.effect as Effect.Size?)?.kib
        val added = LinkedHashMap<String, Pair<String, String>>()
        for (rule in applicable) {
            val h = rule.effect as? Effect.Header ?: continue
            added[h.name.lowercase(Locale.ROOT)] = h.name to validator(h, validatorChanges(rule.order), lastChangeMs)
        }
        val planned: Outcome = when (outcome) {
            null -> normal(request, added, size, versions)

            Effect.Hold -> Outcome.Held

            Effect.Refuse -> Outcome.NotAccepted

            Effect.NetworkError -> Outcome.NetworkError("network error")

            is Effect.Status -> {
                var headers = Servers.headers("text/plain") + listOfNotNull(outcome.header?.let { it.name to it.value })
                if (outcome.code == 200 || outcome.code == 304) headers = headers + added.values
                Outcome.Answer(outcome.code, headers, ByteArray(0))
            }

            is Effect.Defective -> defective(request, outcome.defect, added, size)

            is Effect.Places -> Outcome.Answer(200, searchHeaders() + added.values, outcome.body)

            else -> throw IllegalStateException("no outcome $outcome")
        }
        if (planned is Outcome.Held) synchronized(this) { everHeld.add(server) }
        return Plan(planned, delayMs)
    }

    /** The rules that apply to [request] now, in order; [claim] lets `the next n requests` take it. */
    private fun applicable(request: LoggedRequest, claim: Boolean): List<Rule> {
        var start = 0
        for (i in rules.indices.reversed()) {
            val rule = rules[i]
            if (rule.effect is Effect.Normal && matches(rule, request, claim)) {
                start = i + 1
                break
            }
        }
        return rules.subList(start, rules.size).filter { it.effect !is Effect.Normal && matches(it, request, claim) }
    }

    private fun matches(rule: Rule, request: LoggedRequest, claim: Boolean): Boolean {
        val r = rule.requests
        if (r !is RequestsSpec.NextTo) return selects(r, request)
        if (request.number in rule.claimed) return true
        if (claim && request.server == r.server && rule.claimed.size < r.n) {
            rule.claimed.add(request.number)
            return true
        }
        return false
    }

    /** The answer by the defaults of 4.1, with the rules' headers, a tile's validators and change, and its size. */
    private fun normal(request: LoggedRequest, added: Map<String, Pair<String, String>>, size: Int?, versions: Int): Outcome {
        val base = world.servers.defaultAnswer(request)
        if (base.status != 200) return base
        val headers = base.headers + added.values
        if (request.tile == null) return Outcome.Answer(200, headers, base.body)
        if (notModified(request, added)) return Outcome.Answer(304, headers, ByteArray(0))
        var body = base.body
        if (versions > 0) body = Bodies.withChunk(body, Bodies.CHANGE, "changes $versions".toByteArray(Charsets.US_ASCII))
        if (size != null) body = padded(request, body, size)
        return Outcome.Answer(200, headers, body)
    }

    private fun defective(request: LoggedRequest, defect: Defect, added: Map<String, Pair<String, String>>, size: Int?): Outcome {
        val map = request.server == Servers.MAP
        val search = request.server == Servers.SEARCH
        val contentType = if (map) {
            "image/png"
        } else if (search) {
            "application/json"
        } else {
            "image/webp"
        }
        val body = when (defect) {
            Defect.UnreadableBody -> Bodies.ERROR_PAGE

            Defect.UndecodableFile -> if (map) Bodies.undecodablePng() else Bodies.undecodableWebp()

            is Defect.ImageOfSize -> {
                val image = if (map) {
                    Png.uniform(defect.width, defect.height, 0xFFFFFF)
                } else {
                    WebpWriter.uniform(defect.width, defect.height, terrainPixels(request).second[0])
                }
                if (size != null) padded(request, image, size) else image
            }

            is Defect.PixelOf -> {
                val (side, pixels) = terrainPixels(request)
                pixels[0] = Terrarium.argb(defect.heightM)
                val image = Lossless.encode(side.first, side.second, pixels)
                if (size != null) padded(request, image, size) else image
            }
        }
        val headers = Servers.headers(contentType) + (if (search) listOf("Cache-Control" to "max-age=3600") else emptyList()) + added.values
        return Outcome.Answer(200, headers, body)
    }

    /** The terrain's tile for [request] as ARGB pixels, or the default plain's where it publishes none. */
    private fun terrainPixels(request: LoggedRequest): Pair<Pair<Int, Int>, IntArray> {
        val key = request.tile
        val bytes = key?.let { world.terrain.tile(it) }
        if (bytes != null) {
            val options = BitmapFactory.Options().apply {
                inPremultiplied = false
                inScaled = false
                inPreferredConfig = Bitmap.Config.ARGB_8888
            }
            val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
            if (bitmap != null) {
                val pixels = IntArray(bitmap.width * bitmap.height)
                bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
                return (bitmap.width to bitmap.height) to pixels
            }
            world.fault("the terrain's elevation tile $key does not decode, so step 15 cannot take its pixels")
        }
        val side = Terrain.TILE_PX
        return (side to side) to IntArray(side * side) { Terrarium.argb(Terrain.DEFAULT_PLAIN_M) }
    }

    private fun padded(request: LoggedRequest, body: ByteArray, kib: Int): ByteArray {
        val target = kib * 1024L
        val padding = Bodies.padTo(body, target)
        if (padding == null) {
            world.fault("${request.url} cannot be padded to $kib KiB (step 17): the tile alone takes ${body.size} bytes")
            return body
        }
        return padding
    }

    /** `304` for a conditional request that names the tile's current validators (STEPS.md 4.2). */
    private fun notModified(request: LoggedRequest, added: Map<String, Pair<String, String>>): Boolean {
        val etag = added["etag"]?.second
        val lastModified = added["last-modified"]?.second
        val ifNoneMatch = request.header("If-None-Match")
        if (etag != null && ifNoneMatch != null) {
            val tags = ifNoneMatch.split(',').map { it.trim() }
            if (tags.any { it == "*" || weak(it) == weak(etag) }) return true
        }
        val ifModifiedSince = request.header("If-Modified-Since")
        if (lastModified != null && ifModifiedSince != null) {
            val since = httpDate(ifModifiedSince)
            val modified = httpDate(lastModified)
            if (since != null && modified != null && !since.isBefore(modified)) return true
        }
        return false
    }

    private fun weak(tag: String) = tag.removePrefix("W/")

    /** A validator's value after [changes] changes of its tile since its rule (step 19). */
    private fun validator(h: Effect.Header, changes: Int, lastChangeMs: Long?): String {
        if (changes == 0 || lastChangeMs == null) return h.value
        return when (h.name.lowercase(Locale.ROOT)) {
            "etag" -> {
                val m = Regex("^(W/)?\"(.*)\"$").matchEntire(h.value)
                if (m != null) "${m.groupValues[1]}\"${m.groupValues[2]}.c$changes\"" else "${h.value}.c$changes"
            }

            "last-modified" -> {
                val changed = Instant.ofEpochMilli(lastChangeMs - Math.floorMod(lastChangeMs, 1000L))
                val old = httpDate(h.value)
                val later = if (old == null ||
                    old.plusSeconds(changes.toLong()).isBefore(changed)
                ) {
                    changed
                } else {
                    old.plusSeconds(changes.toLong())
                }
                HTTP_DATE.format(later.atZone(ZoneOffset.UTC))
            }

            else -> h.value
        }
    }

    private fun searchHeaders() = Servers.headers("application/json") + ("Cache-Control" to "max-age=3600")

    private fun validate(requests: RequestsSpec, effect: Effect) {
        if (requests is RequestsSpec.NextTo) require(requests.n >= 1) { "`the next ${requests.n} requests` names no request" }
        val server = serverOf(requests)
        val tiles = server == Servers.MAP || server == Servers.ELEVATION
        when (effect) {
            is Effect.Status -> require(effect.code in 200..599) { "HTTP ${effect.code} is no final status of HTTP (200 to 599)" }

            is Effect.Defective -> when (val d = effect.defect) {
                Defect.UnreadableBody -> Unit

                Defect.UndecodableFile -> require(tiles) { "an undecodable file is a defect of tiles, not of ${describe(requests)}" }

                is Defect.ImageOfSize -> {
                    require(tiles) { "an image of a size is a defect of tiles, not of ${describe(requests)}" }
                    require(d.width in 1..16384 && d.height in 1..16384) {
                        "an image has 1 to 16384 px a side, not ${d.width} × ${d.height}"
                    }
                }

                is Defect.PixelOf -> {
                    require(server == Servers.ELEVATION) {
                        "a pixel of a height is a defect of elevation tiles, not of ${describe(requests)}"
                    }
                    require(d.heightM >= -32768.0 && d.heightM < 32768.0) { "Terrarium holds −32768 m to 32767.99 m, not ${d.heightM} m" }
                }
            }

            is Effect.Size -> {
                require(tiles) { "files of a size are tiles (step 17), not ${describe(requests)}" }
                require(effect.kib >= 1) { "a file of ${effect.kib} KiB holds no tile" }
            }

            is Effect.Places -> require(server == Servers.SEARCH) { "places answer searches (step 18), not ${describe(requests)}" }

            else -> Unit
        }
    }

    companion object {
        private fun requestsJson(requests: RequestsSpec): Map<String, Any?> = when (requests) {
            is RequestsSpec.EveryTile -> linkedMapOf("server" to requests.server, "zooms" to requests.zooms?.sorted())
            is RequestsSpec.Tile -> linkedMapOf("server" to requests.server, "tile" to requests.key.toString())
            else -> throw IllegalStateException("a rule for ${describe(requests)}")
        }

        private fun requestsOf(json: JsonObject): RequestsSpec {
            val tile = json.stringOrNull("tile")?.split('/')?.map { it.toInt() }
                ?: return RequestsSpec.EveryTile(json.string("server"), json.listOrNull("zooms")?.map { (it as Long).toInt() }?.toSet())
            return RequestsSpec.Tile(json.string("server"), TileKeyH(tile[0], tile[1], tile[2]))
        }

        private fun effectJson(effect: Effect): Any = when {
            effect is Effect.Normal -> "normal"
            effect is Effect.Hold -> "hold"
            effect is Effect.Status && effect.header == null -> effect.code
            else -> throw IllegalStateException("a rule of ${effect.javaClass.simpleName}")
        }

        private fun effectOf(json: Any?): Effect = when (json) {
            "normal" -> Effect.Normal
            "hold" -> Effect.Hold
            else -> Effect.Status((json as Long).toInt(), null)
        }

        /** The address of a tile (SRC-1). */
        fun tileUrl(server: String, key: TileKeyH): String =
            "https://$server/${key.z}/${key.x}/${key.y}.${if (server == Servers.MAP) "png" else "webp"}"

        /** HTTP's date (RFC 9110 5.6.7), as servers write `Last-Modified`. */
        val HTTP_DATE: DateTimeFormatter = DateTimeFormatter.RFC_1123_DATE_TIME.withLocale(Locale.US)

        /** The instant of an HTTP date, or null when it is none. */
        fun httpDate(text: String): Instant? = try {
            ZonedDateTime.parse(text.trim(), HTTP_DATE).toInstant()
        } catch (e: DateTimeParseException) {
            null
        }

        /** The server that the requests of [requests] go to. */
        fun serverOf(requests: RequestsSpec): String = when (requests) {
            is RequestsSpec.EveryTo -> requests.server
            is RequestsSpec.NextTo -> requests.server
            is RequestsSpec.EveryTile -> requests.server
            is RequestsSpec.Tile -> requests.server
            RequestsSpec.EverySearch, is RequestsSpec.SearchFor -> Servers.SEARCH
        }

        /** Whether [request] is one of [requests] (STEPS.md 3.6); `the next n requests` aside, which take requests. */
        fun selects(requests: RequestsSpec, request: LoggedRequest): Boolean = when (requests) {
            is RequestsSpec.EveryTo -> request.server == requests.server

            is RequestsSpec.NextTo -> false

            is RequestsSpec.EveryTile ->
                request.server == requests.server && request.tile != null && (requests.zooms == null || request.tile.z in requests.zooms)

            is RequestsSpec.Tile -> request.server == requests.server && request.tile == requests.key

            RequestsSpec.EverySearch -> request.server == Servers.SEARCH

            is RequestsSpec.SearchFor -> request.server == Servers.SEARCH && request.query("q") == requests.text
        }

        /** Whether some request could be one of both [a] and [b]. */
        fun overlap(a: RequestsSpec, b: RequestsSpec): Boolean {
            if (serverOf(a) != serverOf(b)) return false
            val all = { r: RequestsSpec -> r is RequestsSpec.EveryTo || r is RequestsSpec.NextTo || r == RequestsSpec.EverySearch }
            if (all(a) || all(b)) return true
            return when {
                a is RequestsSpec.SearchFor && b is RequestsSpec.SearchFor -> a.text == b.text

                a is RequestsSpec.Tile && b is RequestsSpec.Tile -> a.key == b.key

                a is RequestsSpec.Tile && b is RequestsSpec.EveryTile -> b.zooms == null || a.key.z in b.zooms

                a is RequestsSpec.EveryTile && b is RequestsSpec.Tile -> a.zooms == null || b.key.z in a.zooms

                a is RequestsSpec.EveryTile && b is RequestsSpec.EveryTile ->
                    a.zooms == null || b.zooms == null || a.zooms.intersect(b.zooms).isNotEmpty()

                else -> false
            }
        }

        /** The requests as a scenario writes them. */
        fun describe(requests: RequestsSpec): String = when (requests) {
            is RequestsSpec.EveryTo -> "every request to `${requests.server}`"

            is RequestsSpec.NextTo -> "the next ${requests.n} requests to `${requests.server}`"

            is RequestsSpec.EveryTile ->
                "every ${if (requests.server == Servers.MAP) "map" else "elevation"} tile" +
                    (requests.zooms?.let { " of zoom ${it.sorted().joinToString(", ")}" } ?: "")

            is RequestsSpec.Tile -> "the ${if (requests.server == Servers.MAP) "map" else "elevation"} tile `${requests.key}`"

            RequestsSpec.EverySearch -> "every search"

            is RequestsSpec.SearchFor -> "the search for `${requests.text}`"
        }

        /**
         * Step 18's places as Photon's GeoJSON (SRC-1): a `FeatureCollection` with one `Feature` per
         * row, in order. Columns: `osm` (`N`, `W` or `R` and the id), `lat`, `lon` (required), and
         * `key`, `value`, `type`, `name`, `street`, `housenumber`, `city`, `county`, `state`,
         * `countrycode`, `extent` (`<west>, <north>, <east>, <south>`). An empty cell leaves the field
         * out, `<empty>` sends an empty string, `<blank>` two spaces. Numbers are sent as written.
         */
        fun places(table: List<List<String>>): ByteArray {
            require(table.isNotEmpty()) { "the places need a header row" }
            val header = table[0]
            for (column in header) require(column in COLUMNS) { "`$column` is no column of step 18 (${COLUMNS.joinToString(", ")})" }
            require(header.toSet().size == header.size) { "a column is named twice" }
            for (required in listOf("osm", "lat", "lon")) require(required in header) { "the places need the column `$required`" }
            val features = table.drop(1).mapIndexed { i, row ->
                require(row.size == header.size) { "row ${i + 1} has ${row.size} cells, the header ${header.size}" }
                val cells = header.zip(row).toMap()
                val osm = Regex("([NWR])(\\d+)").matchEntire(cells.getValue("osm"))
                    ?: throw IllegalArgumentException("row ${i + 1}: `${cells.getValue("osm")}` is no OSM id such as N31664302")
                val lat = number(cells.getValue("lat"), "lat", i)
                val lon = number(cells.getValue("lon"), "lon", i)
                val properties = ArrayList<String>()
                properties += "\"osm_type\":\"${osm.groupValues[1]}\""
                properties += "\"osm_id\":${osm.groupValues[2]}"
                for ((column, field) in FIELDS) {
                    val cell = cells[column] ?: continue
                    if (cell.isEmpty()) continue
                    properties += "\"$field\":${string(text(cell))}"
                }
                cells["extent"]?.takeIf { it.isNotEmpty() }?.let { cell ->
                    val parts = cell.split(',').map { it.trim() }
                    require(parts.size == 4) { "row ${i + 1}: an extent is `<west>, <north>, <east>, <south>`, not `$cell`" }
                    properties += "\"extent\":[${parts.joinToString(",") { number(it, "extent", i) }}]"
                }
                "{\"type\":\"Feature\",\"geometry\":{\"type\":\"Point\",\"coordinates\":[$lon,$lat]}," +
                    "\"properties\":{${properties.joinToString(",")}}}"
            }
            return "{\"type\":\"FeatureCollection\",\"features\":[${features.joinToString(",")}]}".toByteArray(Charsets.UTF_8)
        }

        private val COLUMNS = listOf(
            "osm", "lat", "lon", "key", "value", "type", "name", "street", "housenumber", "city", "county", "state", "countrycode", "extent"
        )

        /** The text columns and Photon's names for them. */
        private val FIELDS = listOf(
            "key" to "osm_key",
            "value" to "osm_value",
            "type" to "type",
            "name" to "name",
            "street" to "street",
            "housenumber" to "housenumber",
            "city" to "city",
            "county" to "county",
            "state" to "state",
            "countrycode" to "countrycode"
        )

        private fun text(cell: String) = when (cell) {
            "<empty>" -> ""
            "<blank>" -> "  "
            else -> cell
        }

        private fun number(cell: String, column: String, row: Int): String {
            val text = cell.replace('−', '-')
            require(Regex("-?\\d+(\\.\\d+)?").matches(text)) { "row ${row + 1}: `$cell` in `$column` is no number of degrees" }
            return text
        }

        /** A JSON string. */
        fun string(s: String): String {
            val out = StringBuilder("\"")
            for (c in s) {
                when {
                    c == '"' -> out.append("\\\"")
                    c == '\\' -> out.append("\\\\")
                    c < ' ' || c == '\u2028' || c == '\u2029' -> out.append(String.format(Locale.ROOT, "\\u%04x", c.code))
                    else -> out.append(c)
                }
            }
            return out.append('"').toString()
        }
    }
}

/**
 * The bodies of the rules: defects, padding and the mark of a change, on the two image formats of
 * SRC-1 (PNG for the map, WebP for the elevation). Every result is a file that a decoder reads as
 * the format says, or, for a defect, does not.
 */
object Bodies {
    /** The FourCC (WebP) and chunk type (PNG, ancillary and private) of the mark of a change. */
    const val CHANGE = "SUNC"
    private const val PAD = "SUNP"

    /** An HTML error page, as a proxy in front of a server sends one: no image, no JSON. */
    val ERROR_PAGE: ByteArray =
        "<html><head><title>502 Bad Gateway</title></head><body><h1>Bad Gateway</h1></body></html>\n".toByteArray(Charsets.US_ASCII)

    private val PNG_SIGNATURE = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)

    /** A WebP whose RIFF and VP8L headers are well formed and whose VP8L version (1) does not exist. */
    fun undecodableWebp(): ByteArray {
        val data = ByteArray(16)
        // The signature, 512 × 512 px, no alpha, version 1 (a decoder accepts version 0 only).
        val header = 0x2FL or (511L shl 8) or (511L shl 22) or (0L shl 36) or (1L shl 37)
        for (i in 0 until 5) data[i] = (header ushr (8 * i)).toByte()
        return riff(listOf(chunk("VP8L", data)))
    }

    /**
     * A PNG of 256 × 256 px whose header names a colour type that PNG has not (1) and whose image
     * data is no zlib stream. Bad image data alone is not enough: Android's decoder returns the
     * rows it could not read as a blank image.
     */
    fun undecodablePng(): ByteArray {
        val out = ByteArrayOutputStream()
        out.write(PNG_SIGNATURE)
        val ihdr = ByteArrayOutputStream()
        ihdr.write(be32(256))
        ihdr.write(be32(256))
        ihdr.write(byteArrayOf(8, 1, 0, 0, 0))
        out.write(pngChunk("IHDR", ihdr.toByteArray()))
        out.write(pngChunk("IDAT", ByteArray(64) { 0x55 }))
        out.write(pngChunk("IEND", ByteArray(0)))
        return out.toByteArray()
    }

    /** [body] with a chunk [type] holding [data] that decoders skip; [body] is a PNG or a WebP. */
    fun withChunk(body: ByteArray, type: String, data: ByteArray): ByteArray = when {
        isPng(body) -> pngInsert(body, pngChunk(pngType(type), data))
        isWebp(body) -> webpAppend(body, chunk(type, data))
        else -> body
    }

    /**
     * [body] padded to exactly [size] bytes with a chunk that decoders skip, or null when it is larger.
     * The result is the only large array made: a scenario pads tiles to 120 MiB, and the emulator's
     * process, the app's own, has a heap of 192 MiB.
     */
    fun padTo(body: ByteArray, size: Long): ByteArray? {
        if (size > Int.MAX_VALUE - 8) return null
        if (isPng(body)) {
            val padding = (size - body.size - 12).toInt()
            if (padding < 0) return null
            // The body up to its IEND, the chunk (length, type, zeros, CRC of type and data), the IEND.
            val out = ByteArray(size.toInt())
            val iend = body.size - 12
            body.copyInto(out, 0, 0, iend)
            be32(padding).copyInto(out, iend)
            pngType(PAD).toByteArray(Charsets.US_ASCII).copyInto(out, iend + 4)
            val crc = java.util.zip.CRC32()
            crc.update(out, iend + 4, 4 + padding)
            be32(crc.value.toInt()).copyInto(out, iend + 8 + padding)
            body.copyInto(out, iend + 12 + padding, iend)
            return out
        }
        if (isWebp(body)) {
            val without = webpAppend(body, null)
            val padding = size - without.size - 8
            if (padding < 0 || padding % 2 != 0L) return null
            // The file in the extended format, then the chunk (FourCC, length, zeros); RIFF's length is the rest.
            val out = ByteArray(size.toInt())
            without.copyInto(out)
            le32((size - 8).toInt()).copyInto(out, 4)
            PAD.toByteArray(Charsets.US_ASCII).copyInto(out, without.size)
            le32(padding.toInt()).copyInto(out, without.size + 4)
            return out
        }
        return null
    }

    fun isPng(b: ByteArray) = b.size >= 8 && b.copyOfRange(0, 8).contentEquals(PNG_SIGNATURE)

    fun isWebp(b: ByteArray) = b.size >= 12 && String(b, 0, 4, Charsets.US_ASCII) == "RIFF" && String(b, 8, 4, Charsets.US_ASCII) == "WEBP"

    /** A PNG chunk type for [fourCc]: ancillary, private, reserved bit clear, safe to copy. */
    private fun pngType(fourCc: String) =
        "${fourCc[0].lowercaseChar()}${fourCc[1].lowercaseChar()}${fourCc[2].uppercaseChar()}${fourCc[3].lowercaseChar()}"

    /** [body] (a PNG) with [chunk] before its `IEND`. */
    private fun pngInsert(body: ByteArray, chunk: ByteArray): ByteArray {
        val iend = body.size - 12
        val out = ByteArrayOutputStream()
        out.write(body, 0, iend)
        out.write(chunk)
        out.write(body, iend, 12)
        return out.toByteArray()
    }

    private fun pngChunk(type: String, data: ByteArray): ByteArray {
        val out = ByteArrayOutputStream()
        val typeBytes = type.toByteArray(Charsets.US_ASCII)
        out.write(be32(data.size))
        out.write(typeBytes)
        out.write(data)
        val crc = java.util.zip.CRC32()
        crc.update(typeBytes)
        crc.update(data)
        out.write(be32(crc.value.toInt()))
        return out.toByteArray()
    }

    /** The chunks of a RIFF WebP, each as its FourCC and its payload. */
    private fun webpChunks(body: ByteArray): List<Pair<String, ByteArray>> {
        val chunks = ArrayList<Pair<String, ByteArray>>()
        var at = 12
        while (at + 8 <= body.size) {
            val fourCc = String(body, at, 4, Charsets.US_ASCII)
            val size = le32(body, at + 4)
            val end = minOf(body.size, at + 8 + size)
            chunks += fourCc to body.copyOfRange(at + 8, end)
            at += 8 + size + (size and 1)
        }
        return chunks
    }

    /**
     * [body] (a WebP) in the extended format with [extra] at its end; the extended header (`VP8X`)
     * is added when the file is in the simple format, with the canvas of its image.
     */
    private fun webpAppend(body: ByteArray, extra: ByteArray?): ByteArray {
        val chunks = webpChunks(body).toMutableList()
        val parts = ArrayList<ByteArray>()
        if (chunks.firstOrNull()?.first != "VP8X") {
            val (w, h, alpha) = canvas(chunks.first())
            val vp8x = ByteArray(10)
            vp8x[0] = if (alpha) 0x10 else 0
            for (i in 0 until 3) {
                vp8x[4 + i] = ((w - 1) ushr (8 * i)).toByte()
                vp8x[7 + i] = ((h - 1) ushr (8 * i)).toByte()
            }
            parts += chunk("VP8X", vp8x)
        }
        for ((fourCc, payload) in chunks) parts += chunk(fourCc, payload)
        if (extra != null) parts += extra
        return riff(parts)
    }

    /** The image's width, height and alpha from its first chunk (`VP8L` or `VP8 `). */
    private fun canvas(first: Pair<String, ByteArray>): Triple<Int, Int, Boolean> {
        val d = first.second
        return when (first.first) {
            "VP8L" -> {
                var bits = 0L
                for (i in 4 downTo 1) bits = (bits shl 8) or (d[i].toLong() and 0xFF)
                Triple((bits and 0x3FFF).toInt() + 1, ((bits ushr 14) and 0x3FFF).toInt() + 1, (bits ushr 28) and 1L == 1L)
            }

            "VP8 " -> Triple(
                ((d[6].toInt() and 0xFF) or ((d[7].toInt() and 0x3F) shl 8)),
                ((d[8].toInt() and 0xFF) or ((d[9].toInt() and 0x3F) shl 8)),
                false
            )

            else -> throw IllegalArgumentException("a WebP that starts with the chunk ${first.first}")
        }
    }

    private fun chunk(fourCc: String, data: ByteArray): ByteArray {
        val out = ByteArrayOutputStream()
        out.write(fourCc.toByteArray(Charsets.US_ASCII))
        out.write(le32(data.size))
        out.write(data)
        if (data.size and 1 == 1) out.write(0)
        return out.toByteArray()
    }

    /** A RIFF WebP of [chunks] (each with its header and padding). */
    fun riff(chunks: List<ByteArray>): ByteArray {
        val size = 4 + chunks.sumOf { it.size }
        val out = ByteArrayOutputStream()
        out.write("RIFF".toByteArray(Charsets.US_ASCII))
        out.write(le32(size))
        out.write("WEBP".toByteArray(Charsets.US_ASCII))
        chunks.forEach { out.write(it) }
        return out.toByteArray()
    }

    private fun le32(v: Int) = byteArrayOf(v.toByte(), (v ushr 8).toByte(), (v ushr 16).toByte(), (v ushr 24).toByte())

    private fun le32(b: ByteArray, at: Int) =
        (b[at].toInt() and 0xFF) or ((b[at + 1].toInt() and 0xFF) shl 8) or ((b[at + 2].toInt() and 0xFF) shl 16) or
            ((b[at + 3].toInt() and 0xFF) shl 24)

    private fun be32(v: Int) = byteArrayOf((v ushr 24).toByte(), (v ushr 16).toByte(), (v ushr 8).toByte(), v.toByte())
}

/**
 * A lossless WebP of any pixels (RFC 9649), for step 15's `a pixel of`: a VP8L bitstream without
 * transforms, colour cache or meta prefix codes, with one prefix code per channel over the values
 * that occur, all of nearly equal length (a complete code), and no backward references. The
 * harness's own: it uses nothing of the app. A unit test decodes it with the platform's decoder.
 */
object Lossless {
    /** The WebP of [width] × [height] px of [argb] (`0xAARRGGBB`, row by row). */
    fun encode(width: Int, height: Int, argb: IntArray): ByteArray {
        require(width in 1..16384 && height in 1..16384 && argb.size == width * height) { "VP8L holds 1 to 16384 px a side" }
        val bits = Bits()
        bits.write(0x2F, 8)
        bits.write(width - 1, 14)
        bits.write(height - 1, 14)
        bits.write(if (argb.any { it ushr 24 != 0xFF }) 1 else 0, 1)
        bits.write(0, 3) // version 0
        bits.write(0, 1) // no transform
        bits.write(0, 1) // no colour cache
        bits.write(0, 1) // no meta prefix codes
        val green = Code(280, argb.map { it shr 8 and 0xFF })
        val red = Code(256, argb.map { it shr 16 and 0xFF })
        val blue = Code(256, argb.map { it and 0xFF })
        val alpha = Code(256, argb.map { it ushr 24 })
        val distance = Code(40, listOf(0))
        for (code in listOf(green, red, blue, alpha, distance)) code.writeTo(bits)
        for (p in argb) {
            green.emit(bits, p shr 8 and 0xFF)
            red.emit(bits, p shr 16 and 0xFF)
            blue.emit(bits, p and 0xFF)
            alpha.emit(bits, p ushr 24)
        }
        val data = bits.bytes()
        val out = ByteArrayOutputStream()
        out.write("VP8L".toByteArray(Charsets.US_ASCII))
        out.write(byteArrayOf(data.size.toByte(), (data.size ushr 8).toByte(), (data.size ushr 16).toByte(), (data.size ushr 24).toByte()))
        out.write(data)
        if (data.size and 1 == 1) out.write(0)
        return Bodies.riff(listOf(out.toByteArray()))
    }

    /** The order in which the code length code's lengths are written (RFC 9649 3.7.2.1.2). */
    private val ORDER = intArrayOf(17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15)

    /** A prefix code over [alphabet] symbols for the values in [values]. */
    private class Code(private val alphabet: Int, values: List<Int>) {
        private val symbols = values.toSortedSet().toList()
        private val lengths = IntArray(alphabet)
        private val codes = IntArray(alphabet)

        init {
            val k = symbols.size
            if (k >= 2) {
                var l = 1
                while ((1 shl l) < k) l++
                val shorter = (1 shl l) - k // these take l − 1 bits, the others l: a complete code
                symbols.forEachIndexed { i, s -> lengths[s] = if (i < shorter) l - 1 else l }
                canonical(lengths, codes)
            }
        }

        fun writeTo(bits: Bits) {
            val k = symbols.size
            if (k <= 2) {
                bits.write(1, 1) // simple code
                bits.write(k - 1, 1)
                val first = symbols[0]
                if (first < 2) {
                    bits.write(0, 1)
                    bits.write(first, 1)
                } else {
                    bits.write(1, 1)
                    bits.write(first, 8)
                }
                if (k == 2) bits.write(symbols[1], 8)
                return
            }
            bits.write(0, 1) // normal code
            // The code length code over the lengths that occur: a complete code of 1 or 2 bits.
            val used = (0 until alphabet).map { lengths[it] }.toSortedSet().toList()
            val lengthOfLength = IntArray(19)
            when (used.size) {
                1 -> lengthOfLength[used[0]] = 1
                2 -> used.forEach { lengthOfLength[it] = 1 }
                else -> used.forEachIndexed { i, u -> lengthOfLength[u] = if (i == 0) 1 else 2 }
            }
            val codeOfLength = IntArray(19)
            canonical(lengthOfLength, codeOfLength)
            bits.write(19 - 4, 4)
            for (i in ORDER) bits.write(lengthOfLength[i], 3)
            bits.write(0, 1) // max_symbol: the whole alphabet
            for (s in 0 until alphabet) {
                if (used.size > 1) huffman(bits, codeOfLength[lengths[s]], lengthOfLength[lengths[s]])
            }
        }

        fun emit(bits: Bits, symbol: Int) {
            when (symbols.size) {
                1 -> Unit
                2 -> bits.write(if (symbol == symbols[0]) 0 else 1, 1)
                else -> huffman(bits, codes[symbol], lengths[symbol])
            }
        }
    }

    /** Canonical codes for [lengths] (as DEFLATE and VP8L assign them: by length, then by symbol). */
    private fun canonical(lengths: IntArray, codes: IntArray) {
        val max = lengths.maxOrNull() ?: 0
        val count = IntArray(max + 1)
        for (l in lengths) if (l > 0) count[l]++
        val next = IntArray(max + 2)
        var code = 0
        for (l in 1..max) {
            code = (code + count[l - 1]) shl 1 // count[0] is 0: unused symbols take no code
            next[l] = code
        }
        for (s in lengths.indices) {
            val l = lengths[s]
            if (l > 0) codes[s] = next[l]++
        }
    }

    /** A code of [length] bits, its first bit first (VP8L reads prefix codes from their first bit). */
    private fun huffman(bits: Bits, code: Int, length: Int) {
        for (i in length - 1 downTo 0) bits.write(code ushr i and 1, 1)
    }

    /** Bits, least significant first, as VP8L reads them. */
    private class Bits {
        private val out = ByteArrayOutputStream()
        private var current = 0
        private var used = 0

        fun write(value: Int, count: Int) {
            for (i in 0 until count) {
                current = current or ((value ushr i and 1) shl used)
                used++
                if (used == 8) {
                    out.write(current)
                    current = 0
                    used = 0
                }
            }
        }

        fun bytes(): ByteArray {
            if (used > 0) {
                out.write(current)
                current = 0
                used = 0
            }
            return out.toByteArray()
        }
    }
}
