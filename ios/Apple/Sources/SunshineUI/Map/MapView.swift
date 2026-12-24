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
  private let crosshairMark = MapMark()
  private let overlayMark = MapMark()
  private let sunLineMark = MapMark()
  private let sunSymbolMark = MapMark()
  private let dotMark = MapMark()
  private let accuracyMark = MapMark()
  /// Until the view has drawn the scene on a screen.
  private var isNew = true
  private var isLayingOut = false

  init(scene: MapSceneModel) {
    self.scene = scene
    super.init(frame: .zero)
    // A tile that is not there is Fog (VIEW-6).
    backgroundColor = UIColor(Palette.fog)
    isMultipleTouchEnabled = true
    clipsToBounds = true
    for sublayer in mapLayers { layer.addSublayer(sublayer) }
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
    scene.drawn { [weak self] in self?.drawn() }
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  override func accessibilityIncrement() { scene.map.onAction?("Zoom in") }
  override func accessibilityDecrement() { scene.map.onAction?("Zoom out") }

  /// Draws what the scene says now, and again after its next change, in the same turn of the main
  /// thread as that.
  override func layoutSubviews() {
    super.layoutSubviews()
    isLayingOut = true
    defer { isLayingOut = false }
    let isFirst = isNew && window != nil
    if isFirst { scene.viewBegins() }
    withObservationTracking {
      redraw()
    } onChange: { [weak self] in
      MainActor.assumeIsolated {
        guard let self else { return }
        self.setNeedsLayout()
      }
    }
    if isFirst {
      isNew = false
      scene.viewIsNew()
    }
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if isNew { setNeedsLayout() }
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
    overlayMark.show(scene.overlay.element, CGRect(scene.overlay.frame).intersection(bounds))
    let size = CrosshairModel.size
    crosshairMark.show(
      scene.crosshair.element,
      CGRect(x: scene.crosshair.x - size / 2, y: scene.crosshair.y - size / 2, width: size, height: size))
    sunLineMark.show(scene.sunLine.line, CGRect(scene.sunLine.lineFrame))
    sunSymbolMark.show(scene.sunLine.symbol, CGRect(scene.sunLine.symbolFrame))
  }

  // MARK: What a test build reads (STEPS 4.6 item 9)

  private var mapLayers: [CALayer] { [tileLayer, overlayLayer, sunLineLayer, positionDotLayer, crosshairLayer] }

  /// What the layers show now; the scene asks for it in a test build alone. nil: the view is on no screen.
  private func drawn() -> DrawnMap? {
    guard window != nil else { return nil }
    if !isLayingOut { layoutIfNeeded() }
    var drawn = DrawnMap()
    drawn.tiles = tileLayer.drawn(in: layer)
    for sublayer in layer.sublayers ?? [] {
      if let overlay = sublayer as? OverlayLayer { drawn.overlays += overlay.drawn(in: layer) }
    }
    drawn.attitude = attitude
    // The size of the view is its window's matter, and may follow a keyboard. A transform turns or glides
    // the map.
    drawn.motions = (layer.animationKeys() ?? []).filter { $0.contains("transform") }
    for one in mapLayers { drawn.motions += motions(in: one) }
    return drawn
  }

  private func motions(in layer: CALayer) -> [String] {
    var found = layer.animationKeys() ?? []
    for sublayer in layer.sublayers ?? [] { found += motions(in: sublayer) }
    return found
  }

  /// Where the axes of the tiles point in the window, by the transforms of every layer up to it.
  private var attitude: MapAttitude {
    var whole = CATransform3DIdentity
    var at: CALayer? = tileLayer
    while let one = at, one !== window?.layer {
      whole = CATransform3DConcat(whole, one.transform)
      if let around = one.superlayer { whole = CATransform3DConcat(whole, around.sublayerTransform) }
      at = one.superlayer
    }
    return MapAttitude(
      right: (x: Double(whole.m11), y: Double(whole.m12), z: Double(whole.m13), w: Double(whole.m14)),
      down: (x: Double(whole.m21), y: Double(whole.m22), z: Double(whole.m23), w: Double(whole.m24)))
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

extension CGRect {
  fileprivate init(_ frame: LayoutRect) {
    self.init(x: frame.x, y: frame.y, width: frame.width, height: frame.height)
  }
}

/// Where an element lies that a layer of the map draws: a place without a picture of its own. For
/// assistive technology the map stays one element.
final class MapMark: UIView {
  init() {
    super.init(frame: .zero)
    isUserInteractionEnabled = false
    isHidden = true
  }

  /// Marks the frame of an element while it is shown. Otherwise the mark has neither a place nor a name:
  /// the tests' tree also holds a hidden view of the map, where it last was.
  func show(_ element: Element, _ frame: CGRect) {
    let isShown = element.isShown && !frame.isNull
    isHidden = !isShown
    self.frame = isShown ? frame : .zero
    accessibilityIdentifier = isShown ? element.id.raw : nil
    accessibilityLabel = isShown ? element.accessibleName : nil
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }
}
