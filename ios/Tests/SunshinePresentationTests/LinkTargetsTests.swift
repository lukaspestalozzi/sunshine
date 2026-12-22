import SunshinePresentation
import Testing

/// Links inside text: at least 24 × 24 pt to touch, and no place belongs to two (LOOK-5).
struct LinkTargetsTests {
  typealias Part = LinkLineLayout.Part

  /// The style `small` at the default text size.
  private static let height = TypeStyle.small.size * Typeface.lineShare

  private static func layout(_ lines: Int, height: Double = height, width: Double = 300, _ parts: [Part])
    -> LinkLineLayout
  {
    LinkLineLayout(
      lines: lines, lineHeight: height, spacing: TypeStyle.small.linkSpacing, width: width, parts: parts)
  }

  private static func overlap(_ a: LayoutRect, _ b: LayoutRect) -> Bool {
    min(a.x + a.width, b.x + b.width) - max(a.x, b.x) > 1e-9
      && min(a.y + a.height, b.y + b.height) - max(a.y, b.y) > 1e-9
  }

  /// The least and the default text size, and the largest one.
  @Test(arguments: [height * 0.8, height, height * 3])
  func growToWhatAFingerNeedsAndKeepApart(height: Double) {
    let layout = Self.layout(
      3, height: height,
      [
        Part(link: 0, line: 0, from: 90, to: 180), Part(link: 1, line: 1, from: 0, to: 9),
        Part(link: 2, line: 1, from: 20, to: 30), Part(link: 3, line: 1, from: 60, to: 70),
        Part(link: 4, line: 2, from: 294, to: 300),
      ])
    #expect(layout.targets.map(\.link) == [0, 1, 2, 3, 4])
    for (i, target) in layout.targets.enumerated() {
      let place = target.place
      #expect(place.height >= 24)
      #expect(place.x >= 0 && place.x + place.width <= layout.size.width)
      #expect(place.y >= 0 && place.y + place.height <= layout.size.height + 1e-9)
      for other in layout.targets[..<i] { #expect(!Self.overlap(place, other.place)) }
    }
    // Links 1 and 2 stand so near to each other that both cannot have 24 pt.
    #expect(layout.targets.map { $0.place.width >= 24 } == [true, false, true, true, true])
    #expect(layout.targets[0].place.x == 90 && layout.targets[0].place.width == 90)
    #expect(layout.targets[4].place.x == 276)
  }

  @Test func keepTheTextWhereItStandsWithoutLinks() {
    let spacing = TypeStyle.small.linkSpacing
    let layout = Self.layout(2, [Part(link: 0, line: 0, from: 0, to: 50)])
    #expect(abs(layout.size.height - 2 * layout.margin - (2 * Self.height + spacing)) < 1e-9)
    #expect(layout.top(of: 0) == layout.margin)
    #expect(abs(layout.top(of: 1) - layout.top(of: 0) - Self.height - spacing) < 1e-9)
    #expect(layout.margin == LinkLineLayout.margin(lineHeight: Self.height, spacing: spacing))
    // Between two lines with links of one card no place is lost and none is in both.
    #expect(2 * layout.margin <= Metrics.gap)
  }

  @Test func findALinkThatWrapsInEachOfItsParts() {
    let layout = Self.layout(
      2,
      [
        Part(link: 0, line: 0, from: 270, to: 300), Part(link: 0, line: 1, from: 0, to: 80),
        Part(link: 1, line: 1, from: 120, to: 160),
      ])
    #expect(layout.link(atX: 285, y: 2) == 0)
    #expect(layout.link(atX: 10, y: layout.size.height - 1) == 0)
    #expect(layout.link(atX: 140, y: layout.size.height - 1) == 1)
    #expect(layout.link(atX: 100, y: 5) == nil)
    #expect(layout.link(atX: 285, y: -1) == nil)
    let place = layout.place(of: 0)
    #expect(place == LayoutRect(x: 0, y: 24, width: 80, height: 24))
    #expect(layout.place(of: 2) == nil)
  }

  @Test func giveALonelyShortLinkItsWidth() {
    let layout = Self.layout(1, width: 12, [Part(link: 0, line: 0, from: 0, to: 12)])
    #expect(layout.size.width == 24 && layout.place(of: 0)?.width == 24)
    #expect(Self.layout(1, width: 12, []).size.width == 12)
  }
}
