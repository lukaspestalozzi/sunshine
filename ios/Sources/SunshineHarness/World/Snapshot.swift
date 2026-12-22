import SunshineAgent

/// A snapshot of the screen with the readings that every area needs: finding a `{target}` (STEPS
/// 3.2) and the visible text of an element (3.4).
public struct Snapshot: Sendable {
  public let elements: [ElementSnapshot]
  private let parents: [Int?]

  public init(_ elements: [ElementSnapshot]) {
    self.elements = elements
    var parents = [Int?](repeating: nil, count: elements.count)
    for (i, e) in elements.enumerated() { for child in e.children { parents[child] = i } }
    self.parents = parents
  }

  @MainActor
  public init(of world: World) async throws { self.init(try await world.device.screen.snapshot()) }

  /// The text of the element and its descendants in reading order, each part trimmed, joined by one
  /// space, every run of white space made one space.
  public func visibleText(_ i: Int) -> String {
    parts(i).joined(separator: " ")
  }

  private func parts(_ i: Int) -> [String] {
    let e = elements[i]
    guard e.isShown else { return [] }
    let own = e.text.split(whereSeparator: \.isWhitespace).joined(separator: " ")
    // A link that XCTest gives as a part of its line is written in the line's text already.
    let further = e.children.flatMap { child -> [String] in
      let parts = parts(child)
      return elements[child].role == "link" && own.contains(parts.joined(separator: " ")) ? [] : parts
    }
    return (own.isEmpty ? [] : [own]) + further
  }

  func parent(of i: Int) -> Int? { parents[i] }

  /// Whether the element and everything around it are shown.
  public func isShown(_ i: Int) -> Bool {
    var at: Int? = i
    while let here = at {
      guard elements[here].isShown else { return false }
      at = parents[here]
    }
    return true
  }

  /// Whether `inner` is `outer` or lies in it.
  public func isInside(_ inner: Int, _ outer: Int) -> Bool {
    var at: Int? = inner
    while let here = at {
      if here == outer { return true }
      at = parents[here]
    }
    return false
  }

  /// The shown element that the target names; nil when there is none. Throws when a text fits
  /// several elements, none of which lies in another. `within`: only inside that element.
  public func find(_ target: Target, within: Int? = nil) throws -> Int? {
    let candidates = elements.indices.filter { i in isShown(i) && within.map { isInside(i, $0) } ?? true }
    switch target {
    case .id(let id): return candidates.first { elements[$0].id == id }
    case .text(let text):
      let fits = candidates.filter { visibleText($0) == text }
      let innermost = fits.filter { i in !fits.contains { $0 != i && isInside($0, i) } }
      guard innermost.count <= 1 else {
        let places = innermost.map { (i: Int) -> String in
          let id = sequence(first: i, next: { self.parents[$0] }).map { elements[$0].id }.first { !$0.isEmpty }
          return "#\(id ?? "?")"
        }
        throw StepError("\(target) is there \(innermost.count) times, in \(places)")
      }
      return innermost.first
    }
  }

  /// As `find`, but a step that needs the element fails without it.
  public func element(_ target: Target, within: Int? = nil) throws -> Int {
    guard let i = try find(target, within: within) else {
      let ids = elements.indices.filter { isShown($0) && !elements[$0].id.isEmpty }.map { "#\(elements[$0].id)" }
      throw StepError(
        "\(target) is not on the screen, which shows \(ids.isEmpty ? "nothing" : ids.joined(separator: " "))")
    }
    return i
  }

  /// The nearest scrolling element around an element.
  public func scroller(of i: Int) -> Int? {
    sequence(first: i, next: { parents[$0] }).dropFirst().first { elements[$0].scroll != nil }
  }
}
