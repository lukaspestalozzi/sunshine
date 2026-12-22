// The map: its layers, and its touches as samples (design D4.7, D5.5, D10). Skeleton: package 22
// writes it.
import SunshinePresentation
import UIKit

final class MapView: UIView {
  private let scene: MapSceneModel
  private let tileLayer = TileLayer()
  private let overlayLayer = OverlayLayer()
  private let sunLineLayer = SunLineLayer()
  private let positionDotLayer = PositionDotLayer()
  private let crosshairLayer = CrosshairLayer()

  init(scene: MapSceneModel) {
    self.scene = scene
    super.init(frame: .zero)
    isMultipleTouchEnabled = true
    clipsToBounds = true
    for sublayer in [tileLayer, overlayLayer, sunLineLayer, positionDotLayer, crosshairLayer] as [CALayer] {
      layer.addSublayer(sublayer)
    }
    isAccessibilityElement = true
    accessibilityIdentifier = scene.map.id.raw
    accessibilityLabel = scene.map.accessibleName
    accessibilityTraits = .image
    accessibilityCustomActions = scene.map.actions.map { name in
      UIAccessibilityCustomAction(name: name) { [weak self] _ in
        self?.scene.map.onAction?(name)
        return true
      }
    }
    redraw()
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  /// Moves the layers to where the scene says.
  func redraw() {
    tileLayer.show(scene.tiles)
    overlayLayer.show(scene.overlay)
    sunLineLayer.show(scene.sunLine)
    positionDotLayer.show(scene.position)
    crosshairLayer.show(scene.crosshair)
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .began) }
  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .moved) }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .ended) }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .cancelled) }

  private func forward(_ touches: Set<UITouch>, _ phase: SunshinePresentation.TouchPhase) {
    scene.touches(
      touches.map { touch in
        let point = touch.location(in: self)
        return scene.sample(
          id: ObjectIdentifier(touch).hashValue, phase: phase, x: Double(point.x), y: Double(point.y),
          realMs: touch.timestamp * 1000)
      })
  }
}
