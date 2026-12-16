package sunshine.harness.world

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode
import sunshine.app.platform.PlatformDecoder

/**
 * The world's uniform tiles decode with the app's own decoder (TERR-1, SRC-1): the plain terrain's
 * WebP at exactly its height, the map's PNG white.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class WebpWriterTest {
    @Test
    fun terrariumHeightsRoundTrip() {
        assertEquals(0xFF81F400.toInt(), Terrarium.argb(500.0))
        for (h in listOf(-32768.0, -10.5, 0.0, 500.0, 568.25, 4807.99609375, 9000.0)) {
            assertEquals(h, Terrarium.height(Terrarium.argb(h)), 0.0)
        }
    }

    @Test
    fun thePlainTerrainDecodesAt500mInEveryPixel() {
        val pixels = PlatformDecoder().decode(Terrain().tile(sunshine.harness.geo.TileKeyH(12, 2137, 1445))!!)
        assertNotNull(pixels)
        assertEquals(512 * 512, pixels!!.size)
        for (p in pixels) assertEquals(500.0, Terrarium.height(p), 0.0)
    }

    @Test
    fun anyUniformColourDecodesExactlyWithItsAlpha() {
        for (argb in listOf(0xFF000000.toInt(), 0xFFFFFFFF.toInt(), 0x80123456.toInt(), 0x00000000, Terrarium.argb(4807.5))) {
            val image = PlatformDecoder().decodeImage(WebpWriter.uniform(3, 5, argb))
            assertNotNull(image)
            assertEquals(3, image!!.width)
            assertEquals(5, image.height)
            for (p in image.pixels) assertEquals(Integer.toHexString(argb), Integer.toHexString(p))
        }
    }

    @Test
    fun theMapTileIsAWhitePng() {
        val image = PlatformDecoder().decodeImage(Png.uniform(256, 256, 0xFFFFFF))
        assertNotNull(image)
        assertEquals(256, image!!.width)
        for (p in image.pixels) assertEquals(0xFFFFFFFF.toInt(), p)
    }
}
