// The tiles SHADE-5 allows an overlay at night to read (spec/cases/README.md 3.10,
// `shade5_tiles_only`): tiles of zoom z_v = min(14, floor(map zoom) + 2) covering the computed
// area (the visible area of DOM-13) grown on every side by one cell side and by one pixel of zoom
// z_v, and the coarser tiles that ELEV-4 reads in their place (down to zoom 12, each grown by one
// pixel of its own zoom, which its bilinear interpolation may need). Computed by the runner,
// independently of the app. Trust-critical (PROJ-3).

const CELL_PT: Record<string, number> = { Fast: 4, Normal: 2, Detailed: 1 };

function mercY(latDeg: number): number {
  const φ = (latDeg * Math.PI) / 180;
  return (1 - Math.log(Math.tan(φ) + 1 / Math.cos(φ)) / Math.PI) / 2;
}

export function shade5AllowedTiles(input: Record<string, any>, _appCellPt?: number): Set<string> {
  const zoom: number = input.zoom;
  const world = 512 * 2 ** zoom; // pt across the world at this map zoom (DOM-5)
  const cx = (input.lon + 180) / 360;
  const cy = mercY(input.lat);
  const c = CELL_PT[input.resolution];
  if (!c) throw new Error(`unknown resolution ${input.resolution}`);
  const zv = Math.min(14, Math.floor(zoom) + 2);
  const allowed = new Set<string>();
  for (let z = zv; z >= Math.min(zv, 12); z--) {
    const n = 2 ** z;
    const px = 1 / (512 * n); // one pixel of zoom z, in normalized Mercator units
    const growX = (input.width_pt / 2 + c) / world + px;
    const growY = (input.height_pt / 2 + c) / world + px;
    const x0 = Math.floor((cx - growX) * n);
    const x1 = Math.floor((cx + growX) * n);
    const y0 = Math.max(0, Math.floor((cy - growY) * n));
    const y1 = Math.min(n - 1, Math.floor((cy + growY) * n));
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) allowed.add(`${z}/${((x % n) + n) % n}/${y}`);
    }
  }
  return allowed;
}
