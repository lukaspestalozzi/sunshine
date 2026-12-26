package com.sunshine.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import java.util.concurrent.CompletableFuture
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/** The gate against the tests' own tile server, without the page. */
@RunWith(AndroidJUnit4::class)
class GateTest {
    private fun ask(path: String): TileAnswer {
        val answer = CompletableFuture<TileAnswer>()
        Server.MAP.gate.get("${BuildConfig.MAP_SERVER}$path", answer::complete)
        return answer.get(20, TimeUnit.SECONDS)
    }

    /** The server closes a connection that rests for more than 5 s. The next request must not fail on it. */
    @Test
    fun aTileArrivesAfterARest() {
        TileServer.reset()
        assertTrue(ask("/11/1/1.png") is TileAnswer.Tile)
        Thread.sleep(8000)
        assertTrue(ask("/11/2/1.png") is TileAnswer.Tile)
    }

    /** NETW-4: the map's 20 and the elevation's 5 at the same time. */
    @Test
    fun eachServerHasItsOwnLimit() {
        TileServer.reset()
        TileServer.rule("delay" to 300)
        val all = Server.entries.flatMap { server -> List(40) { server to it } }
        val answers = CountDownLatch(all.size)
        for ((server, x) in all) server.gate.get(server.tile(12, x, 1)) { answers.countDown() }
        assertTrue(answers.await(30, TimeUnit.SECONDS))
        fun together(log: List<TileServer.Entry>) = log.maxOf { one -> log.count { it.start <= one.start && it.end!! > one.start } }
        val (map, elevation) = together(TileServer.log()) to together(TileServer.elevationLog())
        assertTrue("$map", map in 10..20)
        assertTrue("$elevation", elevation in 3..5)
    }
}
