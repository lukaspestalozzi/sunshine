import SunshineAgent
import SunshineCore

/// The model's part of steps 62 to 99 beyond a tap and a path. Package 10 fills it.
extension ModelTouch {
  func pinch(about p: ScreenPoint, scale: Double) async throws { throw ModelDevice.cannot("a pinch") }
  func rotate(about p: ScreenPoint, degrees: Double) async throws { throw ModelDevice.cannot("a rotation") }
  func tilt(about p: ScreenPoint, by dy: Double) async throws { throw ModelDevice.cannot("a tilt") }
  func key(_ k: Key) async throws { throw ModelDevice.cannot("the key \(k.rawValue)") }
  func pick(date: CivilDate) async throws { throw ModelDevice.cannot("the date dialog's controls") }
  func pick(time: WallTime) async throws { throw ModelDevice.cannot("the clock dialog's controls") }
}
