// The sun line and its symbol (INFO-10): Ink on an edge of Paper, as the crosshair, which covers its
// beginning; at its end a disc with an Ink edge.
import SunshinePresentation
import UIKit

final class SunLineLayer: CALayer {
  private struct Parts {
    let edge = CAShapeLayer()
    let line = CAShapeLayer()
    let halo = CAShapeLayer()
    let disc = CAShapeLayer()
    let stripes = CAShapeLayer()
    let rim = CAShapeLayer()
  }

  private var parts: Parts?

  @MainActor func show(_ sunLine: SunLineModel) {
    guard let end = sunLine.end else {
      isHidden = true
      return
    }
    isHidden = false
    let parts = self.parts ?? makeParts()
    self.parts = parts
    draw(sunLine, to: end, parts)
    fill(sunLine.fill, parts)
    for layer in [parts.halo, parts.disc, parts.stripes, parts.rim] { layer.position = CGPoint(x: end.x, y: end.y) }
  }

  @MainActor private func draw(_ sunLine: SunLineModel, to end: (x: Double, y: Double), _ parts: Parts) {
    let path = CGMutablePath()
    path.move(to: CGPoint(x: sunLine.start.x, y: sunLine.start.y))
    path.addLine(to: CGPoint(x: end.x, y: end.y))
    for layer in [parts.edge, parts.line] {
      layer.path = path
      switch sunLine.style {
      case .solid:
        layer.lineDashPattern = nil
        layer.lineCap = .butt
      case .dashed:
        layer.lineDashPattern = [10, 7]
        layer.lineCap = .butt
      case .dotted:
        // Round dots: no length but that of their caps.
        layer.lineDashPattern = [0, 7]
        layer.lineCap = .round
      }
    }
  }

  @MainActor private func fill(_ fill: SunSymbolFill, _ parts: Parts) {
    let ground: Colour
    switch fill {
    case .sun: ground = Palette.sun
    case .empty: ground = Palette.paper
    case .night: ground = Palette.night
    case .hatched, .fog: ground = Palette.fog
    }
    parts.disc.fillColor = UIColor(ground).cgColor
    parts.stripes.isHidden = fill != .hatched
  }

  @MainActor private func makeParts() -> Parts {
    let parts = Parts()
    for layer in [parts.edge, parts.line] { layer.fillColor = nil }
    parts.edge.strokeColor = UIColor(Palette.paper).cgColor
    parts.edge.lineWidth = CGFloat(SunLineModel.width + 2 * SunLineModel.edge)
    parts.line.strokeColor = UIColor(Palette.ink).cgColor
    parts.line.lineWidth = CGFloat(SunLineModel.width)

    // The disc, from its middle: Paper around the Ink edge, then what fills it.
    let radius = SunLineModel.symbolRadius
    let rim = radius - SunLineModel.edge
    let inner = rim - SunLineModel.width
    parts.halo.path = circle(radius)
    parts.halo.fillColor = UIColor(Palette.paper).cgColor
    parts.disc.path = circle(rim)
    parts.stripes.path = stripes(in: inner)
    parts.stripes.strokeColor = UIColor(Palette.hatch).cgColor
    parts.stripes.lineWidth = CGFloat(Hatching.stripe)
    let mask = CAShapeLayer()
    mask.path = circle(inner)
    parts.stripes.mask = mask
    parts.rim.path = circle(rim - SunLineModel.width / 2)
    parts.rim.fillColor = nil
    parts.rim.strokeColor = UIColor(Palette.ink).cgColor
    parts.rim.lineWidth = CGFloat(SunLineModel.width)
    for layer in [parts.edge, parts.line, parts.halo, parts.disc, parts.stripes, parts.rim] { addSublayer(layer) }
    return parts
  }

  private func circle(_ radius: Double) -> CGPath {
    CGPath(ellipseIn: CGRect(x: -radius, y: -radius, width: 2 * radius, height: 2 * radius), transform: nil)
  }

  /// The pattern of unknown over the disc (LOOK-3).
  private func stripes(in radius: Double) -> CGPath {
    let path = CGMutablePath()
    let area = LayoutRect(x: -radius, y: -radius, width: 2 * radius, height: 2 * radius)
    for line in Hatching().lines(in: area) {
      path.move(to: CGPoint(x: line.from.x, y: line.from.y))
      path.addLine(to: CGPoint(x: line.to.x, y: line.to.y))
    }
    return path
  }
}
