import Foundation
import SunshineCore
import SunshinePlatform

/// What steps 21, 23, 24 and 202 state. A cell of a table that the step does not know, or one that is
/// missing, fails the step: the scenario would state another terrain than its writer meant.
/// Trust-critical (QA-8).
struct TerrainTable {
  private let columns: [String]
  private let rows: [[String]]

  init(_ table: [[String]], columns known: [String], required: [String]) throws {
    guard let header = table.first, table.count > 1 else { throw StepError("the table has no rows") }
    for name in header where !known.contains(name) { throw StepError("the table has no column `\(name)`") }
    for name in required where !header.contains(name) { throw StepError("the table needs the column `\(name)`") }
    guard Set(header).count == header.count else { throw StepError("a column of the table is there twice") }
    columns = header
    rows = Array(table.dropFirst())
  }

  /// A row by its columns; a cell that is empty or has no column is left out.
  private var cells: [[String: String]] {
    rows.map { row in Dictionary(uniqueKeysWithValues: zip(columns, row).filter { !$1.isEmpty }) }
  }

  // MARK: Step 21

  static func shape(_ table: [[String]], around anchor: LatLon) throws -> StatedTerrainShape {
    let table = try TerrainTable(
      table, columns: ["part", "from", "to", "azimuths", "height"], required: ["part", "height"])
    var shape = StatedTerrainShape(anchor: anchor)
    var single: Set<String> = []
    for row in table.cells {
      let part = row["part"] ?? ""
      /// The row has exactly these cells beside `part`.
      func only(_ names: String...) throws {
        let found = Set(row.keys).subtracting(["part"])
        guard found == Set(names) else {
          throw StepError("a row `\(part)` has \(names.joined(separator: ", ")), not \(found.sorted())")
        }
      }
      func metres(_ name: String) throws -> Double { try StepValues.distance(row[name] ?? "") }
      func area() throws -> StatedTerrainShape.Area {
        let area = StatedTerrainShape.Area(
          from: try metres("from"), to: try metres("to"), azimuths: try azimuths(row["azimuths"] ?? ""))
        guard 0 <= area.from, area.from < area.to else { throw StepError("a row `\(part)` ends before it begins") }
        return area
      }
      switch part {
      case "ground", "plain":
        try only("height")
        guard single.insert(part).inserted else { throw StepError("the terrain has two rows `\(part)`") }
        if part == "ground" { shape.ground = try metres("height") } else { shape.plain = try metres("height") }
      case "sector":
        try only("from", "to", "azimuths", "height")
        shape.sectors.append(.init(area: try area(), height: try height(row["height"] ?? "")))
      case "band":
        try only("from", "to", "height")
        let band = StatedTerrainShape.Band(
          from: try metres("from"), to: try metres("to"), height: try metres("height"))
        guard band.from < band.to else { throw StepError("a row `band` ends before it begins") }
        shape.bands.append(band)
      case "no heights":
        try only("from", "to", "azimuths")
        shape.gaps.append(try area())
      default: throw StepError("a terrain has no part `\(part)`")
      }
    }
    return shape
  }

  private static func height(_ cell: String) throws -> StatedTerrainShape.Height {
    if let m = cell.wholeMatch(of: /at (.+)°/) { return .at(angle: try StepValues.number(m.1)) }
    if let m = cell.wholeMatch(of: /(.+) above the ground/) {
      return .aboveTheGround(try StepValues.distance(String(m.1)))
    }
    return .absolute(try StepValues.distance(cell))
  }

  /// `170°–190°`, or one azimuth.
  private static func azimuths(_ cell: String) throws -> StatedTerrainShape.Azimuths {
    guard let m = cell.wholeMatch(of: /([\d.]+)°(?:–([\d.]+)°)?/) else { throw StepError("no azimuths: `\(cell)`") }
    let from = try StepValues.number(m.1)
    let to = try m.2.map { try StepValues.number($0) } ?? from
    guard from < 360, to <= 360 else { throw StepError("no azimuths: `\(cell)`") }
    return from == 0 && to == 360 ? .all : .init(from: from, to: to)
  }

  // MARK: Steps 23, 24 and 202

  static func sun(azimuth: Double, elevation: Double) -> StatedSun {
    StatedSun(azimuth: azimuth, geometricElevation: elevation)
  }

  /// One angle in every direction.
  static func horizon(at angle: Double) -> StatedHorizon {
    StatedHorizon(lower: [Float](repeating: Float(angle), count: Horizon.azimuths))
  }

  /// The profile of the rows, later ones over earlier ones. In a profile with an incomplete azimuth
  /// both bounds of a complete one are its angle.
  static func horizon(_ table: [[String]]) throws -> StatedHorizon {
    let table = try TerrainTable(
      table, columns: ["azimuths", "angle", "upper"], required: ["azimuths", "angle"])
    var bounds = [(lower: Float, upper: Float?)?](repeating: nil, count: Horizon.azimuths)
    for row in table.cells {
      let range = try azimuths(row["azimuths"] ?? "")
      let first = range.from / StatedTerrainShape.Azimuths.step
      let steps = range.turn / StatedTerrainShape.Azimuths.step
      guard first == first.rounded(), steps == steps.rounded() else {
        throw StepError("`\(row["azimuths"] ?? "")` does not end on the grid of 0.25° (TERR-4)")
      }
      let lower = try angle(row["angle"] ?? "")
      let upper = try row["upper"].map(angle)
      if let upper, upper < lower { throw StepError("the upper bound \(upper)° is below the angle \(lower)°") }
      for i in 0...min(Int(steps), Horizon.azimuths - 1) {
        bounds[(Int(first) + i) % Horizon.azimuths] = (lower, upper)
      }
    }
    if let missing = bounds.firstIndex(where: { $0 == nil }) {
      throw StepError("no row gives the horizon at \(Double(missing) * StatedTerrainShape.Azimuths.step)°")
    }
    let all = bounds.compactMap { $0 }
    return StatedHorizon(
      lower: all.map(\.lower), upper: all.contains { $0.upper != nil } ? all.map { $0.upper ?? $0.lower } : nil)
  }

  private static func angle(_ cell: String) throws -> Float {
    guard cell.hasSuffix("°") else { throw StepError("no angle: `\(cell)`") }
    let angle = try StepValues.number(cell.dropLast())
    guard abs(angle) <= 90 else { throw StepError("no horizon has the angle \(cell)") }
    return Float(angle)
  }
}
