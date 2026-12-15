// The terrain interfaces of the app as the case runner uses them (design D4.2): those of
// core/terrain.ts itself, so that the runner's terrains (`SyntheticTerrain`, `PinnedSource`) are
// checked against the app's own types.

export type { RawTile, RawTileSource, Terrain } from '../../src/core/terrain.ts';
