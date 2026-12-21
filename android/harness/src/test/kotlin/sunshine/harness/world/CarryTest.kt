package sunshine.harness.world

import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import sunshine.harness.run.Json
import sunshine.harness.run.JsonObject

/** The world's parts of a checkpoint (change emulator-driver, stage 5, L12) go through JSON and come back as they were. */
class CarryTest {
    @Suppress("UNCHECKED_CAST")
    private fun through(value: Map<String, Any?>): JsonObject = JsonObject(Json.parse(Json.write(value)) as Map<String, Any?>, "carried")

    @Test
    fun theClockComesBackWithItsZonesAndItsStart() {
        val clock = WorldClock()
        clock.setDeviceZone(ZoneId.of("Asia/Tokyo"))
        clock.launched = true
        clock.s.set(1_766_400_000_000L)
        val again = WorldClock()
        again.resume(through(clock.carry()))
        assertEquals(clock.s.nowMs(), again.s.nowMs())
        assertEquals(clock.deviceZone, again.deviceZone)
        assertEquals(clock.s.zone(), again.s.zone())
        assertEquals(clock.startMs, again.startMs)
        assertTrue(again.launched)
    }

    @Test
    fun theRequestLogComesBackAndAnOpenRequestFailedWithTheProcess() {
        val log = RequestLog()
        log.process = { 1 }
        log.add(
            1_000L,
            "https://tile.opentopomap.org/13/4291/2384.png",
            "GET",
            mapOf("User-Agent" to "x")
        ).finish(RequestEnd.Answer(200), 1_200L)
        log.add(2_000L, "https://tiles.mapterhorn.com/12/2137/1445.webp", "GET", emptyMap())
        val again = RequestLog()
        again.resume(through(log.carry(3_000L)))
        val all = again.all()
        assertEquals(2, all.size)
        assertEquals(RequestEnd.Answer(200), all[0].end)
        assertEquals(RequestEnd.Failure("the app's process ended"), all[1].end)
        assertEquals(log.all().map { it.toString() }, all.map { it.toString() })
        // A process of the next phase is numbered after the earlier phases' processes.
        again.process = { 1 }
        assertEquals(2, again.add(4_000L, "https://tile.opentopomap.org/13/4291/2385.png", "GET", emptyMap()).process)
    }

    @Test
    fun theStorageComesBackAndAnArmedEndIsNotCarried() {
        val storage = WorldStorage()
        storage.store("the map tile 13/4291/2384")
        val again = WorldStorage()
        again.resume(through(storage.carry()))
        assertEquals(storage.stored, again.stored)
        storage.condition = StorageCondition.FULL
        try {
            storage.carry()
            fail("a storage condition is carried")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!.contains("condition"))
        }
    }
}
