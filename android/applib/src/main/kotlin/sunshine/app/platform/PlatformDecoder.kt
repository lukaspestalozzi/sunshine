package sunshine.app.platform

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import sunshine.core.TileDecoder

/**
 * The platform's image decoder for elevation tiles (TERR-1, design D1): `BitmapFactory` with
 * unpremultiplied alpha, no density scaling and ARGB_8888, and no colour space asked for, so that
 * a tile without a colour profile is read without conversion. Spike S3 showed it bit-exact with
 * libwebp on all 1057 pinned tiles.
 */
class PlatformDecoder : TileDecoder {
    /**
     * The pixels of a 512 × 512 px tile, row by row; null for anything else. The size is read from
     * the header first, so that no pixels of a tile of another size are allocated.
     */
    override fun decode(bytes: ByteArray): IntArray? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        if (bounds.outWidth != TILE_PX || bounds.outHeight != TILE_PX) return null
        val image = decodeImage(bytes) ?: return null
        return if (image.width == TILE_PX && image.height == TILE_PX) image.pixels else null
    }

    /** Any image the platform decodes, with its size; null when the bytes do not decode. */
    fun decodeImage(bytes: ByteArray): DecodedImage? {
        val options =
            BitmapFactory.Options().apply {
                inPremultiplied = false
                inScaled = false
                inPreferredConfig = Bitmap.Config.ARGB_8888
            }
        val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options) ?: return null
        try {
            val pixels = IntArray(bitmap.width * bitmap.height)
            bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
            return DecodedImage(bitmap.width, bitmap.height, pixels)
        } finally {
            bitmap.recycle()
        }
    }

    /** A decoded image: its size in px and its ARGB pixels, row by row. */
    class DecodedImage(val width: Int, val height: Int, val pixels: IntArray)

    private companion object {
        const val TILE_PX = 512
    }
}
