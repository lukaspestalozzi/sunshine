import SunshineAgent
import SunshineCore

/// The base steps: S (1, 3, 4), the app's start and its close (51, 52, 54), a tap (79) and what is
/// shown (100, 102). Package 02.
extension Registry {
  mutating func base() {
    define(1, "datetime") { world, _, args in
      let (date, time) = try args.datetime(0)
      try world.setStart(try world.instant(date, time))
    }
    define(3, "duration") { world, _, args in try await world.advance(byMs: try args.milliseconds(0)) }
    define(4, "instant") { world, _, args in
      let written = try args.instant(0)
      if case .after(_, let request) = written, world.log.request(request) == nil {
        try await world.advance(to: world.now + 3_600_000) { world.log.request(request) != nil }
        guard world.log.request(request) != nil else { throw StepError("the request was not sent within 1 h") }
      }
      guard let instant = try world.instant(written) else { throw StepError("the request was not sent") }
      try await world.advance(to: instant)
    }

    define(51) { world, _, _ in
      try await world.launch()
      try await world.settleSecond()
    }
    define(52, "position", "zoom") { world, _, args in
      try world.store(.lastView(try args.position(0), zoom: try args.number(1)))
      try await world.launch()
      try await world.settleSecond()
    }
    define(54) { world, _, _ in try await world.end(.closedByUser) }

    define(79, "target", "target") { world, _, args in
      let id = try await world.tap(try args.target(0), in: args.has(1) ? try args.target(1) : nil)
      if id == "location-button" || id.hasPrefix("search-result-") { try await world.settleSecond() }
    }

    define(100, "target") { world, _, args in
      let target = try args.target(0)
      let isShown = try Snapshot(await world.device.screen.snapshot()).find(target) != nil
      if args.hasPart(0), isShown { throw StepError("\(target) is shown") }
      if !args.hasPart(0), !isShown { throw StepError("\(target) is not shown") }
    }
    define(102, "target", "text", "text-tolerance") { world, _, args in
      let snapshot = try await Snapshot(of: world)
      let found = snapshot.visibleText(try snapshot.element(try args.target(0)))
      let expected = try await world.filled(try args.text(1))
      let tolerance = args.has(2) ? try TextTolerance(try args.raw(2)) : nil
      guard tolerance?.accepts(found, for: expected) ?? (Array(found.unicodeScalars) == Array(expected.unicodeScalars))
      else { throw StepError("found `\(found)`") }
    }

    // The self-test's own step: a command to the stub, kept until it runs (D6.7).
    defineOwn(9001, "the stub does {text}") { world, device, args in
      let command = try args.text(0)
      if world.isRunning { try await device.side.stub(command) } else { world.stubCommands.append(command) }
    }
  }
}

/// `{text-tolerance}`: how far each time or each number of a text may differ; the rest is equal.
public struct TextTolerance: Sendable {
  private enum Kind { case minutes, number, percent }
  private let kind: Kind
  private let value: Double

  public init(_ written: String) throws {
    guard let m = written.wholeMatch(of: /with each (time|number) ±([\d.]+)( min| % of its value)?/) else {
      throw StepError("no text tolerance: \(written)")
    }
    value = try StepValues.number(m.2)
    kind = m.1 == "time" ? .minutes : (m.3 == nil ? .number : .percent)
  }

  public func accepts(_ found: String, for expected: String) -> Bool {
    let (a, b) = (parts(found), parts(expected))
    guard a.texts == b.texts, a.values.count == b.values.count, !b.values.isEmpty else { return false }
    return zip(a.values, b.values).allSatisfy { found, expected in
      switch kind {
      case .minutes:
        // Around midnight, 23:59 and 00:01 are 2 min apart.
        let apart = abs(found - expected)
        return min(apart, 1440 - apart) <= value
      // The tolerance's end is included, also where a decimal has no exact binary form.
      case .number: return abs(found - expected) <= value + 1e-9
      case .percent: return abs(found - expected) <= abs(expected) * value / 100 + 1e-9
      }
    }
  }

  /// The text cut at its times or numbers, and their values.
  private func parts(_ s: String) -> (texts: [String], values: [Double]) {
    var texts: [String] = []
    var values: [Double] = []
    var rest = Substring(s)
    while true {
      if kind == .minutes {
        guard let m = rest.firstMatch(of: /(?:[01]\d|2[0-3]):[0-5]\d/) else { break }
        texts.append(String(rest[..<m.range.lowerBound]))
        let digits = m.output.split(separator: ":").compactMap { Double($0) }
        values.append(digits[0] * 60 + digits[1])
        rest = rest[m.range.upperBound...]
      } else {
        guard let m = rest.firstMatch(of: /[-−]?\d+(?:\.\d+)?/) else { break }
        texts.append(String(rest[..<m.range.lowerBound]))
        values.append((try? StepValues.number(m.output)) ?? .nan)
        rest = rest[m.range.upperBound...]
      }
    }
    return (texts + [String(rest)], values)
  }
}

extension World {
  /// Taps an element as step 79 does: scrolls it into view first only when no part of it can be
  /// tapped. Gives the test id of the element, or of the nearest one around it that has one.
  @discardableResult
  public func tap(_ target: Target, in container: Target? = nil) async throws -> String {
    var snapshot = try await Snapshot(of: self)
    let within = try container.map { try snapshot.element($0) }
    if let within, case .text(let text) = target,
      let link = snapshot.elements[within].links.first(where: { $0.text == text })
    {
      try await device.touch.tap(link.frame.centre, count: 1, fingers: 1)
      return snapshot.elements[within].id
    }
    var i = try snapshot.element(target, within: within)
    if snapshot.tappablePoint(of: i) == nil {
      guard let scroller = snapshot.scroller(of: i) else {
        throw StepError("\(target) is on the screen, but no part of it can be tapped")
      }
      try await scrollIntoView(i, by: scroller, snapshot)
      snapshot = try await Snapshot(of: self)
      i = try snapshot.element(target, within: try container.map { try snapshot.element($0) })
    }
    guard let point = snapshot.tappablePoint(of: i) else { throw StepError("no part of \(target) can be tapped") }
    try await device.touch.tap(point, count: 1, fingers: 1)
    return snapshot.idAround(i)
  }

  /// Drags the scrolling element until the element's nearer edge is inside it.
  private func scrollIntoView(_ i: Int, by scroller: Int, _ snapshot: Snapshot) async throws {
    let area = snapshot.elements[scroller].frame
    let frame = snapshot.elements[i].frame
    let distance = frame.y >= area.y ? area.maxY - frame.maxY : area.y - frame.y
    var left = distance
    // A finger stays inside the element, 10 pt from its edges, and moves at most half of it.
    while abs(left) > 0.01 {
      let part = max(-area.height / 2, min(area.height / 2, left))
      let from = ScreenPoint(x: area.centre.x, y: area.centre.y - part / 2)
      try await device.touch.path([
        [
          TimedPoint(x: from.x, y: from.y, ms: 0), TimedPoint(x: from.x, y: from.y + part, ms: 300),
          TimedPoint(x: from.x, y: from.y + part, ms: 500),
        ]
      ])
      left -= part
    }
  }

  /// A `{text}` with the placeholders of STEPS 3.2 filled: `<version>` and `<bundle id>`.
  func filled(_ text: String) async throws -> String {
    guard text.contains("<version>") || text.contains("<bundle id>") else { return text }
    let app = try await device.system.installedApp()
    return text.replacing("<version>", with: app.version).replacing("<bundle id>", with: app.bundleIdentifier)
  }
}

extension Snapshot {
  /// Where a finger reaches the element: the centre of the part of its touch area that lies in the
  /// window and in the visible part of every scrolling element around it.
  func tappablePoint(of i: Int) -> ScreenPoint? {
    // An open dialog takes every touch.
    if let dialog = elements.lastIndex(where: { $0.role == "dialog" && $0.isShown }) {
      guard sequence(first: i, next: { parent(of: $0) }).contains(dialog) else { return nil }
    }
    var visible: ScreenRect? = elements[i].touchFrame ?? elements[i].frame
    var at = scroller(of: i)
    while let s = at {
      visible = visible?.intersection(elements[s].frame)
      at = scroller(of: s)
    }
    if let window = elements.first?.frame { visible = visible?.intersection(window) }
    return visible?.centre
  }

  func idAround(_ i: Int) -> String {
    var at: Int? = i
    while let here = at {
      if !elements[here].id.isEmpty { return elements[here].id }
      at = parent(of: here)
    }
    return ""
  }
}
