import CWebPEncoder
import Foundation
import SunshineCore

/// README 3.5: the height of a Terrarium-encoded pixel (TERR-1).
enum TerrariumDecodeKind: CaseKind {
  static let name = "terrarium-decode"

  struct Expected: Sendable {
    var heights: [Double]?
    var tolerance: Tolerance
  }

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> [Colour] {
    try fields.list("rgb", "colours #RRGGBB", Colour.init)
  }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: [Colour]) throws
    -> Expected
  {
    Expected(
      heights: try fields.eachNumber("heights_m", .many(input.count)),
      tolerance: try tolerance.tolerance(of: "heights_m"))
  }

  static func check(_ input: [Colour], _ expected: Expected, _ run: inout CaseRun) throws {
    try run.need(.terrariumHeight)
    for (i, height) in (expected.heights ?? []).enumerated() {
      let actual = run.calculations.terrariumHeight(input[i].r, input[i].g, input[i].b)
      run.findings.number("heights_m[\(i)]", expected: height, actual: Double(actual), expected.tolerance)
    }
  }
}

/// A pixel's colour as stored in the file, written `#RRGGBB`.
struct Colour: Sendable, Equatable {
  var r: UInt8
  var g: UInt8
  var b: UInt8

  init(r: UInt8, g: UInt8, b: UInt8) {
    (self.r, self.g, self.b) = (r, g, b)
  }

  init?(_ value: TomlValue) {
    guard case .text(let text) = value, text.wholeMatch(of: /#[0-9A-Fa-f]{6}/) != nil,
      let code = UInt32(text.dropFirst(), radix: 16)
    else { return nil }
    self.init(r: UInt8(code >> 16), g: UInt8(code >> 8 & 0xFF), b: UInt8(code & 0xFF))
  }
}

/// README 3.6: the elevation at positions and the tiles that it needs (TERR-1, TERR-3, EARTH-2).
enum ElevationKind: CaseKind {
  static let name = "elevation"

  struct Sample: Sendable {
    var tile: TileKey
    var column: Int
    var row: Int
    var colour: Colour
  }

  enum Source: Sendable {
    case pinned([String])
    case heights(ElevationTile)
    case samples([Sample])
    /// Every tile is 0 m: only the tiles count.
    case none
  }

  struct Input: Sendable {
    var positions: Positions
    var zoom: Int
    var source: Source

    var samples: [Sample] { if case .samples(let samples) = source { samples } else { [] } }
  }

  struct Expected: Sendable {
    var elevation: [Double]?
    var known: [Bool]?
    var tiles: [Set<TileKey>]?
    var sampleHeights: [Double]?
    var fractionEast: [Double]?
    var fractionSouth: [Double]?
    /// By the field's name.
    var tolerances: [String: Tolerance]
  }

  /// 15 383.5 m, the highest height that TERR-1 accepts: every pixel that the case does not copy.
  static let sentinel = Colour(r: 0xBC, g: 0x17, b: 0x80)

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Input {
    var source: Source = file.dem.isEmpty ? .none : .pinned(file.dem)
    let zoom = try fields.integer("zoom")
    guard (0...14).contains(zoom) else {
      throw CaseFailure.malformed("zoom \(zoom) is no zoom of the elevation source")
    }
    if fields.has("tile_size_px") || fields.has("tile_heights_m") {
      let size = try fields.integer("tile_size_px")
      let rows = try fields.list("tile_heights_m", "rows of heights") { row -> [Double]? in
        guard case .list(let values) = row else { return nil }
        let heights = values.compactMap(\.number)
        return heights.count == values.count ? heights : nil
      }
      guard file.dem.isEmpty, zoom == 0, size > 0, rows.count == size, rows.allSatisfy({ $0.count == size }) else {
        throw CaseFailure.malformed("a synthetic tile has dem = [], zoom = 0 and tile_size_px rows of as many heights")
      }
      source = .heights(
        ElevationTile(key: TileKey(z: 0, x: 0, y: 0), size: size, heights: rows.joined().map(Float.init)))
    }
    if fields.has("samples") {
      guard case .none = source else { throw CaseFailure.malformed("a case of elevation has one source of heights") }
      source = .samples(try fields.list("samples", "sampled pixels", sample))
    }
    return Input(positions: try Positions.read(&fields), zoom: zoom, source: source)
  }

  private static func sample(_ value: TomlValue) throws -> Sample? {
    guard case .table(let table) = value else { return nil }
    var fields = FieldReader(table, "a sample")
    let side = 0..<ElevationTile.side
    guard let tile = TileKey(try fields.text("tile")), let colour = Colour(try fields.value("rgb")) else { return nil }
    let sample = Sample(
      tile: tile, column: try fields.integer("column"), row: try fields.integer("row"), colour: colour)
    try fields.finish()
    return side.contains(sample.column) && side.contains(sample.row) ? sample : nil
  }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Input) throws -> Expected {
    let shape = input.positions.shape
    var tolerances: [String: Tolerance] = [:]
    for field in ["elevation_m", "sample_heights_m", "fraction_east", "fraction_south"] where fields.has(field) {
      tolerances[field] = try tolerance.tolerance(of: field)
    }
    let key = { (value: TomlValue) -> TileKey? in if case .text(let s) = value { TileKey(s) } else { nil } }
    let keys = { (value: TomlValue) -> Set<TileKey>? in
      guard case .list(let values) = value else { return nil }
      let keys = values.compactMap(key)
      return keys.count == values.count && Set(keys).count == keys.count ? Set(keys) : nil
    }
    return Expected(
      elevation: try fields.eachNumber("elevation_m", shape), known: try fields.eachFlag("known", shape),
      tiles: try fields.each("tiles", shape, "tile keys z/x/y", keys),
      sampleHeights: try fields.eachNumber("sample_heights_m", .many(input.samples.count)),
      fractionEast: try fields.eachNumber("fraction_east", shape),
      fractionSouth: try fields.eachNumber("fraction_south", shape), tolerances: tolerances)
  }

  static func check(_ input: Input, _ expected: Expected, _ run: inout CaseRun) throws {
    let core = run.calculations
    let shape = input.positions.shape
    // The altitude of TERR-3 is the app's reading at zoom 12; other zooms are read as the horizon does.
    let isAltitude = input.zoom == 12
    if expected.elevation != nil || expected.known != nil {
      try run.need(isAltitude ? .altitude : .terrainSampler)
      let terrain: any CaseTerrain =
        switch input.source {
        case .pinned(let sets): run.serve(try PinnedTerrain(run.pinned, sets: sets))
        case .heights(let tile): run.serve(MadeTiles([tile], tileSize: tile.size))
        case .samples(let samples): run.serve(MadeTiles(try tiles(of: samples)))
        case .none: run.serve(MadeTiles())
        }
      for (i, p) in input.positions.points.enumerated() {
        let height = isAltitude ? core.altitude(p, terrain) : core.heightAt(p, input.zoom, terrain)
        if let known = expected.known?[i] {
          run.findings.same(shape.label("known", i), expected: .flag(known), actual: .flag(height != nil))
        }
        if let wanted = expected.elevation?[i] {
          run.findings.number(
            shape.label("elevation_m", i), expected: wanted, actual: height,
            expected.tolerances["elevation_m"] ?? .exact)
        }
      }
    }
    if let wanted = expected.tiles {
      guard isAltitude else { throw CaseFailure.malformed("the app lists the tiles of an elevation at zoom 12 only") }
      try run.need(.altitudeTiles)
      for (i, p) in input.positions.points.enumerated() {
        let found = core.altitudeTiles(p)
        if Set(found) != wanted[i] || Set(found).count != found.count {
          run.findings.add(shape.label("tiles", i), expected: names(Array(wanted[i])), actual: names(found))
        }
      }
    }
    if let wanted = expected.sampleHeights {
      let tiles = Dictionary(uniqueKeysWithValues: try tiles(of: input.samples).map { ($0.key, $0) })
      for (i, sample) in input.samples.enumerated() {
        let height = tiles[sample.tile]?.height(column: sample.column, row: sample.row)
        run.findings.number(
          "sample_heights_m[\(i)]", expected: wanted[i], actual: height.map(Double.init),
          expected.tolerances["sample_heights_m"] ?? .exact)
      }
    }
    if expected.fractionEast != nil || expected.fractionSouth != nil {
      try run.need(.demPixel)
      for (i, p) in input.positions.points.enumerated() {
        let pixel = core.demPixel(p, input.zoom)
        for (field, wanted, x) in [
          ("fraction_east", expected.fractionEast, pixel.x), ("fraction_south", expected.fractionSouth, pixel.y),
        ] {
          guard let wanted = wanted?[i] else { continue }
          run.findings.number(
            shape.label(field, i), expected: wanted, actual: x - x.rounded(.down), expected.tolerances[field] ?? .exact)
        }
      }
    }
  }

  private static func names(_ keys: [TileKey]) -> CaseValue {
    .list(keys.map(\.description).sorted().map(CaseValue.text))
  }

  /// The tiles that hold the sampled pixels, written as lossless WebP files and decoded by the app's
  /// decoder. Every other pixel is the sentinel.
  static func tiles(of samples: [Sample]) throws -> [ElevationTile] {
    let side = ElevationTile.side
    return try Dictionary(grouping: samples, by: \.tile).map { key, samples in
      var rgb = [UInt8](repeating: 0, count: side * side * 3)
      func paint(_ pixel: Int, _ colour: Colour) {
        (rgb[3 * pixel], rgb[3 * pixel + 1], rgb[3 * pixel + 2]) = (colour.r, colour.g, colour.b)
      }
      for pixel in 0..<side * side { paint(pixel, sentinel) }
      for sample in samples { paint(sample.row * side + sample.column, sample.colour) }
      var output: UnsafeMutablePointer<UInt8>?
      let size = WebPEncodeLosslessRGB(rgb, Int32(side), Int32(side), Int32(side * 3), &output)
      guard let output, size > 0 else { throw CaseFailure.malformed("the tile \(key) could not be written") }
      defer { free(output) }
      return try decodeElevationTile(Data(bytes: output, count: size), key: key)
    }
  }
}

/// README 3.7: the horizon of a position at some azimuths (TERR-4, TERR-5).
enum HorizonKind: CaseKind {
  static let name = "horizon"

  struct Input: Sendable {
    var place: LatLon
    var terrain: TerrainInput
    var azimuths: [Double]
    var shape: Shape
  }

  struct Expected: Sendable {
    /// `angle_deg`, `lower_deg`, `upper_deg`.
    var angles: [(field: String, values: [Double], tolerance: Tolerance)]
    var complete: [Bool]?
    var eye: (value: Double, tolerance: Tolerance)?
  }

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Input {
    let place = try Positions.one(&fields)
    var azimuths: [Double] = []
    var shape = Shape.many(0)
    if fields.has("azimuth_deg") {
      if case .list = try fields.value("azimuth_deg") {
        azimuths = try fields.numbers("azimuth_deg")
        shape = .many(azimuths.count)
      } else {
        azimuths = [try fields.number("azimuth_deg")]
        shape = .one
      }
    }
    return Input(place: place, terrain: try .read(&fields, file, anchor: place), azimuths: azimuths, shape: shape)
  }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Input) throws -> Expected {
    var out = Expected(angles: [])
    for field in ["angle_deg", "lower_deg", "upper_deg"] {
      guard let values = try fields.eachNumber(field, input.shape) else { continue }
      out.angles.append((field, values, try tolerance.tolerance(of: field)))
    }
    out.complete = try fields.eachFlag("complete", input.shape)
    if let eye = try fields.optional("eye_m", { try $0.number($1) }) {
      out.eye = (eye, try tolerance.tolerance(of: "eye_m"))
    }
    return out
  }

  static func check(_ input: Input, _ expected: Expected, _ run: inout CaseRun) throws {
    try run.need(.traceHorizon, .horizonBounds)
    let horizon = run.calculations.traceHorizon(input.place, try run.serve(input.terrain), nil)
    let bounds = horizon.map { horizon in input.azimuths.map { run.calculations.horizonBounds(horizon, $0) } }
    for (field, values, tolerance) in expected.angles {
      for (i, value) in values.enumerated() {
        // The angle of an incomplete azimuth is its lower bound, that of a complete one both.
        let actual = bounds.map { field == "upper_deg" ? $0[i].upper : $0[i].lower }
        run.findings.number(input.shape.label(field, i), expected: value, actual: actual, tolerance)
      }
    }
    for (i, complete) in (expected.complete ?? []).enumerated() {
      // TERR-5: complete when the upper bound is at or below the lower bound.
      let actual = bounds.map { CaseValue.flag($0[i].upper <= $0[i].lower) } ?? .none
      run.findings.same(input.shape.label("complete", i), expected: .flag(complete), actual: actual)
    }
    if let (eye, tolerance) = expected.eye {
      run.findings.number("eye_m", expected: eye, actual: horizon?.groundHeight, tolerance)
    }
  }
}

/// README 3.8: the height bound H of TERR-5.
enum HeightBoundKind: CaseKind {
  static let name = "height-bound"

  struct Expected: Sendable {
    var bounds: [Double]?
    var tolerance: Tolerance
  }

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Positions { try .read(&fields) }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Positions) throws
    -> Expected
  {
    Expected(
      bounds: try fields.eachNumber("height_bound_m", input.shape),
      tolerance: try tolerance.tolerance(of: "height_bound_m"))
  }

  static func check(_ input: Positions, _ expected: Expected, _ run: inout CaseRun) throws {
    try run.need(.heightBound)
    for (i, bound) in (expected.bounds ?? []).enumerated() {
      let actual = run.calculations.heightBound(input.points[i])
      run.findings.number(input.shape.label("height_bound_m", i), expected: bound, actual: actual, expected.tolerance)
    }
  }
}
