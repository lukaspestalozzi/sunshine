import Foundation
import SunshineCore
import Synchronization

/// README 3.9: the sunshine state of a position at instants or under stated suns (LIGHT-1).
enum PointStateKind: CaseKind {
  static let name = "point-state"

  struct Input: Sendable {
    var place: LatLon
    var terrain: TerrainInput
    var sun: SunInput
  }

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Input {
    let place = try Positions.one(&fields)
    return Input(
      place: place, terrain: try .read(&fields, file, anchor: place), sun: try .read(&fields, many: true))
  }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Input) throws -> [SunState]
  {
    try fields.each("states", .many(input.sun.count), "sunshine states", SunState.read) ?? []
  }

  static func check(_ input: Input, _ expected: [SunState], _ run: inout CaseRun) throws {
    try run.need(.traceHorizon, .sunState)
    let suns = try input.sun.positions(input.place, run)
    let horizon = run.calculations.traceHorizon(input.place, try run.serve(input.terrain), nil)
    for (i, state) in expected.enumerated() {
      let actual = run.calculations.sunState(suns[i], horizon)
      run.findings.same("states[\(i)]", expected: .text(state.name), actual: .text(actual.name))
    }
  }
}

/// README 3.10: the overlay of one instant (OVL-3, OVL-4).
enum OverlayKind: CaseKind {
  static let name = "overlay"

  struct Input: Sendable {
    var centre: LatLon
    var zoom: Double
    var width: Double
    var height: Double
    var cellPt: Double
    var terrain: TerrainInput
    var sun: SunInput
  }

  struct Region: Sendable {
    var from: Double
    var to: Double
    var state: SunState
    var shown: CaseValue
  }

  struct Expected: Sendable {
    var centreCell: SunState?
    var allCells: SunState?
    var knownCells: SunState?
    var regions: [Region]?
    var agreement: Double?
    var readsNoTile = false
    /// Cells next to a region's bound that are not checked.
    var edgeCells: Int?
  }

  /// OVL-9's cell sizes in pt.
  static let cellSizes = ["Fast": 4.0, "Normal": 2.0, "Detailed": 1.0]

  static func input(_ fields: inout FieldReader, _ file: CaseFile) throws -> Input {
    let centre = try Positions.one(&fields)
    let resolution = try fields.text("resolution")
    guard let cellPt = cellSizes[resolution] else {
      throw CaseFailure.malformed("`\(resolution)` is no shade resolution")
    }
    return Input(
      centre: centre, zoom: try fields.number("zoom"), width: try fields.number("width_pt"),
      height: try fields.number("height_pt"), cellPt: cellPt, terrain: try .read(&fields, file, anchor: centre),
      sun: try .read(&fields, many: false))
  }

  static func expected(_ fields: inout FieldReader, _ tolerance: inout FieldReader, _ input: Input) throws -> Expected {
    let state = { (fields: inout FieldReader, name: String) throws -> SunState in
      guard let state = try SunState.read(try fields.value(name)) else {
        throw CaseFailure.malformed("\(name) must be a sunshine state")
      }
      return state
    }
    var out = Expected(
      centreCell: try fields.optional("centre_cell", state), allCells: try fields.optional("all_cells", state),
      knownCells: try fields.optional("known_cells", state))
    out.regions = try fields.optional("regions") {
      try $0.list($1, "regions") { value -> Region? in
        guard case .table(let table) = value else { return nil }
        var region = FieldReader(table, "a region")
        let out = Region(
          from: try region.optional("north_from_m") { try $0.number($1) } ?? -.infinity,
          to: try region.optional("north_to_m") { try $0.number($1) } ?? .infinity, state: try state(&region, "state"),
          shown: CaseValue(value))
        try region.finish()
        return out
      }
    }
    out.agreement = try fields.optional("min_point_agreement_percent") { try $0.number($1) }
    if fields.has("shade5_tiles_only") {
      guard try fields.flag("shade5_tiles_only") else {
        throw CaseFailure.malformed("shade5_tiles_only is never false")
      }
      out.readsNoTile = true
    }
    if out.regions != nil { out.edgeCells = try tolerance.optional("edge_cells") { try $0.integer($1) } }
    return out
  }

  /// A cell of the overlay with what the comparisons need.
  struct Cell {
    var state: SunState?
    var sample: LatLon
    var corner: (x: Double, y: Double)
  }

  static func check(_ input: Input, _ expected: Expected, _ run: inout CaseRun) throws {
    let core = run.calculations
    try run.need(.computeOverlay, .overlayGrid)
    let sun = try input.sun.positions(input.centre, run)[0]
    let grid = OverlayGrid(
      centre: input.centre, mapZoom: input.zoom, widthPt: input.width, heightPt: input.height, cellPt: input.cellPt)
    let terrain = try run.serve(input.terrain)
    guard let overlay = core.computeOverlay(grid, sun, terrain), let lattice = core.lattice(overlay.grid) else {
      throw CaseFailure.malformed("the app computed no overlay for the view")
    }
    let asked = terrain.record.asked
    let hadUnavailable = terrain.record.hadUnavailable
    guard lattice.columns > 0, lattice.rows > 0, overlay.states.count == lattice.columns * lattice.rows else {
      return run.findings.add(
        "cells", expected: .text("\(lattice.columns) × \(lattice.rows) cells"),
        actual: .text("\(overlay.states.count) states"))
    }
    let cells = (0..<lattice.rows).flatMap { row in
      (0..<lattice.columns).map { column in
        Cell(
          state: SunState(rawValue: overlay.states[row * lattice.columns + column]),
          sample: lattice.samplePoint(column: column, row: row), corner: lattice.cornerPt(column: column, row: row))
      }
    }
    try covers(input, lattice, cells, &run)
    if let state = expected.centreCell { try centre(state, input, lattice, cells, &run) }
    if let state = expected.allCells { all("all_cells", state, cells, &run) }
    if let state = expected.knownCells {
      // A cell without ground height is left out only where the overlay met missing data at all.
      if hadUnavailable { try run.need(.terrainSampler) }
      let known = hadUnavailable ? cells.filter { core.heightAt($0.sample, 14, terrain) != nil } : cells
      all("known_cells", state, known, &run)
    }
    for (i, region) in (expected.regions ?? []).enumerated() {
      try check(region, "regions[\(i)]", input, expected.edgeCells, cells, &run)
    }
    if let least = expected.agreement { try agreement(least, sun, terrain, cells, &run) }
    if expected.readsNoTile, !asked.isEmpty {
      let first = asked.map(\.description).sorted().prefix(5).joined(separator: ", ")
      run.findings.add("shade5_tiles_only", expected: .flag(true), actual: .text("\(asked.count) tiles read: \(first)"))
    }
  }

  /// OVL-3: the cells are no larger than the resolution's and cover the whole view. The case's
  /// "every cell" means nothing on an overlay that leaves part of the view out.
  private static func covers(_ input: Input, _ lattice: any CellLattice, _ cells: [Cell], _ run: inout CaseRun) throws {
    try run.need(.worldPt)
    let side = lattice.cellPt * exp2(input.zoom - lattice.mapZoom)
    let centre = run.calculations.worldPt(input.centre, lattice.mapZoom)
    let scale = exp2(lattice.mapZoom - input.zoom)
    let edge = 1e-6
    let (first, last) = (cells[0].corner, cells[cells.count - 1].corner)
    let whole =
      first.x <= centre.x - input.width / 2 * scale + edge && first.y <= centre.y - input.height / 2 * scale + edge
      && last.x + lattice.cellPt >= centre.x + input.width / 2 * scale - edge
      && last.y + lattice.cellPt >= centre.y + input.height / 2 * scale - edge
    if side > input.cellPt + edge {
      run.findings.add("cells", expected: .text("at most \(input.cellPt) pt"), actual: .text("\(side) pt"))
    }
    if !whole { run.findings.add("cells", expected: .text("the whole view"), actual: .text("a part of the view")) }
  }

  /// The cell that holds the map centre; on a shared edge, every cell that holds it.
  private static func centre(
    _ state: SunState, _ input: Input, _ lattice: any CellLattice, _ cells: [Cell], _ run: inout CaseRun
  ) throws {
    let centre = run.calculations.worldPt(input.centre, lattice.mapZoom)
    let edge = 1e-6
    let around = cells.filter {
      $0.corner.x - edge <= centre.x && centre.x <= $0.corner.x + lattice.cellPt + edge
        && $0.corner.y - edge <= centre.y
        && centre.y <= $0.corner.y + lattice.cellPt + edge
    }
    if around.isEmpty || around.contains(where: { $0.state != state }) {
      let states = around.map { CaseValue.text($0.state?.name ?? "no state") }
      run.findings.add(
        "centre_cell", expected: .text(state.name), actual: states.count == 1 ? states[0] : .list(states))
    }
  }

  private static func all(
    _ field: String, _ state: SunState, _ cells: [Cell], _ run: inout CaseRun, expected: CaseValue? = nil,
    tolerance: CaseValue = .text("exact")
  ) {
    let wrong = cells.filter { $0.state != state }
    guard !wrong.isEmpty || cells.isEmpty else { return }
    let counts = Dictionary(grouping: wrong) { $0.state?.name ?? "no state" }.mapValues(\.count)
    let text = counts.sorted { $0.key < $1.key }.map { "\($0.value) \($0.key)" }.joined(separator: ", ")
    let first = wrong.first.map { ", the first at \($0.sample.lat), \($0.sample.lon)" } ?? ""
    run.findings.add(
      field, expected: expected ?? .text(state.name),
      actual: .text(cells.isEmpty ? "no cell" : "\(text) of \(cells.count) cells\(first)"), tolerance: tolerance)
  }

  private static func check(
    _ region: Region, _ field: String, _ input: Input, _ edgeCells: Int?, _ cells: [Cell], _ run: inout CaseRun
  ) throws {
    try run.need(.groundMetresPerPt)
    let side = input.cellPt * run.calculations.groundMetresPerPt(input.centre.lat, input.zoom)
    let margin = Double(edgeCells ?? 0) * side
    let inside = cells.filter {
      let north = ($0.sample.lat - input.centre.lat) * SyntheticTerrain.metresPerDegree
      guard region.from <= north, north < region.to else { return false }
      return edgeCells == nil || (north - region.from > margin && region.to - north > margin)
    }
    all(
      field, region.state, inside, &run, expected: region.shown,
      tolerance: edgeCells.map { .fields([("edge_cells", .number(Double($0)))]) } ?? .text("exact"))
  }

  /// OVL-4: the share of the cells whose state is that of LIGHT-1 at their sample point, with the
  /// overlay's sun. Each point's horizon is traced for the two grid azimuths around the sun's.
  private static func agreement(
    _ least: Double, _ sun: SunPosition, _ terrain: any CaseTerrain, _ cells: [Cell], _ run: inout CaseRun
  ) throws {
    try run.need(.traceHorizon, .sunState)
    let core = run.calculations
    let azimuth = (sun.azimuth * 4).rounded(.down) / 4
    let block = 256
    let agreeing = Mutex(0)
    let points = cells.map { (at: $0.sample, state: $0.state) }
    DispatchQueue.concurrentPerform(iterations: (points.count + block - 1) / block) { b in
      let same = points[b * block..<min(points.count, (b + 1) * block)].count { point in
        core.sunState(sun, core.traceHorizon(point.at, terrain, azimuth...azimuth + 0.25)) == point.state
      }
      agreeing.withLock { $0 += same }
    }
    let share = Double(agreeing.withLock { $0 }) * 100 / Double(points.count)
    if share < least {
      run.findings.add("min_point_agreement_percent", expected: .number(least), actual: .number(share))
    }
  }
}
