// What the agent reads of the window (design D5.3 point 4, D6.3): whether it has settled, its size,
// its pixels; and the element that a turn is performed on. The other readings are in
// `ScreenReadings.swift`, what the driver does in the app's process in `ScreenControls.swift`.
import Foundation
import SunshineAgent
import UIKit

@MainActor final class ScreenAgent: NSObject {
  let window: UIWindow
  private var link: CADisplayLink?
  private var frames = 0
  /// The display frame at which nothing was left to do; nil while something is.
  private var calmSince: Int?
  /// When the keyboard began to move; one that never says that it has arrived counts for a second.
  private var keyboardSince: Double?
  private var anchor: UIView?

  init(window: UIWindow) {
    self.window = window
    super.init()
    let link = CADisplayLink(target: self, selector: #selector(refresh))
    link.isPaused = true
    link.add(to: .main, forMode: .common)
    self.link = link
    let centre = NotificationCenter.default
    for name in [UIResponder.keyboardWillShowNotification, UIResponder.keyboardWillHideNotification] {
      centre.addObserver(self, selector: #selector(keyboardBegins), name: name, object: nil)
    }
    for name in [UIResponder.keyboardDidShowNotification, UIResponder.keyboardDidHideNotification] {
      centre.addObserver(self, selector: #selector(keyboardEnds), name: name, object: nil)
    }
  }

  @objc private func refresh() { frames += 1 }
  @objc private func keyboardBegins() { keyboardSince = CACurrentMediaTime() }
  @objc private func keyboardEnds() { keyboardSince = nil }

  // MARK: Idle

  /// A message of the driver may have changed the screen: one more display frame must pass.
  func messageCame() { calmSince = nil }

  /// What has not settled, by name. The app's own layout and drawing end with the flush; the display
  /// frame after it, which a touch and a picture need, is waited for only where `isLast` holds.
  func unsettled(isLast: Bool) -> [String] {
    // In the background nothing is drawn.
    guard window.windowScene?.activationState != .background else { return [] }
    (window.rootViewController as? StubScreen)?.refresh()
    window.layoutIfNeeded()
    CATransaction.flush()
    var left: [String] = []
    if let keyboardSince, CACurrentMediaTime() - keyboardSince < 1 { left.append("the keyboard moves") }
    if isInTransition(window.rootViewController) { left.append("a view controller is in a transition") }
    if isScrolling(window) { left.append("a scroll view moves") }
    if let stub = window.rootViewController as? StubScreen, stub.waitsForTap {
      left.append("the stub waits for a second tap")
    }
    if let name = animation(in: window.layer) { left.append("the animation \(name)") }
    guard left.isEmpty else {
      calmSince = nil
      return left
    }
    guard isLast else { return [] }
    if let calmSince, frames > calmSince {
      link?.isPaused = true
      return []
    }
    if calmSince == nil { calmSince = frames }
    link?.isPaused = false
    return [Agent.displayFrame]
  }

  private func isInTransition(_ controller: UIViewController?) -> Bool {
    guard let controller else { return false }
    return controller.transitionCoordinator != nil || controller.isBeingPresented || controller.isBeingDismissed
      || isInTransition(controller.presentedViewController)
  }

  private func isScrolling(_ view: UIView) -> Bool {
    if let view = view as? UIScrollView, view.isTracking || view.isDragging || view.isDecelerating { return true }
    return view.subviews.contains { isScrolling($0) }
  }

  /// The first animation of the tree that ends; one that repeats for ever, such as a text cursor's, is
  /// decoration, and so is everything of the cursor itself.
  private func animation(in layer: CALayer) -> String? {
    if layer.delegate is any UITextCursorView { return nil }
    for key in layer.animationKeys() ?? [] {
      let count = layer.animation(forKey: key)?.repeatCount ?? 0
      if count < 1_000_000 { return key }
    }
    for sublayer in layer.sublayers ?? [] {
      if let found = animation(in: sublayer) { return found }
    }
    return nil
  }

  // MARK: The window

  func metrics() -> WindowMetrics {
    let size = window.bounds.size
    let insets = window.safeAreaInsets
    return WindowMetrics(
      width: Double(size.width), height: Double(size.height), top: Double(insets.top), bottom: Double(insets.bottom),
      left: Double(insets.left), right: Double(insets.right), scale: Double(window.traitCollection.displayScale))
  }

  /// The window as it is drawn, in sRGB (spike S2, in-process).
  func pixels(_ area: PixelArea) throws -> PixelBlock {
    let scale = Double(window.traitCollection.displayScale)
    let frame = area.frame
    let width = Int((frame.width * scale).rounded())
    let height = Int((frame.height * scale).rounded())
    guard width > 0, height > 0, let space = CGColorSpace(name: CGColorSpace.sRGB),
      let context = CGContext(
        data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4, space: space,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
    else { throw SideError(.refused, "no pixels of \(frame.width) × \(frame.height) pt") }
    // UIKit's directions: the origin at the top left.
    context.translateBy(x: 0, y: CGFloat(height))
    context.scaleBy(x: scale, y: -scale)
    context.translateBy(x: -frame.x, y: -frame.y)
    UIGraphicsPushContext(context)
    let isDrawn = window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    UIGraphicsPopContext()
    guard isDrawn, let data = context.data else { throw SideError(.broken, "the window could not be drawn") }
    return PixelBlock(
      width: width, height: height, scale: scale, rgba: Blob(Data(bytes: data, count: width * height * 4)))
  }

  // MARK: The turn of two fingers

  /// Puts the transparent element of the turn at `x, y, width, height`, or takes it away. Its touches
  /// go to what lies under it.
  func placeAnchor(_ frame: [Double]) {
    anchor?.removeFromSuperview()
    anchor = nil
    guard frame.count == 4 else { return }
    let view = UIView(frame: CGRect(x: frame[0], y: frame[1], width: frame[2], height: frame[3]))
    view.isUserInteractionEnabled = false
    view.isAccessibilityElement = true
    view.accessibilityIdentifier = "harness-anchor"
    view.accessibilityLabel = "harness-anchor"
    window.addSubview(view)
    anchor = view
  }
}
