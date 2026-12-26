package com.sunshine.app

import androidx.test.ext.junit.runners.AndroidJUnit4
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/** The gate against the tests' own tile server, without the page. */
@RunWith(AndroidJUnit4::class)
class GateTest {
    private fun ask(path: String): TileAnswer {
        val answer = CompletableFuture<TileAnswer>()
        gate.get("${BuildConfig.MAP_SERVER}$path", answer::complete)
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
}
