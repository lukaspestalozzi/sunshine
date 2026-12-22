// The pattern of unknown (LOOK-3), drawn by one function for the legend, the tape and the map.
import SunshinePresentation
import SwiftUI
import UIKit

extension Hatching {
  /// Fills a rectangle of a context whose y points down: Fog, and the stripes of Hatch on it.
  func draw(in context: CGContext, _ rect: CGRect) {
    context.saveGState()
    context.clip(to: rect)
    context.setFillColor(UIColor(Palette.fog).cgColor)
    context.fill(rect)
    context.setStrokeColor(UIColor(Palette.hatch).cgColor)
    context.setLineWidth(CGFloat(Hatching.stripe))
    let area = LayoutRect(
      x: Double(rect.minX), y: Double(rect.minY), width: Double(rect.width), height: Double(rect.height))
    for line in lines(in: area) {
      context.move(to: CGPoint(x: line.from.x, y: line.from.y))
      context.addLine(to: CGPoint(x: line.to.x, y: line.to.y))
    }
    context.strokePath()
    context.restoreGState()
  }
}

/// A surface of the pattern.
struct HatchingView: View {
  var body: some View {
    Canvas { context, size in
      context.withCGContext { Hatching().draw(in: $0, CGRect(origin: .zero, size: size)) }
    }
  }
}

/// The swatch of a legend's row: a colour, or the pattern. It has no name, the row's text says it all:
/// VoiceOver passes it by.
struct ElementSwatch: View {
  let element: Element
  /// nil: the pattern of unknown.
  let colour: Colour?
  @Environment(\.accessibilityVoiceOverEnabled) private var hasVoiceOver

  var body: some View {
    if element.isShown {
      ground
        .frame(width: CGFloat(Metrics.icon), height: CGFloat(Metrics.icon))
        .described(by: element)
        .accessibilityHidden(hasVoiceOver)
    }
  }

  @ViewBuilder private var ground: some View {
    if let colour {
      Color(colour)
    } else {
      HatchingView()
    }
  }
}
