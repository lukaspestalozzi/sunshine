// The debug box (CFG-4): the lines of the groups whose switches are on, each with the latest value
// since the launch, in the words and the order of overview decision 15.
import Observation
import SunshineState

@MainActor @Observable public final class DebugBoxModel {
  /// One row for each line of the groups whose switch is on.
  public let box = ListElement<Element>(.debugBox)

  @ObservationIgnored private let app: AppState
  /// Every line once, by its name: a new value is a new text of the same row.
  @ObservationIgnored private var lines: [String: Element] = [:]
  /// The names of the lines that have no value yet.
  private var empty: Set<String> = []

  public init(_ app: AppState) {
    self.app = app
    box.isShown = false
    app.settings.observe { [weak self] in self?.show() }
    app.stats.observe { [weak self] in self?.show() }
    app.point.observe { [weak self] in self?.show() }
    app.overlay.observe { [weak self] in self?.show() }
    app.agreement.observe { [weak self] in self?.show() }
    show()
  }

  /// The rows to draw where only so many lines have room (VIEW-11); nil: all. Those without a value
  /// give way first, and the rest keep their order.
  public func rows(in room: Int?) -> [Element] {
    let rows = box.rows
    guard let room, room < rows.count else { return rows }
    let names = Set(empty.compactMap { lines[$0] }.map(ObjectIdentifier.init))
    let ranked = rows.indices.sorted {
      let (a, b) = (names.contains(ObjectIdentifier(rows[$0])), names.contains(ObjectIdentifier(rows[$1])))
      return a == b ? $0 < $1 : !a
    }
    return ranked.prefix(room).sorted().map { rows[$0] }
  }

  // MARK: The lines

  private typealias Line = (name: String, value: String?)

  private func show() {
    let values = app.settings.values
    var shown: [Line] = []
    if values.debugTimings { shown += timings }
    if values.debugTiles { shown += tiles }
    if values.debugDayState { shown += dayState }
    if values.debugAgreement { shown.append(("Agreement", agreement)) }
    let rows = shown.map { line -> Element in
      let row = lines[line.name] ?? Element(.unnamed, .text)
      lines[line.name] = row
      // An absent value is said in words (STATE-1).
      let text = "\(line.name): \(line.value ?? "none yet")"
      if row.text != text { row.text = text }
      return row
    }
    let names = Set(shown.filter { $0.value == nil }.map(\.name))
    if empty != names { empty = names }
    if !rows.elementsEqual(box.rows, by: ===) { box.rows = rows }
    if box.isShown == rows.isEmpty { box.isShown = !rows.isEmpty }
  }

  private var timings: [Line] {
    let timings = app.stats.timings
    var horizon = timings.horizon.map(Self.duration)
    if let whole = horizon, let tiles = timings.horizonTiles {
      horizon = "\(whole), of it \(Self.duration(tiles)) on tiles"
    }
    return [
      ("Horizon", horizon), ("Sun periods", timings.sunPeriods.map(Self.duration)),
      ("Overlay", timings.overlay.map(Self.duration)), ("Whole day", timings.wholeDay.map(Self.duration)),
    ]
  }

  private var tiles: [Line] {
    let counts = app.stats.tiles
    let memory = Self.number(Double(counts.memoryBytes) / 1_048_576, decimals: 1)
    return [
      ("Overlay tiles", counts.byNeed[.overlay].map(Self.sources)),
      ("Horizon tiles", counts.byNeed[.horizon].map(Self.sources)),
      ("Memory", "\(memory) MiB of elevation tiles"),
    ]
  }

  private var dayState: [Line] {
    let day = app.overlay.dayStats
    let area = day.area.map { area in
      let (width, height) = (Self.number(area.widthPt, decimals: 0), Self.number(area.heightPt, decimals: 0))
      return "\(width) × \(height) pt, zoom \(Self.number(area.mapZoom, decimals: 2))"
    }
    return [
      ("Steps ready", day.steps > 0 ? "\(app.overlay.readySteps) of \(day.steps)" : nil),
      ("Cell and step", day.resolution.map { "\(Self.number($0.cellPt, decimals: 0)) pt, \($0.stepMinutes) min" }),
      ("Area and zoom", area),
      ("Reused cells", day.area == nil ? nil : "\(Self.number(day.reusedCells * 100, decimals: 0)) %"),
      ("Kept days", day.keptDays > 0 ? "\(day.keptDays)" : nil),
    ]
  }

  private var agreement: String? {
    app.agreement.share.map { "\(Self.number($0 * 100, decimals: 1)) % of \(app.agreement.cells) cells" }
  }

  private static func sources(_ counts: SourceCounts) -> String {
    "network \(counts.network), storage \(counts.storage), memory \(counts.memory), "
      + "unavailable \(counts.unavailable)"
  }

  /// Whole ms, and tenths below 10 ms.
  static func duration(_ ms: Double) -> String { "\(number(ms, decimals: ms < 9.95 ? 1 : 0)) ms" }

  /// A number that is not negative, with 0 to 2 decimals.
  private static func number(_ value: Double, decimals: Int) -> String {
    let scale = [1, 10, 100][decimals]
    let whole = Int((value * Double(scale)).rounded())
    guard decimals > 0 else { return "\(whole)" }
    let part = "\(whole % scale)"
    return "\(whole / scale)." + String(repeating: "0", count: decimals - part.count) + part
  }
}
