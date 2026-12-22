import SunshineAgent
import SunshineCore

// The window and the text size of the simulated device (steps 44 to 46 and 251). Trust-critical
// (QA-8).

extension WindowMetrics {
  /// The full-screen window of a device that the definitions use, in portrait or in landscape; nil
  /// where no device has one of that size (STEPS 7.6, G7).
  static func fullScreen(width: Double, height: Double) -> WindowMetrics? {
    devices.first { $0.width == width && $0.height == height }
      ?? devices.first { $0.width == height && $0.height == width }?.turned
  }

  /// The same window after the device has turned (step 45): width and height swap, and the insets turn
  /// with the device. In landscape an iPhone has the room of its camera on both sides and a lower home
  /// indicator; an iPad has the same insets. The simulator's windows have the system's own.
  var turned: WindowMetrics {
    if let known = Self.devices.first(where: { $0.width == height && $0.height == width }) { return known }
    if scale == 2 {
      return WindowMetrics(
        width: height, height: width, top: top, bottom: bottom, left: left, right: right, scale: scale)
    }
    return WindowMetrics(width: height, height: width, bottom: 21, left: top, right: top, scale: scale)
  }

  func hasSize(of other: WindowMetrics) -> Bool { width == other.width && height == other.height }
}

/// Step 46: iOS offers no text size in percent, but the sizes of Dynamic Type. The size whose body
/// text is nearest stands for the step's (APPLE-3); 100 % is `L` with a body of 17 pt.
///
///     step    size                 body    of 100 %   off by
///     80 %    XS                   14 pt     82.4 %    2.4
///     85 %    XS                   14 pt     82.4 %   -2.6
///     100 %   L                    17 pt      100 %    0
///     200 %   AccessibilityL       33 pt    194.1 %   -5.9
///     310 %   AccessibilityXXXL    53 pt    311.8 %    1.8
enum DynamicType {
  struct Size: Hashable {
    /// UIKit's name of the category.
    var category: String
    var percent: Double
  }

  static func nearest(to percent: Double) -> Size {
    let sizes = SimulatorSystem.textSizes.map { Size(category: $0.category, percent: $0.body / 17 * 100) }
    return sizes.min { abs($0.percent - percent) < abs($1.percent - percent) }!
  }
}

extension World {
  /// Step 44: a full-screen window of a device that the definitions use.
  func setWindow(width: Double, height: Double) async throws {
    try await device.system.setWindow(width: width, height: height, aboutThatSize: false)
    try await windowChanged(to: .fullScreen(width: width, height: height))
  }

  /// Step 45.
  func rotate(to orientation: Orientation) async throws {
    try await device.system.rotate(to: orientation)
    let isTurned = (window.width > window.height) == (orientation == .landscape)
    try await windowChanged(to: isTurned ? window : window.turned)
    guard (window.width > window.height) == (orientation == .landscape) else {
      throw StepError("the window is \(window.written) after the turn to \(orientation.rawValue)")
    }
  }

  /// Step 251: the size nearest to that one that the iPad gives, which may differ by 10 % of it.
  func resizeOnIPad(aboutWidth width: Double, height: Double) async throws {
    let screen = [scenario.window.width, scenario.window.height].sorted()
    guard screen == [820, 1180] else {
      throw StepError("only the iPad resizes a window: the scenario states no window of 820 × 1180 pt (step 44)")
    }
    try await device.system.setWindow(width: width, height: height, aboutThatSize: true)
    try await windowChanged(to: nil)
    guard abs(window.width - width) <= width / 10, abs(window.height - height) <= height / 10 else {
      throw StepError("the iPad gave a window of \(window.written), more than 10 % off")
    }
  }

  /// The window as the device has it now, also for the next launch. Without a process nobody reads it:
  /// then it is the one that the step states.
  private func windowChanged(to stated: WindowMetrics?) async throws {
    if await device.process.isRunning {
      window = try await device.screen.window()
    } else if let stated {
      window = stated
    } else {
      throw StepError("the app's process does not run: nobody can say which window it has")
    }
  }
}

extension WindowMetrics {
  /// For messages.
  var written: String {
    let numbers = [width, height].map { $0 == $0.rounded() ? "\(Int($0))" : "\($0)" }
    return "\(numbers[0]) × \(numbers[1]) pt"
  }
}
