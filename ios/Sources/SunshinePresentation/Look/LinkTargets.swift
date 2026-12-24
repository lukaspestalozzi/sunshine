// Where the links inside a text are touched (LOOK-5): every link takes the whole height of its line,
// which is 24 pt or more, and at least 24 pt of its width, and no place belongs to two links. The view
// sets the text and draws it; what stands where is calculated here.

/// A text with links that is set in lines, from its top left corner, in pt.
public struct LinkLineLayout: Sendable, Hashable {
  /// What one line of the text holds of a link; a link that wraps has several parts.
  public struct Part: Sendable, Hashable {
    /// The link, counted from 0 in the text, and the line.
    public var link, line: Int
    /// Its edges in the line.
    public var from, to: Double

    public init(link: Int, line: Int, from: Double, to: Double) {
      self.link = link
      self.line = line
      self.from = from
      self.to = to
    }
  }

  /// A part's place for a finger.
  public struct Target: Sendable, Hashable {
    public var link: Int
    public var place: LayoutRect
  }

  /// With the margin above the first line and below the last one.
  public let size: LayoutSize
  /// How far the first line's place reaches over the text, and the last one's below it.
  public let margin: Double
  public let targets: [Target]
  private let pitch: Double

  /// `spacing`: between two lines, `width`: the widest line's.
  public init(lines: Int, lineHeight: Double, spacing: Double, width: Double, parts: [Part]) {
    pitch = Self.pitch(lineHeight, spacing)
    margin = Self.margin(lineHeight: lineHeight, spacing: spacing)
    let width = parts.isEmpty ? width : max(width, Metrics.linkTarget)
    size = LayoutSize(width: width, height: Double(lines) * pitch)
    var targets: [Target] = []
    for line in 0..<lines {
      let own = parts.filter { $0.line == line && $0.to > $0.from }.sorted { $0.from < $1.from }
      for (i, part) in own.enumerated() {
        // Two links share the text between them.
        let low = i == 0 ? 0 : (own[i - 1].to + part.from) / 2
        let high = i == own.count - 1 ? width : (part.to + own[i + 1].from) / 2
        let wide = min(max(part.to - part.from, Metrics.linkTarget), high - low)
        let x = min(max((part.from + part.to - wide) / 2, low), high - wide)
        targets.append(
          Target(link: part.link, place: LayoutRect(x: x, y: Double(line) * pitch, width: wide, height: pitch)))
      }
    }
    self.targets = targets
  }

  /// What the text's place loses above and below when it is laid out without the margin: the text then
  /// stands as if it had no links.
  public static func margin(lineHeight: Double, spacing: Double) -> Double {
    (pitch(lineHeight, spacing) - lineHeight) / 2
  }

  /// From one line to the next.
  private static func pitch(_ lineHeight: Double, _ spacing: Double) -> Double {
    max(lineHeight + spacing, Metrics.linkTarget)
  }

  /// The top of a line's text.
  public func top(of line: Int) -> Double { Double(line) * pitch + margin }

  /// The link that a finger at a place means.
  public func link(atX x: Double, y: Double) -> Int? {
    targets.first {
      x >= $0.place.x && x < $0.place.x + $0.place.width && y >= $0.place.y && y < $0.place.y + $0.place.height
    }?.link
  }

  /// The place of a link for assistive technology: of several parts the widest one, so that its middle
  /// lies on the link.
  public func place(of link: Int) -> LayoutRect? {
    targets.filter { $0.link == link }.map(\.place).max { $0.width < $1.width }
  }
}
