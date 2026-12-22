// The map: its layers, and its touches as samples (design D4.7, D5.5, D10). The scene calculates;
// this view moves layers to where the scene says, once per change of the scene.
import SunshinePresentation
// For `withObservationTracking`, which comes with it.
import SwiftUI
import UIKit

final class MapView: UIView {
  private let scene: MapSceneModel
  private let tileLayer = TileLayer()
  private let overlayLayer = OverlayLayer()
  private let sunLineLayer = SunLineLayer()
  private let positionDotLayer = PositionDotLayer()
  private let crosshairLayer = CrosshairLayer()
  private let crosshairMark: MapMark
  private let overlayMark: MapMark
  private let sunLineMark: MapMark
  private let sunSymbolMark: MapMark
  private let dotMark: MapMark
  private let accuracyMark: MapMark

  init(scene: MapSceneModel) {
    self.scene = scene
    crosshairMark = MapMark(scene.crosshair.element)
    overlayMark = MapMark(scene.overlay.element)
    sunLineMark = MapMark(scene.sunLine.line)
    sunSymbolMark = MapMark(scene.sunLine.symbol)
    dotMark = MapMark(scene.position.dot)
    accuracyMark = MapMark(scene.position.accuracy)
    super.init(frame: .zero)
    // A tile that is not there is Fog (VIEW-6).
    backgroundColor = UIColor(Palette.fog)
    isMultipleTouchEnabled = true
    clipsToBounds = true
    for sublayer in [tileLayer, overlayLayer, sunLineLayer, positionDotLayer, crosshairLayer] as [CALayer] {
      layer.addSublayer(sublayer)
    }
    addSubview(overlayMark)
    addSubview(sunLineMark)
    addSubview(sunSymbolMark)
    addSubview(accuracyMark)
    addSubview(dotMark)
    addSubview(crosshairMark)
    // One element with its named actions; a swipe up or down zooms as well (LOOK-5).
    isAccessibilityElement = true
    accessibilityIdentifier = scene.map.id.raw
    accessibilityLabel = scene.map.accessibleName
    accessibilityTraits = [.image, .adjustable]
    accessibilityCustomActions = scene.map.actions.map { name in
      UIAccessibilityCustomAction(name: name) { [weak self] _ in
        self?.scene.map.onAction?(name)
        return true
      }
    }
    // The scene decodes off the main thread; the picture that comes back is ready for the display.
    scene.decode { file in UIImage(data: file)?.preparingForDisplay() }
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  override func accessibilityIncrement() { scene.map.onAction?("Zoom in") }
  override func accessibilityDecrement() { scene.map.onAction?("Zoom out") }

  /// Draws what the scene says now, and again after its next change, in the same turn of the main
  /// thread as that.
  override func layoutSubviews() {
    super.layoutSubviews()
    withObservationTracking {
      redraw()
    } onChange: { [weak self] in
      MainActor.assumeIsolated {
        guard let self else { return }
        self.setNeedsLayout()
      }
    }
  }

  private func redraw() {
    // A layer that is moved would glide there by itself.
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    tileLayer.show(scene, scale: Double(max(traitCollection.displayScale, 1)))
    overlayLayer.show(scene.overlay, scale: Double(max(traitCollection.displayScale, 1)))
    sunLineLayer.show(scene.sunLine)
    positionDotLayer.show(scene.position)
    positionDotLayer.mark(scene.position, dot: dotMark, accuracy: accuracyMark)
    crosshairLayer.show(scene.crosshair)
    CATransaction.commit()
    overlayMark.show(scene.overlay.element, scene.overlay.frame, in: bounds)
    let size = CrosshairModel.size
    crosshairMark.frame = CGRect(
      x: scene.crosshair.x - size / 2, y: scene.crosshair.y - size / 2, width: size, height: size)
    place(sunLineMark, scene.sunLine.line, scene.sunLine.lineFrame)
    place(sunSymbolMark, scene.sunLine.symbol, scene.sunLine.symbolFrame)
  }

  /// A mark that is not shown is no element for the tests either.
  private func place(_ mark: MapMark, _ element: Element, _ frame: LayoutRect) {
    mark.isHidden = !element.isShown
    mark.frame = CGRect(x: frame.x, y: frame.y, width: frame.width, height: frame.height)
  }

  // MARK: Touches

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

/// Where an element lies that a layer of the map draws: a place without a picture of its own. For
/// assistive technology the map stays one element.
final class MapMark: UIView {
  init(_ element: Element) {
    super.init(frame: .zero)
    isUserInteractionEnabled = false
    accessibilityIdentifier = element.id.raw
    accessibilityLabel = element.accessibleName
  }

  /// Marks the part of a frame that lies in the map view, while its element is shown.
  func show(_ element: Element, _ frame: LayoutRect, in view: CGRect) {
    isHidden = !element.isShown
    let part = CGRect(x: frame.x, y: frame.y, width: frame.width, height: frame.height).intersection(view)
    self.frame = part.isNull ? .zero : part
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }
}
