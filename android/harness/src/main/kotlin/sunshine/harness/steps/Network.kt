package sunshine.harness.steps

import sunshine.harness.geo.Position
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.Count
import sunshine.harness.run.Defect
import sunshine.harness.run.InstantSpec
import sunshine.harness.run.Registry
import sunshine.harness.run.RequestKind
import sunshine.harness.run.RequestRef
import sunshine.harness.run.RequestsSpec
import sunshine.harness.run.StepContext
import sunshine.harness.run.Tolerance
import sunshine.harness.world.LoggedRequest
import sunshine.harness.world.RequestChecks
import sunshine.harness.world.Rules
import sunshine.harness.world.Servers
import sunshine.harness.world.World

/**
 * The network's steps (package 05; STEPS.md 6.2 and 6.13): the device's network (5 to 7), the
 * servers' answer rules (8 to 19, kept by [Rules]) and the request checks (163 to 176 and 262),
 * which read the harness's own request log ([RequestChecks]), never what the app says it sent.
 * Checks read the log at idle and never wait (5.2); each failure names what was expected and what
 * the log holds.
 */
fun networkSteps(r: Registry) = NetworkSteps.register(r)

private object NetworkSteps {
    /** The device's network as steps 5 to 7 set it. */
    private enum class Net(val words: String) {
        ONLINE("online"),
        MOBILE("online through mobile data"),
        NO_INTERNET("connected to a network without internet access"),
        OFFLINE("offline")
    }

    fun register(r: Registry) {
        // Steps 5 to 7 on the JVM are a model (STEPS.md 4.8): `JvmRadio` sets the default network of
        // Robolectric's ConnectivityManager (Wi-Fi validated and not metered; mobile data, validated
        // and metered; Wi-Fi without VALIDATED; none) and sends the callbacks that Android documents
        // for each change, a registration's first ones included. On the emulator the device's radio
        // sets the harness's SimulatedConnectivity (design D9 gap 2). The servers see the world's
        // network either way.

        // 5 `the device is/goes online/offline`.
        r.step(5) { network(this, alt(0) == "goes", if (alt(1) == "online") Net.ONLINE else Net.OFFLINE) }

        // 6 `the device is/goes online through mobile data`.
        r.step(6) { network(this, alt(0) == "goes", Net.MOBILE) }

        // 7 `the device is/goes connected to a network without internet access`.
        r.step(7) { network(this, alt(0) == "goes", Net.NO_INTERNET) }

        // 8 `{requests} is/are answered with HTTP {n}( and the header {text})`.
        r.step(8) {
            val code = whole(this, 1, "an HTTP status")
            val header = if (has(2)) headerWithValue(this, 2) else null
            give(this, Rules.Effect.Status(code, header))
        }

        // 9 `{requests} is/are answered after {duration}`.
        r.step(9) { give(this, Rules.Effect.Delay(param<Long>(1))) }

        // 10 `{requests} is/are not answered`.
        r.step(10) { give(this, Rules.Effect.Hold) }

        // 11 `{requests} is/are not accepted`.
        r.step(11) { give(this, Rules.Effect.Refuse) }

        // 12 `{requests} fail/fails with a network error`.
        r.step(12) { give(this, Rules.Effect.NetworkError) }

        // 13 `the held requests to {server} are answered`: by their other rules, now.
        r.step(13) {
            val server = param<String>(0)
            val holding = world.servers.heldRequests().filter { it.server == server }
            if (holding.isEmpty() && !world.rules.hasHeld(server)) {
                fail("`$server` has held no request in this scenario (step 10), so there is nothing to answer")
            }
            run.appCode { world.servers.release(server) }
        }

        // 14 `{requests} is/are answered normally again`.
        r.step(14) {
            val requests = param<RequestsSpec>(0)
            try {
                world.rules.normalAgain(requests)
            } catch (e: IllegalArgumentException) {
                fail(e.message ?: e.toString())
            }
        }

        // 15 `{requests} is/are answered with {defect}`.
        r.step(15) { give(this, Rules.Effect.Defective(param<Defect>(1))) }

        // 16 `{requests} is/are answered with the header {text}`.
        r.step(16) { give(this, headerWithValue(this, 1)) }

        // 17 `{requests} is/are answered with files of {n} KiB`.
        r.step(17) { give(this, Rules.Effect.Size(whole(this, 1, "a size in KiB"))) }

        // 18 `{requests} is/are answered with these places:`.
        r.step(18) {
            val body =
                try {
                    Rules.places(table)
                } catch (e: IllegalArgumentException) {
                    fail("the places cannot be read: ${e.message}")
                }
            give(this, Rules.Effect.Places(body))
        }

        // 19 `the map/elevation tile {key} changes on the server`.
        r.step(19) {
            val server = if (alt(0) == "map") Servers.MAP else Servers.ELEVATION
            try {
                world.rules.change(server, param<TileKeyH>(0))
            } catch (e: IllegalArgumentException) {
                fail(e.message ?: e.toString())
            }
        }

        // 163 `{count} {request-kind} has/have been sent( between {instant} and {instant})`.
        r.step(163) {
            val count = param<Count>(0)
            val kind = param<RequestKind>(1)
            var from: Long? = null
            var to: Long? = null
            var range = ""
            if (has(2)) {
                from = instant(this, 2)
                to = instant(this, 3)
                expect(from <= to) { "the range from ${arg(2).text} to ${arg(3).text} ends before it starts" }
                range = " between ${arg(2).text} and ${arg(3).text}"
            }
            val (n, matching) = RequestChecks.sent(world.log.all(), kind, from, to)
            if (!count.holds(n)) {
                val what = if (kind is RequestKind.DifferentTiles) "different tiles were requested" else "such requests have been sent"
                fail("$n $what$range, expected ${arg(0).text}: ${RequestChecks.describe(matching, world.clock.startMs)}")
            }
        }

        // 164 `a request to {text} has been sent`: one with exactly that address.
        r.step(164) {
            val address = param<String>(0)
            val all = world.log.all()
            if (all.none { it.url == address }) {
                val host = address.substringAfter("://").substringBefore('/')
                val near = all.filter { it.host == host.lowercase() }
                fail(
                    "no request to `$address` has been sent; the requests to `$host`: " +
                        RequestChecks.describe(near, world.clock.startMs)
                )
            }
        }

        // 165 `every request to {server} has an address of the form {text}`.
        r.step(165) {
            val server = param<String>(0)
            val form = param<String>(1)
            val pattern = RequestChecks.form(form)
            val requests = world.log.of(RequestKind.ToServer(server))
            expect(requests.isNotEmpty()) { "no request to `$server` has been sent, so none has an address of the form `$form`" }
            val others = requests.filter { !pattern.matches(it.url) }
            if (others.isNotEmpty()) {
                fail(
                    "${others.size} of ${requests.size} requests to `$server` have another address than the form `$form`: " +
                        RequestChecks.describe(others, world.clock.startMs)
                )
            }
        }

        // 166 `{request} was {text}`: its address exactly.
        r.step(166) {
            val request = request(this, 0)
            val address = param<String>(1)
            if (request.url != address) fail("${arg(0).text} was `${request.url}`, expected `$address`")
        }

        // 167 `{request} was sent at {instant}( {tolerance})`: exactly unless a tolerance is given.
        r.step(167) {
            val request = request(this, 0)
            val at = instant(this, 1)
            val toleranceMs = if (has(2)) timeTolerance(this, param<Tolerance>(2)) else 0.0
            val off = request.sentMs - at
            if (Math.abs(off.toDouble()) > toleranceMs) {
                val elapsed = param<InstantSpec>(1) is InstantSpec.Elapsed
                fail(
                    "${arg(0).text} was sent at ${RequestChecks.seconds(request.sentMs - world.clock.startMs)}, expected ${arg(1).text}" +
                        (if (has(2)) " ${arg(2).text}" else "") +
                        (if (elapsed) "" else " (at ${RequestChecks.seconds(at - world.clock.startMs)})")
                )
            }
        }

        // 168 `{request} was sent at least {duration} after {request}`.
        r.step(168) {
            val later = request(this, 0)
            val minMs = param<Long>(1)
            val earlier = request(this, 2)
            val gap = later.sentMs - earlier.sentMs
            // At the same instant, the log's order says which was sent after the other.
            val after = gap > minMs || (gap == minMs && (minMs > 0 || later.number > earlier.number))
            if (!after) {
                val actual = when {
                    later === earlier -> "is the same request as"
                    gap < 0 -> "was sent ${RequestChecks.seconds(-gap)} before"
                    gap == 0L -> "was sent at the same instant and before"
                    else -> "was sent ${RequestChecks.seconds(gap)} after"
                }
                fail(
                    "${arg(0).text} (${RequestChecks.describe(later, world.clock.startMs)}) $actual " +
                        "${arg(
                            2
                        ).text} (${RequestChecks.describe(earlier, world.clock.startMs)}), expected at least ${arg(1).text} after it"
                )
            }
        }

        // 169 `the requests for the map tile {key} were sent at least {duration} apart, each gap longer than the one before`.
        r.step(169) {
            val key = param<TileKeyH>(0)
            val minMs = param<Long>(1)
            val requests = world.log.of(RequestKind.ForTile(Servers.MAP, key))
            expect(requests.size >= 2) {
                "${requests.size} request${if (requests.size == 1) "" else "s"} for the map tile `$key` " +
                    "${if (requests.size == 1) "was" else "were"} sent, so there is no gap between them"
            }
            val gaps = requests.zipWithNext { a, b -> b.sentMs - a.sentMs }
            val written = gaps.joinToString(", ") { RequestChecks.seconds(it) }
            gaps.forEachIndexed { i, gap ->
                if (gap <
                    minMs
                ) {
                    fail(
                        "the requests for the map tile `$key` were sent with the gaps $written: gap ${i + 1} is shorter than ${arg(
                            1
                        ).text}"
                    )
                }
                if (i > 0 && gap <= gaps[i - 1]) {
                    fail(
                        "the requests for the map tile `$key` were sent with the gaps $written: gap ${i + 1} is not longer than the one before"
                    )
                }
            }
        }

        // 170 `every/no request to {server} carried the header {text}`.
        r.step(170) {
            val every = alt(0) == "every"
            val server = param<String>(0)
            val spec = header(this, 1)
            val requests = world.log.of(RequestKind.ToServer(server))
            if (every) {
                expect(requests.isNotEmpty()) { "no request to `$server` has been sent, so none carried the header $spec" }
                val without = requests.filter { !RequestChecks.carries(it, spec) }
                if (without.isNotEmpty()) {
                    fail(
                        "${without.size} of ${requests.size} requests to `$server` did not carry the header $spec: " +
                            without.take(3).joinToString("; ") {
                                "${RequestChecks.describe(it, world.clock.startMs)} carried ${headersOf(it, spec.name)}"
                            }
                    )
                }
            } else {
                val with = requests.filter { RequestChecks.carries(it, spec) }
                if (with.isNotEmpty()) {
                    fail(
                        "${with.size} of ${requests.size} requests to `$server` carried the header $spec, expected none: " +
                            with.take(3).joinToString("; ") {
                                "${RequestChecks.describe(it, world.clock.startMs)} carried ${headersOf(it, spec.name)}"
                            }
                    )
                }
            }
        }

        // 171 `every request to {server} carried a header {text} that starts with {text}`.
        r.step(171) {
            val server = param<String>(0)
            val name = param<String>(1)
            val prefix = placeholdersIn(this, param<String>(2))
            val requests = world.log.of(RequestKind.ToServer(server))
            expect(requests.isNotEmpty()) { "no request to `$server` has been sent, so none carried a header `$name`" }
            val without = requests.filter { r -> r.headers.none { it.key.equals(name, ignoreCase = true) && it.value.startsWith(prefix) } }
            if (without.isNotEmpty()) {
                fail(
                    "${without.size} of ${requests.size} requests to `$server` carried no header `$name` that starts with `$prefix`: " +
                        without.take(3).joinToString("; ") {
                            "${RequestChecks.describe(it, world.clock.startMs)} carried ${headersOf(it, name)}"
                        }
                )
            }
        }

        // 172 `{request} carried the/no header {text}`.
        r.step(172) {
            val request = request(this, 0)
            val carried = alt(0) == "the"
            val spec = header(this, 1)
            val has = RequestChecks.carries(request, spec)
            if (carried && !has) fail("${arg(0).text} carried ${headersOf(request, spec.name)}, expected the header $spec")
            if (!carried && has) fail("${arg(0).text} carried ${headersOf(request, spec.name)}, expected no header $spec")
        }

        // 174 `at most {n} requests to {server} were in progress at the same time`: in the whole scenario.
        r.step(174) {
            val n = whole(this, 0, "a number of requests")
            val server = param<String>(1)
            val most = RequestChecks.mostAtOnce(world.log.of(RequestKind.ToServer(server)))
            if (most.size > n) {
                fail(
                    "${most.size} requests to `$server` were in progress at the same time, expected at most $n: " +
                        RequestChecks.describe(most, world.clock.startMs)
                )
            }
        }

        // 175 `at most {n} requests to {server} were sent in any {duration} window`: within each launch.
        r.step(175) {
            val n = whole(this, 0, "a number of requests")
            val server = param<String>(1)
            val windowMs = param<Long>(2)
            expect(windowMs > 0) { "a window of ${arg(2).text} holds no request" }
            val busiest = RequestChecks.busiestWindow(world.log.of(RequestKind.ToServer(server)), windowMs)
            if (busiest.size > n) {
                fail(
                    "${busiest.size} requests to `$server` were sent in a window of ${arg(2).text} " +
                        "from ${RequestChecks.seconds(busiest.first().sentMs - world.clock.startMs)}, expected at most $n: " +
                        RequestChecks.describe(busiest, world.clock.startMs)
                )
            }
        }

        // 176 `no request contained the coordinates of {position}`: neither coordinate with 2 or more decimals.
        r.step(176) {
            val position = param<Position>(0)
            for (request in world.log.all()) {
                val found = RequestChecks.coordinatesIn(request, position) ?: continue
                fail(
                    "${RequestChecks.describe(request, world.clock.startMs)} contained a coordinate of ${arg(0).text} " +
                        "(${position.lat}, ${position.lon}): $found"
                )
            }
        }

        // 262 `{request} had the query parameters:` (columns `name`, `value`).
        r.step(262) {
            val request = request(this, 0)
            val rows = table
            expect(rows.isNotEmpty() && rows[0] == listOf("name", "value")) {
                "the table's header is ${rows.firstOrNull()?.joinToString(" | ") ?: "missing"}, expected `name | value`"
            }
            val expected = rows.drop(1).map { it[0] to it[1] }
            val names = expected.map { it.first }
            expect(names.toSet().size == names.size) { "the table names a parameter twice: ${names.joinToString(", ")}" }
            val problem = RequestChecks.parametersDiffer(request.url, expected)
            if (problem != null) fail("${arg(0).text} (`${request.url}`) had other query parameters: $problem")
        }
    }

    // --- the device's network ----------------------------------------------------------------------

    private fun current(world: World): Net = when (world.network) {
        World.Network.OFFLINE -> Net.OFFLINE
        World.Network.NO_INTERNET -> Net.NO_INTERNET
        World.Network.ONLINE -> if (world.rules.mobileData) Net.MOBILE else Net.ONLINE
    }

    /**
     * Steps 5 to 7: the servers see the new network first, then the device's platform reports it
     * (the radio), so that a request that the app sends on the report meets the network it reports.
     * `goes` is a change: it fails when the device already is so.
     */
    private fun network(c: StepContext, goes: Boolean, to: Net) {
        val from = current(c.world)
        if (goes && from == to) c.fail("the device is already ${to.words}, so it cannot go ${to.words}")
        c.world.network = when (to) {
            Net.ONLINE, Net.MOBILE -> World.Network.ONLINE
            Net.NO_INTERNET -> World.Network.NO_INTERNET
            Net.OFFLINE -> World.Network.OFFLINE
        }
        c.world.rules.mobileData = to == Net.MOBILE
        val radio = c.device.radio
        c.run.appCode {
            when (to) {
                Net.ONLINE -> radio.online()
                Net.MOBILE -> radio.metered(true)
                Net.NO_INTERNET -> radio.noInternet()
                Net.OFFLINE -> radio.offline()
            }
        }
    }

    // --- rules ---------------------------------------------------------------------------------------

    /** Gives the rule [effect] to the requests of parameter 0. */
    private fun give(c: StepContext, effect: Rules.Effect) {
        val requests = c.param<RequestsSpec>(0)
        try {
            c.world.rules.give(requests, effect)
        } catch (e: IllegalArgumentException) {
            c.fail(e.message ?: e.toString())
        }
    }

    /** A header `Name: value` of parameter [i], as a rule adds it. */
    private fun headerWithValue(c: StepContext, i: Int): Rules.Effect.Header {
        val spec = header(c, i)
        val value = spec.value ?: c.fail("the header ${c.arg(i).text} has no value: a server sends `Name: value`")
        return Rules.Effect.Header(spec.name, value)
    }

    // --- parameters ----------------------------------------------------------------------------------

    /** Parameter [i], a `{n}`, as a whole number. */
    private fun whole(c: StepContext, i: Int, what: String): Int {
        val n = c.param<Double>(i)
        if (n != Math.floor(n) || n < 0 || n > Int.MAX_VALUE) c.fail("${c.arg(i).text} is not a whole number, as $what is")
        return n.toInt()
    }

    /** The instant of parameter [i]; a request that it names must have been sent. */
    private fun instant(c: StepContext, i: Int): Long {
        val spec = c.param<InstantSpec>(i)
        return c.world.clock.resolve(spec, c.world.log)
            ?: c.fail("${c.arg(i).text} names a request that has not been sent, so the instant is unknown")
    }

    /** The request of parameter [i]; it must have been sent. */
    private fun request(c: StepContext, i: Int): LoggedRequest {
        val ref = c.param<RequestRef>(i)
        return c.world.log.find(ref) ?: c.fail("${c.arg(i).text} has not been sent: no such request is in the log")
    }

    /** A tolerance of a time (step 167) in ms. */
    private fun timeTolerance(c: StepContext, t: Tolerance): Double = when (t.unit) {
        "ms" -> t.value
        "s" -> t.value * 1000
        "min" -> t.value * 60_000
        else -> c.fail("${c.arg(2).text} is no tolerance of a time: it is in ms, s or min")
    }

    /** The header of parameter [i], its placeholders replaced (STEPS.md 3.2). */
    private fun header(c: StepContext, i: Int): RequestChecks.HeaderSpec {
        val text = c.param<String>(i)
        return try {
            RequestChecks.header(text, if ('<' in text) RequestChecks.placeholders(c.device.process.app) else emptyMap())
        } catch (e: IllegalArgumentException) {
            c.fail(e.message ?: e.toString())
        }
    }

    private fun placeholdersIn(c: StepContext, text: String): String = try {
        RequestChecks.substitute(text, if ('<' in text) RequestChecks.placeholders(c.device.process.app) else emptyMap())
    } catch (e: IllegalArgumentException) {
        c.fail(e.message ?: e.toString())
    }

    /** What a request carried of the header [name], for a sentence. */
    private fun headersOf(request: LoggedRequest, name: String): String {
        val values = request.headers.filterKeys { it.equals(name, ignoreCase = true) }
        return if (values.isEmpty()) "no header `$name`" else values.entries.joinToString(", ") { "`${it.key}: ${it.value}`" }
    }
}
