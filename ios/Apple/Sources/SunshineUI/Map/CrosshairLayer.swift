// The crosshair (VIEW-7): arms of Ink on an edge of Paper, drawn once and then only moved.
import SunshinePresentation
import UIKit

final class CrosshairLayer: CAShapeLayer {
  private var arms: CAShapeLayer?

  @MainActor func show(_ crosshair: CrosshairModel) {
    if arms == nil {
      let ink = CAShapeLayer()
      ink.path = outline(CrosshairModel.arms)
      ink.fillColor = UIColor(Palette.ink).cgColor
      path = outline(CrosshairModel.edges)
      fillColor = UIColor(Palette.paper).cgColor
      addSublayer(ink)
      arms = ink
    }
    position = CGPoint(x: crosshair.x, y: crosshair.y)
  }

  private func outline(_ parts: [LayoutRect]) -> CGPath {
    let outline = CGMutablePath()
    for part in parts { outline.addRect(CGRect(x: part.x, y: part.y, width: part.width, height: part.height)) }
    return outline
  }
}
