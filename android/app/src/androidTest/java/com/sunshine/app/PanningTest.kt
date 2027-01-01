package com.sunshine.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import com.sunshine.app.Phone.Companion.report
import org.junit.Test
import org.junit.runner.RunWith

/** TEMPORARY: for how long the server counts more than five, and which request it is that ends late. */
@RunWith(AndroidJUnit4::class)
class PanningTest : PhoneTest() {
    @Test
    fun panManyTimes() {
        launchMap()
        phone.startScreenReader()
        repeat(2) { phone.pick("Zoom in"); phone.rest() }
        tilesArrive()
        val y = phone.freeMap
        repeat(20) { round ->
            TileServer.reset()
            TileServer.rule("path" to "webp$", "delay" to 250)
            val end = System.currentTimeMillis() + 30_000
            while (System.currentTimeMillis() < end) phone.fingers({ 340 - 300 * it to y - 200 * it }, ms = 120)
            val log = TileServer.elevationLog()
            val dropped = log.filter { it.status == null }
            val gaps = dropped.mapNotNull { one -> one.end?.let { ended -> log.filter { it.start >= ended - 3 }.minOfOrNull { it.start - ended } } }
            report("ROUND $round: ${log.size} tiles, ${dropped.size} dropped, next start after a drop in ms: ${gaps.filter { it <= 5 }.groupingBy { it }.eachCount().toSortedMap()}")
            for (one in log) {
                val open = log.filter { it.start <= one.start && (it.end ?: Long.MAX_VALUE) > one.start }
                if (open.size <= 5) continue
                val ends = open.sortedBy { it.end ?: Long.MAX_VALUE }
                val late = ends[open.size - 6]
                report("OVER ${open.size}: for ${late.end?.minus(one.start)} ms; ended by ${late.path} status ${late.status}, which took ${late.end?.minus(late.start)} ms; began ${one.path} status ${one.status}; all ${ends.map { "${one.start - it.start}/${it.end?.minus(one.start)}/${it.status}" }}")
            }
        }
    }
}
