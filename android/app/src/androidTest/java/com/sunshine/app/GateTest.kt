package com.sunshine.app

import android.os.SystemClock
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketTimeoutException
import java.util.concurrent.CompletableFuture
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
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

    /** NETW-6: the elevation server has 20 s for its answer, but only 10 s for a connection. */
    @Test
    fun aServerThatCannotBeReachedFailsAfter10Seconds() {
        // It takes no connection, and once two wait, the phone answers no other one.
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
            val waiting = List(3) { Socket() }
            for (socket in waiting) {
                try {
                    socket.connect(server.localSocketAddress, 500)
                } catch (_: SocketTimeoutException) {
                    // This one waits in vain already.
                }
            }
            val start = SystemClock.elapsedRealtime()
            val answer = CompletableFuture<TileAnswer>()
            Server.ELEVATION.gate.get("http://127.0.0.1:${server.localPort}/1/2/3.webp", answer::complete)
            assertEquals(TileAnswer.Unavailable, answer.get(30, TimeUnit.SECONDS))
            val waited = SystemClock.elapsedRealtime() - start
            assertTrue("$waited", waited in 9_900..14_000)
            waiting.forEach(Socket::close)
        }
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
