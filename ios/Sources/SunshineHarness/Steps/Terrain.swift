import SunshineAgent
import SunshineCore

/// The steps of STEPS 6.3: the terrain (20 to 22), stated horizons (23, 24) and the stated sun (202).
/// The terrain is the elevation server's, so that the app requests and decodes real tiles (QA-6);
/// horizons and the sun reach the app through the hook's overrides (STEPS 4.6 items 5 and 7).
/// Package 07.
extension Registry {
  mutating func terrain() {
    define(20, "height") { world, _, args in world.servers.terrain = PlainTerrain(height: try args.metres(0)) }
    define(21, "position") { world, _, args in
      world.servers.terrain = SyntheticTiles(try TerrainTable.shape(args.table, around: try args.position(0)))
    }
    define(22, "sets") { world, _, args in
      world.servers.terrain = try PinnedTileSets(try args.texts(0), testdata: try PinnedTileSets.testdata())
    }
    define(23, "position", "angle") { world, _, args in
      try await world.tell(.horizon(at: try args.position(0), TerrainTable.horizon(at: try args.angle(1))))
    }
    define(24, "position") { world, _, args in
      try await world.tell(.horizon(at: try args.position(0), try TerrainTable.horizon(args.table)))
    }
    define(202, "angle", "angle") { world, _, args in
      try await world.tell(.sun(TerrainTable.sun(azimuth: try args.angle(0), elevation: try args.angle(1))))
    }
  }
}
