/// A tile of a server.
struct TileId: Hashable {
    let z: Int
    let x: Int
    let y: Int
}

/// Tiles of one zoom that lie side by side. The numbers include both ends (REG-4).
struct TileRange {
    let z: Int
    let west: Int
    let north: Int
    let east: Int
    let south: Int

    var count: Int { (east - west + 1) * (south - north + 1) }

    /// From west to east, so that whoever goes through a large range can do it in steps.
    var columns: LazyMapSequence<ClosedRange<Int>, TileRange> {
        (west...east).lazy.map { TileRange(z: z, west: $0, north: north, east: $0, south: south) }
    }

    func contains(_ id: TileId) -> Bool {
        id.z == z && (west...east).contains(id.x) && (north...south).contains(id.y)
    }
}

/// The part of a region that comes from one server, in the order in which it is loaded.
struct RegionTiles {
    let id: Int
    let ranges: [TileRange]

    var count: Int { ranges.reduce(0) { $0 + $1.count } }

    var columns: LazySequence<FlattenSequence<LazyMapSequence<[TileRange], LazyMapSequence<ClosedRange<Int>, TileRange>>>> {
        ranges.lazy.flatMap(\.columns)
    }

    func contains(_ tile: TileId) -> Bool { ranges.contains { $0.contains(tile) } }
}
