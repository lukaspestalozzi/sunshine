// The time tape: draws the strip, the hours and the needle, and forwards its touches (INFO-5, design
// D4.7, D5.5). For assistive technology it is one adjustable control (APPLE-3).
import SunshineCore
import SunshinePresentation
// For `withObservationTracking`, which comes with it.
import SwiftUI
import UIKit

final class TimeTapeView: UIView {
  /// Of the hour labels, at the device's text size.
  var labelFont: UIFont {
    didSet {
      if labelFont != oldValue { setNeedsDisplay() }
    }
  }

  private let model: TapeModel
  private let stripMark = MapMark()
  private let needleMark = MapMark()
  /// The panel's scroll view, when it scrolls.
  private weak var scroller: UIScrollView?

  init(model: TapeModel, font: UIFont) {
    self.model = model
    labelFont = font
    super.init(frame: .zero)
    backgroundColor = UIColor(Palette.paper)
    contentMode = .redraw
    isMultipleTouchEnabled = true
    addSubview(stripMark)
    addSubview(needleMark)
    isAccessibilityElement = true
    accessibilityIdentifier = model.tape.id.raw
    accessibilityLabel = model.tape.accessibleName
    accessibilityTraits = .adjustable
    accessibilityCustomActions = model.tape.actions.map { name in
      UIAccessibilityCustomAction(name: name) { [weak self] _ in
        self?.model.tape.onAction?(name)
        return true
      }
    }
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  // With VoiceOver a swipe up is `Later` and a swipe down `Earlier` (APPLE-3).
  override func accessibilityIncrement() { model.tape.onAction?("Later") }
  override func accessibilityDecrement() { model.tape.onAction?("Earlier") }

  /// Follows the model: once more after its next change, in the same turn of the main thread as that.
  override func layoutSubviews() {
    super.layoutSubviews()
    model.viewChanged(widthPt: Double(bounds.width))
    withObservationTracking {
      follow()
    } onChange: { [weak self] in
      MainActor.assumeIsolated {
        guard let self else { return }
        self.setNeedsLayout()
      }
    }
  }

  /// Reads everything that `draw` uses, so that a change of it comes back here.
  private func follow() {
    accessibilityValue = model.tape.value
    _ = model.ticks
    _ = model.strip.pieces
    stripMark.show(model.strip.strip, strip)
    let width = CGFloat(TapeMetrics.needle + 2 * TapeMetrics.needleEdge)
    needleMark.show(
      model.needle,
      CGRect(x: bounds.midX - width / 2, y: 0, width: width, height: CGFloat(TapeMetrics.strip + TapeMetrics.tick)))
    setNeedsDisplay()
  }

  // MARK: Drawing

  /// The part of the selected day that the tape shows.
  private var strip: CGRect {
    let left = max(bounds.minX, onPixel(bounds.midX + CGFloat(model.dayStart)))
    let right = min(bounds.maxX, onPixel(bounds.midX + CGFloat(model.dayEnd)))
    return CGRect(x: left, y: 0, width: max(0, right - left), height: CGFloat(TapeMetrics.strip))
  }

  /// The states meet between two pixels: in one that each covered in part, the Fog below them would show.
  private func onPixel(_ x: CGFloat) -> CGFloat { (x * contentScaleFactor).rounded() / contentScaleFactor }

  override func draw(_ rect: CGRect) {
    guard let context = UIGraphicsGetCurrentContext() else { return }
    let strip = self.strip
    // What is not computed yet is Fog (LOOK-1).
    fill(context, strip, Palette.fog)
    for piece in model.strip.pieces {
      let left = max(strip.minX, onPixel(bounds.midX + CGFloat(model.x(of: piece.start))))
      let right = min(strip.maxX, onPixel(bounds.midX + CGFloat(model.x(of: piece.end))))
      guard left < right else { continue }
      draw(piece.state, in: context, CGRect(x: left, y: strip.minY, width: right - left, height: strip.height))
    }
    for tick in model.ticks { draw(tick, in: context, below: strip.maxY) }
    drawNeedle(in: context)
  }

  private func draw(_ state: StepState, in context: CGContext, _ rect: CGRect) {
    switch state {
    case .sun: fill(context, rect, Palette.sun)
    case .shade: fill(context, rect, Palette.shade)
    case .night: fill(context, rect, Palette.night)
    case .unknown:
      // The pattern moves with the strip.
      Hatching(originX: Double(bounds.midX) + model.dayStart).draw(in: context, rect)
    case .notComputed: break
    }
  }

  private func draw(_ tick: TapeTick, in context: CGContext, below top: CGFloat) {
    let x = bounds.midX + CGFloat(tick.x)
    guard x > bounds.minX - 1, x < bounds.maxX + 1 else { return }
    let width = CGFloat(TapeMetrics.tickWidth)
    fill(context, CGRect(x: x - width / 2, y: top, width: width, height: CGFloat(TapeMetrics.tick)), Palette.ink)
    let text = NSAttributedString(
      string: tick.label, attributes: [.font: labelFont, .foregroundColor: UIColor(Palette.ink)])
    let size = text.size()
    guard model.showsLabel(of: tick, width: Double(size.width)) else { return }
    text.draw(at: CGPoint(x: x - size.width / 2, y: top + CGFloat(TapeMetrics.tick + TapeMetrics.labelGap)))
  }

  private func drawNeedle(in context: CGContext) {
    let height = CGFloat(TapeMetrics.strip + TapeMetrics.tick)
    let ink = CGFloat(TapeMetrics.needle)
    let whole = ink + 2 * CGFloat(TapeMetrics.needleEdge)
    fill(context, CGRect(x: bounds.midX - whole / 2, y: 0, width: whole, height: height), Palette.paper)
    fill(context, CGRect(x: bounds.midX - ink / 2, y: 0, width: ink, height: height), Palette.ink)
  }

  private func fill(_ context: CGContext, _ rect: CGRect, _ colour: Colour) {
    context.setFillColor(UIColor(colour).cgColor)
    context.fill(rect)
  }

  // MARK: Touches

  /// The panel's scroll view waits before it hands on a touch; the tape follows from the first pt.
  override func didMoveToWindow() {
    super.didMoveToWindow()
    var view = superview
    while let next = view, !(next is UIScrollView) { view = next.superview }
    scroller = view as? UIScrollView
    scroller?.delaysContentTouches = false
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .began) }
  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .moved) }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .ended) }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { forward(touches, .cancelled) }

  private func forward(_ touches: Set<UITouch>, _ phase: SunshinePresentation.TouchPhase) {
    model.touches(
      touches.map { touch in
        let point = touch.location(in: self)
        return model.sample(
          id: ObjectIdentifier(touch).hashValue, phase: phase, x: Double(point.x), y: Double(point.y),
          realMs: touch.timestamp * 1000)
      })
    // A finger that has the strip does not scroll the panel as well.
    if let scroller, scroller.isScrollEnabled == model.isDragging { scroller.isScrollEnabled = !model.isDragging }
  }
}
