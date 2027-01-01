import { pictureOf } from '../core/winter-map';
import type { Port } from '../platform/port';
import { MapTiles } from './tiles';

/**
 * The tiles of the Swiss winter map. Beyond its edge, its server gives a white picture: a tile there isn't asked for, and one on
 * the edge is cut, so that the page shows Fog behind (VIEW-15).
 */
export const winterTiles = (port: Pick<Port, 'tile'>) =>
  new MapTiles(
    async (...tile) => {
      const [z, x, y, signal] = tile;
      return pictureOf(z, x, y) === 'nothing' ? { kind: 'not published' } : port.tile('winter', z, x, y, signal);
    },
    (picture, ...tile) => {
      const corners = pictureOf(...tile);
      if (typeof corners === 'string') return picture;
      const { width, height } = picture;
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
      for (const [x, y] of corners) context.lineTo(x * width, y * height);
      context.clip();
      context.drawImage(picture, 0, 0);
      picture.close();
      return canvas.transferToImageBitmap();
    },
  );
