// Exact decoding of a lossless WebP tile in the browser (WEB-7, ELEV-2): no colour-space
// conversion, no premultiplied alpha, no resampling; the pixels are read back from an
// OffscreenCanvas of the image's own size.

export interface Rgba {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Decodes image bytes to RGBA; null when the browser cannot decode them. */
export async function decodeImage(bytes: Uint8Array, type = 'image/webp'): Promise<Rgba | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type }), {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
      imageOrientation: 'none',
    });
  } catch {
    return null;
  }
  try {
    const { width, height } = bitmap;
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, width, height, { colorSpace: 'srgb' });
    return { rgba: data.data, width, height };
  } catch {
    return null;
  } finally {
    bitmap.close();
  }
}
