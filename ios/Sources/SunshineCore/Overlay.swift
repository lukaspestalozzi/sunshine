// The cells of `Sun & shade` (OVL-3, OVL-4).
//
// A cell is in shade when the terrain towards the sun rises to the line of sight from the ground at
// its sample point to the sun's upper edge. Only that one line matters, not the horizon: so a cell
// follows it square by square like a horizon's ray (TERR-4, the same distances and zooms), and each
// tile's highest points, kept for blocks of its pixels, let it pass whole blocks and tiles that lie
// below it. A line ends where the terrain blocks it, or where it is above all terrain (TERR-5's bound).
//
// The cells of a row share the shape of their lines, because a direction's great circle has the same
// shape on the map at every longitude. Rows share nothing: the parts of a grid give the same cells.
import Foundation

/// The square cells that cover a map view. Their lattice is fixed to the world, so that two views
/// of the same zoom and cell share their cells.
public struct OverlayGrid: Hashable, Sendable, CellLattice {
  public let mapZoom: Double
  /// The side of a cell, in pt of the map.
  public let cellPt: Double
  /// The index of the first column and row, counted in cells from the world's north-west corner.
  public let firstColumn, firstRow: Int
  public let columns, rows: Int

  public init(centre: LatLon, mapZoom: Double, widthPt: Double, heightPt: Double, cellPt: Double) {
    let middle = worldPt(centre, mapZoom: mapZoom)
    let cells = { (middle: Double, size: Double) -> Range<Int> in
      let first = Int(((middle - size / 2) / cellPt).rounded(.down))
      return first..<max(first, Int(((middle + size / 2) / cellPt).rounded(.up)))
    }
    self.init(
      mapZoom: mapZoom, cellPt: cellPt, columns: cells(middle.x, widthPt), rows: cells(middle.y, heightPt))
  }

  private init(mapZoom: Double, cellPt: Double, columns: Range<Int>, rows: Range<Int>) {
    self.mapZoom = mapZoom
    self.cellPt = cellPt
    (firstColumn, firstRow) = (columns.lowerBound, rows.lowerBound)
    (self.columns, self.rows) = (columns.count, rows.count)
  }

  /// The grid in at most so many grids of whole rows, from the north. They can be computed at the
  /// same time; `OverlayCells(_:parts:)` joins them to what the whole grid gives.
  public func parts(_ count: Int) -> [OverlayGrid] {
    let count = max(1, min(count, rows))
    return (0..<count).map { n in
      OverlayGrid(
        mapZoom: mapZoom, cellPt: cellPt, columns: firstColumn..<firstColumn + columns,
        rows: firstRow + rows * n / count..<firstRow + rows * (n + 1) / count)
    }
  }

  public func cornerPt(column: Int, row: Int) -> (x: Double, y: Double) {
    (Double(firstColumn + column) * cellPt, Double(firstRow + row) * cellPt)
  }

  /// The cell's centre.
  public func samplePoint(column: Int, row: Int) -> LatLon {
    let corner = cornerPt(column: column, row: row)
    var p = latLon(worldPtX: corner.x + cellPt / 2, y: corner.y + cellPt / 2, mapZoom: mapZoom)
    // Around the 180° meridian, but not back from beyond the map's north and south edge, where
    // elevation is unknown (EARTH-2).
    if isOnMap(p) { p = clampToMap(p) }
    return p
  }
}

/// The states of a grid's cells for one position of the sun.
public struct OverlayCells: Sendable {
  public let grid: OverlayGrid
  /// The `SunState` of each cell, row by row from the north-west.
  public let states: [UInt8]

  public init(grid: OverlayGrid, states: [UInt8]) {
    self.grid = grid
    self.states = states
  }

  /// The cells of a grid from those of its `parts`, in their order.
  public init(_ grid: OverlayGrid, parts: [OverlayCells]) {
    precondition(parts.map(\.grid) == grid.parts(parts.count), "the parts are those of another grid")
    self.init(grid: grid, states: parts.flatMap(\.states))
  }
}

/// The cells of a grid; those that `reuse` has are taken from it, but for its unknown cells, which
/// are computed again. nil: cancelled.
public func computeOverlay(
  _ grid: OverlayGrid, sun: SunPosition, _ reader: any TerrainReader, reuse: OverlayCells?, cancel: CancelFlag
) -> OverlayCells? {
  if cancel.isCancelled { return nil }
  let count = grid.columns * grid.rows
  let edge = upperEdge(geometric: sun.geometricElevation)
  if isNight(upperEdge: edge) {
    return OverlayCells(grid: grid, states: [UInt8](repeating: SunState.shade.rawValue, count: count))
  }
  var states = [UInt8](repeating: SunState.unknown.rawValue, count: count)
  if let reuse { copy(reuse, to: grid, &states) }
  let plan = OverlayPlan(grid, azimuth: sun.azimuth, upperEdge: edge)
  var open: [OpenCell] = []
  open.reserveCapacity(count)
  for row in 0..<grid.rows where plan.isOnMap(row: row) {
    for column in 0..<grid.columns where states[row * grid.columns + column] == SunState.unknown.rawValue {
      open.append(OpenCell(column: Int32(column), row: Int32(row)))
    }
  }
  if open.isEmpty { return OverlayCells(grid: grid, states: states) }

  let relief = Relief(plan.frames, reader)
  if let stated = reader as? any StatedTerrain {
    open.removeAll { cell in
      let p = grid.samplePoint(column: Int(cell.column), row: Int(cell.row))
      return stated.groundHeight(p, demZoom: DistanceBand.all[0].zoom) == nil
    }
    for n in open.indices {
      let p = grid.samplePoint(column: Int(open[n].column), row: Int(open[n].row))
      open[n].stand(on: stated.groundHeight(p, demZoom: DistanceBand.all[0].zoom) ?? 0)
    }
  }
  while !open.isEmpty {
    // Every cell goes on until it needs a tile that was not read yet; then all of these tiles are read
    // together. So only tiles that a line really reaches are asked for (PRIN-4).
    let finished = relief.withPatches { patches in
      LinesOfSight(plan, relief, patches).follow(&open, &states, cancel)
    }
    if !finished { return nil }
    if !open.isEmpty { relief.load(cancel) }
  }
  return OverlayCells(grid: grid, states: states)
}

/// The elevation tiles that `computeOverlay` reads at most, the near ones first. It reads fewer,
/// because a line ends at the terrain that blocks it.
public func overlayTiles(_ grid: OverlayGrid, sun: SunPosition) -> [TileKey] {
  let edge = upperEdge(geometric: sun.geometricElevation)
  if isNight(upperEdge: edge) || grid.columns == 0 || grid.rows == 0 { return [] }
  return OverlayPlan(grid, azimuth: sun.azimuth, upperEdge: edge).tiles()
}

/// Copies the known cells that both grids have.
private func copy(_ cells: OverlayCells, to grid: OverlayGrid, _ states: inout [UInt8]) {
  let from = cells.grid
  guard from.mapZoom == grid.mapZoom, from.cellPt == grid.cellPt else { return }
  let (right, down) = (grid.firstColumn - from.firstColumn, grid.firstRow - from.firstRow)
  let columns = max(0, -right)..<max(0, -right, min(grid.columns, from.columns - right))
  for row in max(0, -down)..<max(0, -down, min(grid.rows, from.rows - down)) {
    let start = (row + down) * from.columns + right
    states.replaceSubrange(
      row * grid.columns + columns.lowerBound..<row * grid.columns + columns.upperBound,
      with: cells.states[start + columns.lowerBound..<start + columns.upperBound])
  }
}

/// A cell whose state is not known yet.
private struct OpenCell {
  let column: Int32
  let row: Int32
  /// Whether terrain that could block the sun is missing on the way so far.
  var gap = false
  /// The metres of its line that are done; 0: the ground height is not known yet.
  var done = 0.0
  /// The ground height.
  var eye = 0.0

  init(column: Int32, row: Int32) {
    self.column = column
    self.row = row
  }

  mutating func stand(on ground: Double) {
    eye = ground
    done = DistanceBand.all[0].from
  }
}

/// The side of a tile, and the shift that divides by it.
private let side = ElevationTile.side
private let sideShift = ElevationTile.side.trailingZeroBitCount

// MARK: Where the lines go

/// The tiles of one zoom around the lines: a rectangle, counted beyond the 180° meridian.
private struct Frame {
  let zoom: Int
  let left: Int
  let top: Int
  let columns: Int
  let rows: Int
  /// The place of its first tile among those of all frames.
  let first: Int
}

/// The lines of sight of a grid's cells.
private struct OverlayPlan {
  /// A part of every line, short enough that the great circle is a straight line in the pixels of its
  /// zoom. The parts are the same for every grid, so that a cell's state does not depend on its grid.
  struct Stretch {
    /// The index of its `DistanceBand`.
    let band: Int
    let from: Double
    let to: Double
  }

  /// A stretch of a row's lines, in pixels of its zoom from the corner of the zoom's frame.
  struct Track {
    /// From the cell's own column.
    var x: Double
    var y: Double
    let perMetre: (x: Double, y: Double)
    let metresPerColumn: Double
    let metresPerRow: Double
    /// Metres that take a line over a border.
    let nudge: Double

    init(from p: (x: Double, y: Double), to q: (x: Double, y: Double), metres: Double) {
      (x, y) = p
      perMetre = ((q.x - p.x) / metres, (q.y - p.y) / metres)
      metresPerColumn = perMetre.x == 0 ? .infinity : abs(1 / perMetre.x)
      metresPerRow = perMetre.y == 0 ? .infinity : abs(1 / perMetre.y)
      nudge = 0.001 * min(metresPerColumn, metresPerRow)
    }
  }

  let grid: OverlayGrid
  /// The tangent of the sun's upper edge.
  let tangent: Double
  let stretches: [Stretch]
  /// The stretches of each row.
  private(set) var tracks: [Track] = []
  private(set) var frames: [Frame] = []
  /// The columns' centres in pixels of each band's zoom from the corner of its frame, band by band.
  private(set) var columnPixels: [Double] = []
  /// The rows' centres in pixels of the first band's zoom from the corner of its frame.
  private(set) var rowPixels: [Double] = []
  /// H of TERR-5 for a cell is the higher one of its column's and its row's.
  let columnBounds: [Double]
  let rowBounds: [Double]

  init(_ grid: OverlayGrid, azimuth: Double, upperEdge: Double) {
    self.grid = grid
    tangent = tan(min(upperEdge, 89.9) * .pi / 180)
    let world = Double(side) * exp2(grid.mapZoom)
    let columns = (0..<grid.columns).map { (Double(grid.firstColumn + $0) + 0.5) * grid.cellPt / world }
    let rows = (0..<grid.rows).map { (Double(grid.firstRow + $0) + 0.5) * grid.cellPt / world }
    // The bound's area is a rectangle: a place inside it answers for the other coordinate.
    columnBounds = (0..<grid.columns).map {
      heightBound(at: LatLon(lat: 50, lon: grid.samplePoint(column: $0, row: 0).lon))
    }
    rowBounds = (0..<grid.rows).map { heightBound(at: LatLon(lat: grid.samplePoint(column: 0, row: $0).lat, lon: 0)) }

    // Nothing is lower than −1000 m (TERR-1): no line that reaches the bound goes further than this.
    let rise = (columnBounds + rowBounds).reduce(0, max) + 1000
    let end = 2 * rise / (tangent + (tangent * tangent + 4 * lineDrop * rise).squareRoot())
    stretches = zip([2, 2, 4, 16], DistanceBand.all).enumerated().flatMap { band, parts -> [Stretch] in
      let (count, distances) = parts
      let length = (distances.to - distances.from) / Double(count)
      return (0..<count).map { n in
        Stretch(
          band: band, from: distances.from + Double(n) * length,
          to: n == count - 1 ? distances.to : distances.from + Double(n + 1) * length)
      }.filter { $0.from < end }
    }
    guard let west = columns.first, let east = columns.last, !rows.isEmpty else { return }

    let (sinA, cosA) = (sin(azimuth * .pi / 180), cos(azimuth * .pi / 180))
    let turns = (stretches.map(\.from) + [stretches.last?.to ?? 0]).map { d in
      (sine: sin(d / Earth.radius), cosine: cos(d / Earth.radius))
    }
    let sizes = DistanceBand.all.map { Double(side << $0.zoom) }
    var boxes = DistanceBand.all.map { _ in PixelBox() }
    tracks.reserveCapacity(rows.count * stretches.count)
    for v in rows {
      let mercator = Double.pi * (1 - 2 * v)
      let (sinLat, cosLat) = (tanh(mercator), 1 / cosh(mercator))
      // The points of the great circle on a world of size 1, from the cell's meridian.
      let points = turns.map { turn -> (x: Double, y: Double) in
        let north = turn.sine * cosA
        let turnEast = atan2(turn.sine * sinA, turn.cosine * cosLat - north * sinLat)
        return (turnEast / (2 * .pi), (1 - atanh(turn.cosine * sinLat + north * cosLat) / .pi) / 2)
      }
      boxes[0].add(west * sizes[0], v * sizes[0])
      boxes[0].add(east * sizes[0], v * sizes[0])
      for (n, stretch) in stretches.enumerated() {
        let size = sizes[stretch.band]
        let (p, q) = (points[n], points[n + 1])
        let track = Track(
          from: (p.x * size, p.y * size - 0.5), to: (q.x * size, q.y * size - 0.5), metres: stretch.to - stretch.from)
        for x in [west, east] {
          boxes[stretch.band].add((x + p.x) * size, p.y * size)
          boxes[stretch.band].add((x + q.x) * size, q.y * size)
        }
        tracks.append(track)
      }
    }
    for (band, box) in zip(DistanceBand.all, boxes) {
      frames.append(box.frame(zoom: band.zoom, first: frames.last.map { $0.first + $0.columns * $0.rows } ?? 0))
    }
    let corners = frames.map { (x: Double($0.left * side), y: Double($0.top * side)) }
    for n in tracks.indices { tracks[n].y -= corners[stretches[n % stretches.count].band].y }
    columnPixels = zip(sizes, corners).flatMap { size, corner in columns.map { $0 * size - 0.5 - corner.x } }
    rowPixels = rows.map { $0 * sizes[0] - 0.5 - corners[0].y }
  }

  func isOnMap(row: Int) -> Bool { SunshineCore.isOnMap(grid.samplePoint(column: 0, row: row)) }

  /// The tiles under the view as it moves along the lines. The view is a rectangle; it is looked at
  /// every quarter of a tile, and the box around it at two such places holds what lies between them.
  func tiles() -> [TileKey] {
    var keys: [TileKey] = []
    var seen: Set<TileKey> = []
    let add = { (box: PixelBox, frame: Frame) in
      for j in box.rows {
        for i in box.columns {
          guard let key = tileKey(zoom: frame.zoom, x: frame.left + i, y: frame.top + j) else { continue }
          if seen.insert(key).inserted { keys.append(key) }
        }
      }
    }
    for (n, stretch) in stretches.enumerated() {
      let ends = [tracks[n], tracks[(grid.rows - 1) * stretches.count + n]]
      let xs = [columnPixels[stretch.band * grid.columns], columnPixels[(stretch.band + 1) * grid.columns - 1]]
      let corners = { (box: inout PixelBox, metres: Double) in
        for track in ends {
          for x in xs {
            box.add(x + track.x + track.perMetre.x * metres + 0.5, track.y + track.perMetre.y * metres + 0.5)
          }
        }
      }
      let metres = stretch.to - stretch.from
      let pixels = ends.map { max(abs($0.perMetre.x), abs($0.perMetre.y)) * metres }.reduce(0, max)
      let count = Int((pixels / Double(side / 4)).rounded(.up))
      for part in 0..<count {
        var box = PixelBox()
        if n == 0, part == 0 {
          for y in [rowPixels[0], rowPixels[grid.rows - 1]] { for x in xs { box.add(x + 0.5, y + 0.5) } }
        }
        corners(&box, metres * Double(part) / Double(count))
        corners(&box, metres * Double(part + 1) / Double(count))
        add(box, frames[stretch.band])
      }
    }
    return keys
  }
}

/// The drop of the line of sight over a distance d is `lineDrop` · d² (EARTH-3).
private let lineDrop = (1 - Earth.refraction) / (2 * Earth.radius)

/// A box around places, in pixels from the corner of the world or of a frame.
private struct PixelBox {
  private var low = (x: Double.infinity, y: Double.infinity)
  private var high = (x: -Double.infinity, y: -Double.infinity)

  mutating func add(_ x: Double, _ y: Double) {
    low = (min(low.x, x), min(low.y, y))
    high = (max(high.x, x), max(high.y, y))
  }

  /// The tiles that hold the pixels around its places.
  var columns: ClosedRange<Int> { Self.tiles(low.x, high.x) }
  var rows: ClosedRange<Int> { Self.tiles(low.y, high.y) }

  private static func tiles(_ low: Double, _ high: Double) -> ClosedRange<Int> {
    // Half a pixel to the pixel centres before and after, and what a border's nudge adds.
    let (first, last) = (Int((low - 0.6).rounded(.down)) >> sideShift, Int((high + 0.6).rounded(.down)) >> sideShift)
    return first...last
  }

  /// One frame of tiles; none, where nothing was added.
  func frame(zoom: Int, first: Int) -> Frame {
    guard low.x <= high.x else { return Frame(zoom: zoom, left: 0, top: 0, columns: 0, rows: 0, first: first) }
    // A line may pass far beyond the map's edge; there are no tiles there.
    let map = (0...(1 << zoom) - 1)
    let rows = rows.clamped(to: map)
    return Frame(
      zoom: zoom, left: columns.lowerBound, top: rows.lowerBound, columns: columns.count, rows: rows.count, first: first
    )
  }
}

/// The tile at a place counted beyond the 180° meridian; nil: beyond the map's edge.
private func tileKey(zoom: Int, x: Int, y: Int) -> TileKey? {
  (0..<1 << zoom).contains(y) ? TileKey(z: zoom, x: x & (1 << zoom - 1), y: y) : nil
}

// MARK: The terrain

/// A tile of a frame while the lines are followed.
private struct Patch {
  enum Status: UInt8 {
    /// Not asked for yet.
    case absent
    case wanted
    case missing
    case known
  }

  var status = Status.absent
  /// The highest pixel, and those of the blocks (`blocks(of:)`).
  var highest = -Float.infinity
  var blocks: UnsafePointer<Float>?
  var heights: UnsafePointer<Float>?
}

/// The side of the small and the large blocks, as shifts, and how many of them a tile has in a row.
private let smallShift = 3
private let largeShift = 6
private let smallBlocks = side >> smallShift
private let largeBlocks = side >> largeShift

/// The tiles of the frames.
private final class Relief {
  private struct Raster {
    let heights: [Float]
    /// The highest pixels of the large blocks, then of the small ones.
    let blocks: [Float]
    let highest: Float
  }

  let frames: [Frame]
  private let stated: (any StatedTerrain)?
  private let tiles: TerrainTiles
  private var status: [Patch.Status]
  private var rasters: [Raster] = []
  /// The patch of each raster.
  private var places: [Int] = []

  init(_ frames: [Frame], _ reader: any TerrainReader) {
    self.frames = frames
    stated = reader as? any StatedTerrain
    tiles = TerrainTiles(reader)
    status = frames.flatMap { [Patch.Status](repeating: .absent, count: $0.columns * $0.rows) }
  }

  /// Runs `body` on the patches of all frames, and notes which tiles it wants.
  func withPatches<Result>(_ body: (UnsafeMutablePointer<Patch>) -> Result) -> Result {
    var patches = status.map { Patch(status: $0) }
    return withPointers(0, &patches, body)
  }

  /// Every raster's pointers are valid inside the innermost call.
  private func withPointers<Result>(
    _ n: Int, _ patches: inout [Patch], _ body: (UnsafeMutablePointer<Patch>) -> Result
  ) -> Result {
    guard n < rasters.count else {
      let result = patches.withUnsafeMutableBufferPointer { buffer in
        // A grid without a tile has no line either.
        guard let base = buffer.baseAddress else { preconditionFailure("a grid with cells has tiles") }
        return body(base)
      }
      for (n, patch) in patches.enumerated() where patch.status == .wanted { status[n] = .wanted }
      return result
    }
    return rasters[n].heights.withUnsafeBufferPointer { heights in
      rasters[n].blocks.withUnsafeBufferPointer { blocks in
        patches[places[n]].highest = rasters[n].highest
        patches[places[n]].heights = heights.baseAddress
        patches[places[n]].blocks = blocks.baseAddress
        return withPointers(n + 1, &patches, body)
      }
    }
  }

  /// Reads the wanted tiles. It may block until they are there.
  func load(_ cancel: CancelFlag) {
    var wanted: [(patch: Int, key: TileKey?)] = []
    for frame in frames {
      for n in 0..<frame.columns * frame.rows where status[frame.first + n] == .wanted {
        let (x, y) = (frame.left + n % frame.columns, frame.top + n / frame.columns)
        wanted.append((frame.first + n, tileKey(zoom: frame.zoom, x: x, y: y)))
      }
    }
    // A stand-in needs the tiles of a coarser zoom: then a tile stays absent for another round. The
    // first round also reads what `pixel` asked for.
    var isFirst = true
    while !cancel.isCancelled, isFirst || !wanted.isEmpty {
      wanted.removeAll { patch, key in
        if cancel.isCancelled { return false }
        guard let key else {
          status[patch] = .missing
          return true
        }
        if let stated {
          add(Self.sampled(stated, key), at: patch)
          return true
        }
        switch tiles.whole(key) {
        case .absent: return false
        case .missing: status[patch] = .missing
        case .tile(let tile): add(tile.heights, at: patch)
        }
        return true
      }
      if stated == nil, isFirst || !wanted.isEmpty { tiles.load(cancel: cancel) }
      isFirst = false
    }
  }

  private func add(_ heights: [Float], at patch: Int) {
    let blocks = Self.blocks(of: heights)
    rasters.append(
      Raster(
        heights: heights, blocks: blocks, highest: blocks.prefix(largeBlocks * largeBlocks).reduce(-.infinity, max)))
    places.append(patch)
    status[patch] = .known
  }

  /// The heights that a tile would give over stated terrain: those at its pixel centres.
  private static func sampled(_ terrain: any StatedTerrain, _ key: TileKey) -> [Float] {
    let world = Double(side << key.z)
    return (0..<side * side).map { n in
      let (x, y) = (Double(key.x * side + n % side) + 0.5, Double(key.y * side + n / side) + 0.5)
      let p = latLon(worldPtX: x / world * 512, y: y / world * 512, mapZoom: 0)
      return terrain.groundHeight(p, demZoom: key.z).map(Float.init) ?? .nan
    }
  }

  /// The highest pixels of the squares whose north-western pixel lies in a block: of the block and of
  /// the pixels beside it to the east and south. Infinite where a height is NaN.
  private static func blocks(of heights: [Float]) -> [Float] {
    // Eight columns at a time: every overlay does this for each of its tiles.
    typealias Columns = SIMD8<Float>
    let small = 1 << smallShift
    precondition(small == Columns.scalarCount && heights.count == side * side)
    return heights.withUnsafeBytes { h in
      [Float](unsafeUninitializedCapacity: largeBlocks * largeBlocks + smallBlocks * smallBlocks) { out, count in
        out.initialize(repeating: -.infinity)
        // One more than the tile has, for the block that has no neighbour to the east.
        withUnsafeTemporaryAllocation(of: Columns.self, capacity: smallBlocks + 1) { highest in
          for row in 0..<smallBlocks {
            highest.initialize(repeating: Columns(repeating: -.infinity))
            for j in row * small..<min(side, (row + 1) * small + 1) {
              for column in 0..<smallBlocks {
                let at = (j * side + column * small) * MemoryLayout<Float>.stride
                var here = h.loadUnaligned(fromByteOffset: at, as: Columns.self)
                here.replace(with: .infinity, where: here .!= here)
                highest[column].replace(with: here, where: here .> highest[column])
              }
            }
            for column in 0..<smallBlocks {
              let most = max(highest[column].max(), highest[column + 1][0])
              out[largeBlocks * largeBlocks + row * smallBlocks + column] = most
              let shift = largeShift - smallShift
              let large = row >> shift * largeBlocks + column >> shift
              out[large] = max(out[large], most)
            }
          }
        }
        count = out.count
      }
    }
  }

  enum Pixel {
    case metres(Double)
    case missing
    case waits
  }

  /// A pixel that the tile's raster does not have: at the border of a stand-in (`TerrainTiles.whole`).
  func pixel(_ frame: Frame, column: Int, row: Int) -> Pixel {
    if stated != nil { return .missing }
    switch tiles.pixel(zoom: frame.zoom, column: frame.left * side + column, row: frame.top * side + row) {
    case .metres(let h): return .metres(h)
    case .missing: return .missing
    case .absent: return .waits
    }
  }
}

// MARK: Following the lines

private struct LinesOfSight {
  private enum Step {
    case decided(SunState)
    /// It needs a tile that `Relief.load` will read.
    case waits
  }

  private let plan: OverlayPlan
  private let relief: Relief
  private let patches: UnsafeMutablePointer<Patch>

  init(_ plan: OverlayPlan, _ relief: Relief, _ patches: UnsafeMutablePointer<Patch>) {
    self.plan = plan
    self.relief = relief
    self.patches = patches
  }

  /// Follows every open cell's line as far as the tiles go; the cells that wait stay open. false:
  /// cancelled.
  func follow(_ open: inout [OpenCell], _ states: inout [UInt8], _ cancel: CancelFlag) -> Bool {
    var kept = 0
    for n in open.indices {
      if n & 63 == 0, cancel.isCancelled { return false }
      var cell = open[n]
      switch follow(&cell) {
      case .decided(let state): states[Int(cell.row) * plan.grid.columns + Int(cell.column)] = state.rawValue
      case .waits:
        open[kept] = cell
        kept += 1
      }
    }
    open.removeLast(open.count - kept)
    return true
  }

  @inline(__always) private func sight(_ eye: Double, _ d: Double) -> Double { eye + d * (plan.tangent + lineDrop * d) }

  private func follow(_ cell: inout OpenCell) -> Step {
    let (column, row) = (Int(cell.column), Int(cell.row))
    if cell.done == 0 {
      switch ground(column: column, row: row) {
      case .metres(let h): cell.stand(on: h)
      case .missing: return .decided(.unknown)
      case .waits: return .waits
      }
    }
    let eye = cell.eye
    let bound = max(plan.columnBounds[column], plan.rowBounds[row])
    var d = cell.done
    // A step ends with its stretch at the latest: the next one may read another zoom.
    for (n, stretch) in plan.stretches.enumerated() where d < stretch.to {
      let frame = plan.frames[stretch.band]
      let track = plan.tracks[row * plan.stretches.count + n]
      let startX = plan.columnPixels[stretch.band * plan.grid.columns + column] + track.x
      while d < stretch.to {
        let sight = sight(eye, d)
        // Nothing further along the line can rise to it.
        if sight > bound { return .decided(cell.gap ? .unknown : .sun) }
        let x = startX + track.perMetre.x * (d - stretch.from)
        let y = track.y + track.perMetre.y * (d - stretch.from)
        let (i, j) = (Int(x.rounded(.down)), Int(y.rounded(.down)))
        // The metres to where the line leaves the square, block or tile around it. The squares
        // between two tiles, which need pixels of both, count to neither.
        let exit = { (size: Int, border: Int) -> Double in
          var (right, below) = ((i | (size - 1)) + 1, (j | (size - 1)) + 1)
          if right & (side - 1) == 0 { right -= border }
          if below & (side - 1) == 0 { below -= border }
          let across = track.perMetre.x >= 0 ? Double(right) - x : x - Double(i & ~(size - 1))
          let down = track.perMetre.y >= 0 ? Double(below) - y : y - Double(j & ~(size - 1))
          return min(across * track.metresPerColumn, down * track.metresPerRow)
        }
        let (tileX, tileY) = (i >> sideShift, j >> sideShift)
        guard tileX >= 0, tileX < frame.columns, tileY >= 0, tileY < frame.rows else {
          // Beyond the map's edge elevation is unknown (EARTH-2).
          cell.gap = true
          d = min(d + exit(side, 0) + track.nudge, stretch.to)
          continue
        }
        let patch = patches + frame.first + tileY * frame.columns + tileX
        let (inX, inY) = (i & (side - 1), j & (side - 1))
        let end: Double
        switch patch.pointee.status {
        case .absent, .wanted:
          patch.pointee.status = .wanted
          cell.done = d
          return .waits
        case .missing:
          cell.gap = true
          d = min(d + exit(side, 0) + track.nudge, stretch.to)
          continue
        case .known where inX == side - 1 || inY == side - 1:
          end = d + exit(1, 0)
        case .known:
          guard let blocks = patch.pointee.blocks, let heights = patch.pointee.heights else { return .waits }
          if Double(patch.pointee.highest) < sight {
            d = min(d + exit(side, 1) + track.nudge, stretch.to)
            continue
          }
          if Double(blocks[inY >> largeShift * largeBlocks + inX >> largeShift]) < sight {
            d = min(d + exit(1 << largeShift, 1) + track.nudge, stretch.to)
            continue
          }
          let small = largeBlocks * largeBlocks + inY >> smallShift * smallBlocks + inX >> smallShift
          if Double(blocks[small]) < sight {
            d = min(d + exit(1 << smallShift, 1) + track.nudge, stretch.to)
            continue
          }
          end = d + exit(1, 0)
          let p = inY * side + inX
          let square = Square(
            Double(heights[p]), Double(heights[p + 1]), Double(heights[p + side]), Double(heights[p + side + 1]))
          if square.isBelow(sight) {
            d = min(end + track.nudge, stretch.to)
            continue
          }
          if square.isKnown {
            if rises(square, x - Double(i), y - Double(j), track, from: d, to: min(end, stretch.to), eye) {
              return .decided(.shade)
            }
            d = min(end + track.nudge, stretch.to)
            continue
          }
        }
        // A square whose heights are not all in one tile.
        switch corners(frame, i, j) {
        case .waits:
          cell.done = d
          return .waits
        case .missing: cell.gap = true
        case .known(let square):
          if rises(square, x - Double(i), y - Double(j), track, from: d, to: min(end, stretch.to), eye) {
            return .decided(.shade)
          }
        }
        d = min(end + track.nudge, stretch.to)
      }
    }
    return .decided(cell.gap ? .unknown : .sun)
  }

  /// Whether the terrain in a square rises to the line of sight between two distances.
  private func rises(
    _ square: Square, _ x: Double, _ y: Double, _ track: OverlayPlan.Track, from a: Double, to b: Double, _ eye: Double
  ) -> Bool {
    let length = b - a
    let first = square.height(x, y) - sight(eye, a)
    let second = square.height(x + track.perMetre.x * length, y + track.perMetre.y * length) - sight(eye, b)
    if first >= 0 || second >= 0 { return true }
    // In between the terrain is a quadratic in the distance, and so is the line of sight: over it stands
    // first + slope · t + bend · t · (t − length), which has a maximum where it bends downwards.
    let bend = square.twist * track.perMetre.x * track.perMetre.y - lineDrop
    guard bend < 0, length > 0 else { return false }
    let slope = (second - first) / length
    let t = length / 2 - slope / (2 * bend)
    return t > 0 && t < length && first + slope * t + bend * t * (t - length) >= 0
  }

  // MARK: Single pixels

  private func ground(column: Int, row: Int) -> Relief.Pixel {
    var sum = 0.0
    var waits = false
    for corner in PixelCorners(x: plan.columnPixels[column], y: plan.rowPixels[row]) where corner.weight > 0 {
      switch pixel(plan.frames[0], corner.column, corner.row) {
      case .metres(let h): sum += corner.weight * h
      case .missing: return .missing
      case .waits: waits = true
      }
    }
    return waits ? .waits : .metres(sum)
  }

  private enum Corners {
    case known(Square)
    case missing
    case waits
  }

  private func corners(_ frame: Frame, _ i: Int, _ j: Int) -> Corners {
    var waits = false
    var isMissing = false
    let read = { (dx: Int, dy: Int) -> Double in
      switch pixel(frame, i + dx, j + dy) {
      case .metres(let h): return h
      case .missing: isMissing = true
      case .waits: waits = true
      }
      return 0
    }
    let square = Square(read(0, 0), read(1, 0), read(0, 1), read(1, 1))
    if isMissing { return .missing }
    return waits ? .waits : .known(square)
  }

  private func pixel(_ frame: Frame, _ i: Int, _ j: Int) -> Relief.Pixel {
    let (x, y) = (i >> sideShift, j >> sideShift)
    guard x >= 0, x < frame.columns, y >= 0, y < frame.rows else { return .missing }
    let patch = patches + frame.first + y * frame.columns + x
    switch patch.pointee.status {
    case .missing: return .missing
    case .absent, .wanted:
      patch.pointee.status = .wanted
      return .waits
    case .known:
      guard let heights = patch.pointee.heights else { return .waits }
      let h = heights[(j & (side - 1)) * side + i & (side - 1)]
      return h.isNaN ? relief.pixel(frame, column: i, row: j) : .metres(Double(h))
    }
  }
}

/// The heights at the four pixel centres of a square, in metres.
private struct Square {
  private let northWest, northEast, southWest, southEast: Double

  init(_ northWest: Double, _ northEast: Double, _ southWest: Double, _ southEast: Double) {
    (self.northWest, self.northEast) = (northWest, northEast)
    (self.southWest, self.southEast) = (southWest, southEast)
  }

  /// What the south-east centre has beyond the rises to the east and to the south.
  var twist: Double { southEast - northEast - southWest + northWest }

  /// NaN stands for a height that the raster does not have.
  var isKnown: Bool { !(northWest + northEast + southWest + southEast).isNaN }

  func isBelow(_ height: Double) -> Bool {
    northWest < height && northEast < height && southWest < height && southEast < height
  }

  func height(_ x: Double, _ y: Double) -> Double {
    northWest + (northEast - northWest) * x + (southWest - northWest) * y + twist * x * y
  }
}
