// The headline with the day's sun periods (INFO-8): it wraps between its parts, never inside one.
import SunshinePresentation
import SwiftUI

struct HeadlineView: View {
  let model: HeadlineModel
  @Environment(\.dynamicTypeSize) private var textSize

  var body: some View {
    // A space of the text is about a quarter of its size wide.
    Flow(gap: TypeStyle.heading.font(at: textSize).pointSize / 4) {
      ForEach(Array(model.parts.enumerated()), id: \.offset) { part in
        Text(part.element)
          .typeset(.heading)
          .drawn(in: .plain)
          .fixedSize(horizontal: false, vertical: true)
      }
    }
    .described(by: model.headline)
  }
}

/// Puts its parts beside each other, and on the next line where one has no room any more. At its ideal
/// width it is as wide as its widest part, so that the badge keeps its place beside a headline that
/// wraps.
private struct Flow: Layout {
  let gap: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    var widest: CGFloat = 0
    for part in subviews { widest = max(widest, part.sizeThatFits(.unspecified).width) }
    let width = proposal.width ?? widest
    let places = frames(of: subviews, width: width)
    var size = CGSize.zero
    for place in places {
      size.width = max(size.width, place.maxX)
      size.height = max(size.height, place.maxY)
    }
    return size
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    let places = frames(of: subviews, width: bounds.width)
    for i in places.indices {
      subviews[i].place(
        at: CGPoint(x: bounds.minX + places[i].minX, y: bounds.minY + places[i].minY), anchor: .topLeading,
        // A whole pt more than the text took: its lines do not break anew by a rounding.
        proposal: ProposedViewSize(width: places[i].width.rounded(.up) + 1, height: nil))
    }
  }

  private func frames(of subviews: Subviews, width: CGFloat) -> [CGRect] {
    var places: [CGRect] = []
    var (x, y, height): (CGFloat, CGFloat, CGFloat) = (0, 0, 0)
    for part in subviews {
      var size = part.sizeThatFits(.unspecified)
      // Wider than a line: it wraps in itself, because nothing is cut (LOOK-5).
      if size.width > width { size = part.sizeThatFits(ProposedViewSize(width: width, height: nil)) }
      // Half a pt more or less is rounding: a line that just fitted still fits when it is placed.
      if x > 0, x + size.width > width + 0.5 {
        (x, y) = (0, y + height)
        height = 0
      }
      places.append(CGRect(x: x, y: y, width: size.width, height: size.height))
      x += size.width + gap
      height = max(height, size.height)
    }
    return places
  }
}
