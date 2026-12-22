import Foundation
import SunshineCore
import Synchronization

/// Terrain that a case gives to the app's code. It notes what the code asked for, because a read
/// outside the case's terrain fails the case (README 2.4).
protocol CaseTerrain: TerrainReader {
  var record: TileRecord { get }
}

/// The tiles that the app's code asked for.
final class TileRecord: Sendable {
  private struct State {
    var asked: Set<TileKey> = []
    var refused: [TileKey] = []
    var unavailable = false
  }

  private let state = Mutex(State())
  /// Why a tile is refused, for the message.
  let refusal: String

  init(refusal: String) {
    self.refusal = refusal
  }

  /// Notes a read or a hint; `refused`: the case does not serve this tile.
  func ask(_ key: TileKey, refused: Bool) {
    state.withLock {
      if $0.asked.insert(key).inserted && refused { $0.refused.append(key) }
    }
  }

  /// Notes that a height was missing: a tile without an answer, or a stated gap.
  func gaveUnavailable() { state.withLock { $0.unavailable = true } }

  /// Every tile that was asked for, by `heights` or by `want`, wherever its answer came from.
  var asked: Set<TileKey> { state.withLock(\.asked) }
  /// Whether a height was missing.
  var hadUnavailable: Bool { state.withLock(\.unavailable) }

  /// The sentence that fails the case, or nil.
  var finding: String? {
    let refused = state.withLock(\.refused)
    guard let first = refused.first else { return nil }
    let more = refused.count > 1 ? " and \(refused.count - 1) more" : ""
    return "read the elevation tile \(first)\(more), \(refusal)"
  }
}

/// The pinned tiles of `spec/testdata/` by its manifest.
struct PinnedTiles: Sendable {
  struct Row: Sendable {
    var status: Int
    var sets: Set<String>
  }

  let folder: URL
  let rows: [TileKey: Row]
  let sets: Set<String>

  /// Reads `manifest.csv`; `testdata` is the folder `spec/testdata/`.
  init(testdata: URL) throws {
    let file = testdata.appending(path: "manifest.csv")
    let lines = try String(contentsOf: file, encoding: .utf8).split(whereSeparator: \.isNewline)
    guard lines.first == "z,x,y,status,bytes,sha256,sets" else {
      throw CaseFailure.malformed("\(file.path) has other columns than z,x,y,status,bytes,sha256,sets")
    }
    var rows: [TileKey: Row] = [:]
    for line in lines.dropFirst() {
      let cells = line.split(separator: ",", omittingEmptySubsequences: false)
      guard cells.count == 7, let z = Int(cells[0]), let x = Int(cells[1]), let y = Int(cells[2]),
        let status = Int(cells[3]), status == 200 || status == 404
      else { throw CaseFailure.malformed("\(file.path): the row `\(line)` cannot be read") }
      rows[TileKey(z: z, x: x, y: y)] = Row(status: status, sets: Set(cells[6].split(separator: " ").map(String.init)))
    }
    self.rows = rows
    folder = testdata.appending(path: "mapterhorn")
    sets = rows.values.reduce(into: []) { $0.formUnion($1.sets) }
  }

  func file(_ key: TileKey) throws -> Data {
    try Data(contentsOf: folder.appending(path: "\(key.z)/\(key.x)/\(key.y).webp"))
  }
}

/// The tiles of the sets that a case names in `dem`, decoded by the app's decoder. A new one is made
/// for every case, so that each starts with empty caches (QA-4).
final class PinnedTerrain: CaseTerrain {
  let record: TileRecord
  private let tiles: PinnedTiles
  private let sets: Set<String>
  private let decoded = Mutex<[TileKey: TileHeights]>([:])

  init(_ tiles: PinnedTiles, sets: [String]) throws {
    let unknown = sets.filter { !tiles.sets.contains($0) }
    if !unknown.isEmpty { throw CaseFailure.malformed("dem names the unknown set \(unknown.joined(separator: ", "))") }
    self.tiles = tiles
    self.sets = Set(sets)
    record = TileRecord(
      refusal: sets.isEmpty
        ? "but the case serves none" : "which is outside the case's sets \(sets.joined(separator: ", "))")
  }

  private func row(_ key: TileKey) -> PinnedTiles.Row? {
    let row = tiles.rows[key].flatMap { $0.sets.isDisjoint(with: sets) ? nil : $0 }
    record.ask(key, refused: row == nil)
    return row
  }

  func want(_ keys: [TileKey]) {
    for key in keys { _ = row(key) }
  }

  func heights(_ key: TileKey) -> TileHeights {
    guard let row = row(key) else {
      record.gaveUnavailable()
      return .unavailable
    }
    if let known = decoded.withLock({ $0[key] }) { return known }
    let answer: TileHeights
    if row.status == 404 {
      // TERR-2: at zoom 13 and 14 not published, at 12 and coarser open sea.
      answer = key.z >= 13 ? .notPublished : .sea
    } else if let file = try? tiles.file(key), let tile = try? decodeElevationTile(file, key: key) {
      answer = .tile(tile)
    } else {
      record.gaveUnavailable()
      answer = .unavailable
    }
    decoded.withLock { $0[key] = answer }
    return answer
  }
}

/// Tiles that a case makes itself (kind `elevation`): stated heights, pixels copied from pinned
/// tiles, or 0 m everywhere to see which tiles are asked for.
final class MadeTiles: CaseTerrain, SizedTiles {
  let record: TileRecord
  let tileSize: Int
  private let tiles: [TileKey: ElevationTile]?

  init(_ tiles: [ElevationTile], tileSize: Int = ElevationTile.side) {
    self.tiles = Dictionary(uniqueKeysWithValues: tiles.map { ($0.key, $0) })
    self.tileSize = tileSize
    record = TileRecord(refusal: "which the case does not hold")
  }

  /// Every tile is 0 m everywhere.
  init() {
    tiles = nil
    tileSize = ElevationTile.side
    record = TileRecord(refusal: "")
  }

  private static let flat = [Float](repeating: 0, count: ElevationTile.side * ElevationTile.side)

  private func tile(_ key: TileKey) -> ElevationTile? {
    guard let tiles else { return ElevationTile(key: key, heights: Self.flat) }
    return tiles[key]
  }

  func want(_ keys: [TileKey]) {
    for key in keys { record.ask(key, refused: tiles != nil && tiles?[key] == nil) }
  }

  func heights(_ key: TileKey) -> TileHeights {
    let tile = tile(key)
    record.ask(key, refused: tile == nil)
    return tile.map(TileHeights.tile) ?? .unavailable
  }
}

/// The synthetic terrain of README 2.5: a height for every position. Its distances and bearings are
/// the runner's own, so that a fault in the app's cannot move the terrain with it.
final class SyntheticTerrain: CaseTerrain, StatedTerrain {
  struct Sector: Sendable {
    enum Height: Sendable {
      case missing
      case absolute(Double)
      case aboveEye(Double)
      /// Appears at this angle from the anchor.
      case elevation(Double)
    }

    var from: Double
    var to: Double
    var azimuthFrom: Double
    var azimuthTo: Double
    var height: Height

    func holds(distance: Double, bearing: Double) -> Bool {
      guard from <= distance, distance < to else { return false }
      return Self.clockwise(from: azimuthFrom, to: bearing) <= Self.clockwise(from: azimuthFrom, to: azimuthTo)
    }

    /// The turn from one azimuth clockwise to another, in [0°, 360°); a full circle stays 360°.
    private static func clockwise(from: Double, to: Double) -> Double {
      if to - from == 360 { return 360 }
      let turn = (to - from).truncatingRemainder(dividingBy: 360)
      return turn < 0 ? turn + 360 : turn
    }
  }

  struct Band: Sendable {
    var northFrom: Double
    var northTo: Double
    var height: Double
  }

  struct Description: Sendable {
    var ground: Double
    var plain: Double
    /// The sectors of `missing`, then those of `sectors`: the order of README 2.5.
    var sectors: [Sector]
    var bands: [Band]

    static func read(_ table: TomlTable) throws -> Description {
      var fields = FieldReader(table, "[input.terrain]")
      let ground = try fields.number("ground_m")
      let plain = try fields.optional("plain_m") { try $0.number($1) } ?? ground
      let missing = try fields.optional("missing") { try $0.list($1, "tables", Self.sector(missing: true)) } ?? []
      let sectors = try fields.optional("sectors") { try $0.list($1, "tables", Self.sector(missing: false)) } ?? []
      let bands = try fields.optional("bands") { try $0.list($1, "tables", Self.band) } ?? []
      try fields.finish()
      return Description(ground: ground, plain: plain, sectors: missing + sectors, bands: bands)
    }

    private static func sector(missing: Bool) -> (TomlValue) throws -> Sector? {
      { value in
        guard case .table(let table) = value else { return nil }
        var fields = FieldReader(table, missing ? "a missing sector" : "a sector")
        let heights: [Sector.Height?] =
          missing
          ? [.missing]
          : [
            try fields.optional("height_m") { .absolute(try $0.number($1)) },
            try fields.optional("above_eye_m") { .aboveEye(try $0.number($1)) },
            try fields.optional("elevation_deg") { .elevation(try $0.number($1)) },
          ]
        guard heights.compactMap({ $0 }).count == 1, let height = heights.compactMap({ $0 }).first else {
          throw CaseFailure.malformed("a sector has exactly one of height_m, above_eye_m and elevation_deg")
        }
        let sector = Sector(
          from: try fields.number("from_m"), to: try fields.number("to_m"),
          azimuthFrom: try fields.number("azimuth_from_deg"), azimuthTo: try fields.number("azimuth_to_deg"),
          height: height)
        try fields.finish()
        return sector
      }
    }

    private static func band(_ value: TomlValue) throws -> Band? {
      guard case .table(let table) = value else { return nil }
      var fields = FieldReader(table, "a band")
      let band = Band(
        northFrom: try fields.number("north_from_m"), northTo: try fields.number("north_to_m"),
        height: try fields.number("height_m"))
      try fields.finish()
      return band
    }
  }

  static let radius = 6_371_000.0
  /// EARTH-3's refraction coefficient of terrain.
  static let refraction = 0.13
  static let metresPerDegree = 111_194.93

  let record = TileRecord(refusal: "but its case stands on synthetic terrain")
  private let anchor: LatLon
  private let terrain: Description

  init(_ terrain: Description, anchor: LatLon) {
    self.terrain = terrain
    self.anchor = anchor
  }

  func want(_ keys: [TileKey]) {
    for key in keys { record.ask(key, refused: true) }
  }

  func heights(_ key: TileKey) -> TileHeights {
    record.ask(key, refused: true)
    return .unavailable
  }

  func groundHeight(_ p: LatLon, demZoom: Int) -> Double? {
    let (d, bearing) = Self.path(from: anchor, to: p)
    let sectors = terrain.sectors
    // The missing sectors stand first in the list, and the anchor's ground wins over the others.
    let sector = sectors.first { $0.holds(distance: d, bearing: bearing) }
    if d < 1, sector?.isMissing != true { return terrain.ground }
    if let sector {
      switch sector.height {
      case .missing:
        record.gaveUnavailable()
        return nil
      case .absolute(let h): return h
      case .aboveEye(let h): return terrain.ground + h
      case .elevation(let angle):
        return terrain.ground + d * tan(angle * .pi / 180) + d * d * (1 - Self.refraction) / (2 * Self.radius)
      }
    }
    let north = (p.lat - anchor.lat) * Self.metresPerDegree
    if let band = terrain.bands.first(where: { $0.northFrom <= north && north < $0.northTo }) { return band.height }
    return terrain.plain
  }

  /// The great-circle distance in metres and the initial bearing in degrees.
  static func path(from a: LatLon, to b: LatLon) -> (distance: Double, bearing: Double) {
    let rad = Double.pi / 180
    let (sinA, cosA) = (sin(a.lat * rad), cos(a.lat * rad))
    let (sinB, cosB) = (sin(b.lat * rad), cos(b.lat * rad))
    let turn = (b.lon - a.lon) * rad
    let halfLat = sin((b.lat - a.lat) * rad / 2)
    let halfLon = sin(turn / 2)
    let h = halfLat * halfLat + cosA * cosB * halfLon * halfLon
    let distance = 2 * radius * asin(min(1, h.squareRoot()))
    let bearing = atan2(sin(turn) * cosB, cosA * sinB - sinA * cosB * cos(turn)) / rad
    return (distance, bearing < 0 ? bearing + 360 : bearing)
  }
}

extension SyntheticTerrain.Sector {
  var isMissing: Bool { if case .missing = height { true } else { false } }
}
