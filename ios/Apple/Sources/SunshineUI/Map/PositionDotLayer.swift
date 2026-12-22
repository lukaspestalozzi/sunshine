// The position dot and its accuracy circle (POS-4): two discs that are moved, and drawn again only when
// the circle's size changes.
import SunshinePresentation
import UIKit

final class PositionDotLayer: CALayer {
  private var circle: CAShapeLayer?
  private var dot: CAShapeLayer?
  /// The circle's radius as it is drawn.
  private var radius = 0.0

  @MainActor func show(_ position: PositionDotModel) {
    if dot == nil { addDiscs() }
    isHidden = position.centre == nil
    guard let centre = position.centre else { return }
    let colour = UIColor(position.isFresh ? Palette.here : Palette.stale)
    circle?.fillColor = colour.withAlphaComponent(CGFloat(PositionDotModel.circleOpacity)).cgColor
    dot?.fillColor = colour.cgColor
    if radius != position.accuracyRadiusPt {
      radius = position.accuracyRadiusPt
      circle?.path = disc(radius)
    }
    circle?.position = CGPoint(x: centre.x, y: centre.y)
    dot?.position = CGPoint(x: centre.x, y: centre.y)
  }

  /// Puts the places of the two elements where the discs are drawn.
  @MainActor func mark(_ position: PositionDotModel, dot: MapMark, accuracy: MapMark) {
    dot.isHidden = !position.dot.isShown
    accuracy.isHidden = !position.accuracy.isShown
    guard let centre = position.centre else { return }
    let reach = PositionDotModel.size / 2
    let wide = position.accuracyRadiusPt
    dot.frame = CGRect(x: centre.x - reach, y: centre.y - reach, width: 2 * reach, height: 2 * reach)
    accuracy.frame = CGRect(x: centre.x - wide, y: centre.y - wide, width: 2 * wide, height: 2 * wide)
  }

  @MainActor private func addDiscs() {
    let circle = CAShapeLayer()
    let dot = CAShapeLayer()
    // The edge lies half inside and half outside of the path.
    dot.path = disc((PositionDotModel.size - PositionDotModel.edge) / 2)
    dot.strokeColor = UIColor(Palette.paper).cgColor
    dot.lineWidth = CGFloat(PositionDotModel.edge)
    addSublayer(circle)
    addSublayer(dot)
    self.circle = circle
    self.dot = dot
  }

  private func disc(_ radius: Double) -> CGPath {
    CGPath(ellipseIn: CGRect(x: -radius, y: -radius, width: 2 * radius, height: 2 * radius), transform: nil)
  }
}
