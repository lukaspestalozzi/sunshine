// What the driver does in the app's process, because XCTest cannot do it or takes too long (design
// D6.3, D6.6; spikes S1, S3, S5): a window of the iPad, a day of the calendar, a field's whole text
// in one change, three keys, the system's question for the location, and the count of the touches.
// Trust-critical (QA-8).
import Foundation
import SunshineAgent
import SunshineApple
import SunshinePlatform
import UIKit
import UIKit.UIGestureRecognizerSubclass

extension ScreenAgent {
  /// Gives the app's window a size inside its scene; without one it fills the scene.
  func setSize(_ size: [Double]) {
    guard let scene = window.windowScene else { return }
    window.frame =
      size.count == 2 ? CGRect(x: 0, y: 0, width: size[0], height: size[1]) : scene.coordinateSpace.bounds
    window.layoutIfNeeded()
  }

  private func all(in view: UIView) -> [UIView] { [view] + view.subviews.flatMap { all(in: $0) } }

  // MARK: The pickers (92, 93)

  private func openPicker(_ isWanted: (UIDatePicker.Mode) -> Bool) throws -> (UIDatePicker, Calendar) {
    let pickers = all(in: window).compactMap { $0 as? UIDatePicker }
    guard let picker = pickers.last(where: { isWanted($0.datePickerMode) }) else {
      throw SideError(.refused, "no dialog with such a picker is open")
    }
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = picker.timeZone ?? .current
    return (picker, calendar)
  }

  /// Sets the calendar's day as a tap on it does: its value, then the event of a change.
  func pick(day: [Int]) throws {
    let (picker, calendar) = try openPicker { $0 == .date }
    var parts = calendar.dateComponents([.hour, .minute, .second], from: picker.date)
    guard day.count == 3 else { throw SideError(.broken, "a day has three numbers") }
    parts.year = day[0]
    parts.month = day[1]
    parts.day = day[2]
    guard let date = calendar.date(from: parts) else { throw SideError(.refused, "no such day: \(day)") }
    picker.setDate(date, animated: false)
    // A day before the first or after the last one cannot be picked.
    let shown = calendar.dateComponents([.year, .month, .day], from: picker.date)
    guard [shown.year, shown.month, shown.day] == [day[0], day[1], day[2]] else {
      throw SideError(.refused, "the calendar does not offer the day \(day)")
    }
    picker.sendActions(for: .valueChanged)
  }

  /// `HH:mm` of the clock's wheels.
  func pickedTime() throws -> String {
    let (picker, calendar) = try openPicker { $0 == .time }
    let parts = calendar.dateComponents([.hour, .minute], from: picker.date)
    return String(format: "%02d:%02d", parts.hour ?? -1, parts.minute ?? -1)
  }

  /// What the system's picker in a dialog stands at (115 to 117): of the calendar the day and the first and
  /// the last one that it offers, as `YYYY-MM-DD`, or `none` where it has no such limit; of the wheels the
  /// time, as `HH:MM`.
  func picker(in dialog: String) throws -> [String] {
    guard dialog == "date-dialog" else { return [try pickedTime()] }
    let (picker, calendar) = try openPicker { $0 == .date }
    return [picker.date, picker.minimumDate, picker.maximumDate].map { (date: Date?) -> String in
      guard let date else { return "none" }
      let parts = calendar.dateComponents([.year, .month, .day], from: date)
      return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }
  }

  // MARK: Sliders (89)

  /// The middle of the thumb of the slider under a point at its lowest value, at its highest one and
  /// now, all across the window, and its height; empty where no slider of UIKit is.
  func track(ofSliderAt point: [Double]) -> [Double] {
    guard point.count == 2 else { return [] }
    let place = CGPoint(x: point[0], y: point[1])
    let sliders = all(in: window).compactMap { $0 as? UISlider }
    guard let slider = sliders.last(where: { $0.convert($0.bounds, to: window).contains(place) }) else { return [] }
    let bounds = slider.bounds
    let track = slider.trackRect(forBounds: bounds)
    let thumbs = [slider.minimumValue, slider.maximumValue, slider.value].map { value -> CGPoint in
      let thumb = slider.thumbRect(forBounds: bounds, trackRect: track, value: value)
      return slider.convert(CGPoint(x: thumb.midX, y: thumb.midY), to: window)
    }
    return thumbs.map { Double($0.x) } + [Double(thumbs[2].y)]
  }

  // MARK: Text and keys (85, 86)

  private var focused: UIView? { all(in: window).first { $0.isFirstResponder } }
  var editsText: Bool { focused is any UITextInput }

  /// What the edited field shows, and what the app's model has of it.
  func typed(_ agent: Agent) -> TypedReading {
    guard let field = focused as? UITextField else { return TypedReading() }
    return TypedReading(shown: field.text ?? "", known: agent.knownText(of: field.accessibilityIdentifier))
  }

  /// Selects everything and inserts the text: one change, as a paste makes it.
  func replaceText(with text: String) throws {
    guard let field = focused as? any UITextInput,
      let everything = field.textRange(from: field.beginningOfDocument, to: field.endOfDocument)
    else { throw SideError(.refused, "no text field has the focus") }
    field.selectedTextRange = everything
    if text.isEmpty { field.deleteBackward() } else { field.insertText(text) }
  }

  /// A key of a hardware keyboard that nobody types with: the key command for it that is nearest to
  /// what has the focus.
  func press(_ name: String) throws {
    let inputs = ["Enter": "\r", "Escape": UIKeyCommand.inputEscape, "Backspace": UIKeyCommand.inputDelete]
    guard let input = inputs[name] else { throw SideError(.broken, "no key \(name)") }
    var top = window.rootViewController
    while let presented = top?.presentedViewController { top = presented }
    var responder: UIResponder? = focused ?? top?.view
    while let now = responder {
      if let command = now.keyCommands?.first(where: { $0.input == input && $0.modifierFlags.isEmpty }),
        let action = command.action
      {
        let target = now.target(forAction: action, withSender: command)
        UIApplication.shared.sendAction(action, to: target, from: command, for: nil)
        return
      }
      responder = now.next
    }
    // XCTest cannot say what the app would do with it (spike S5).
    throw SideError(.notOnThisDevice, "the app has no key command for \(name), and XCTest does not deliver that key")
  }
}

/// The system's own question (steps 29, 31 and 256), by the delivered app's own code for it: it is
/// asked when the app under test asks the simulated location for access, which holds what the scenario
/// states.
@MainActor final class LocationQuestion {
  /// The one that asked last; most scenarios ask nothing.
  private var device: DeviceLocation?
  /// How many of the app's questions have been passed on.
  private var passedOn = 0
  private var isAsked = false

  /// Whether the system would ask. A new location manager reads it from the system; one that lives on
  /// knows only what it was told, and it was not always told of a reset by `simctl` (round 10).
  static var isUndecided: Bool { DeviceLocation().access == .notDetermined }

  /// Whether it waits for the user's answer.
  var isOpen: Bool {
    if isAsked, !Self.isUndecided { isAsked = false }
    return isAsked
  }

  func follow(_ reading: LocationReading) {
    // A new scenario counts anew.
    passedOn = min(passedOn, reading.questions)
    guard reading.questions > passedOn else { return }
    passedOn = reading.questions
    let device = DeviceLocation()
    self.device = device
    guard device.access == .notDetermined else { return }
    isAsked = true
    device.requestWhenInUse()
  }
}

/// Counts the fingers that have left the window, whatever took the touch: the driver goes on once the app
/// has had the touch that XCTest made. It recognises nothing and holds nothing back.
final class TouchCounter: UIGestureRecognizer {
  private(set) var lifted = 0

  init() {
    super.init(target: nil, action: nil)
    cancelsTouchesInView = false
    delaysTouchesBegan = false
    delaysTouchesEnded = false
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) { left(touches, event) }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) { left(touches, event) }
  override func canPrevent(_ other: UIGestureRecognizer) -> Bool { false }
  override func canBePrevented(by other: UIGestureRecognizer) -> Bool { false }

  private func left(_ touches: Set<UITouch>, _ event: UIEvent) {
    lifted += touches.count
    let isOver = event.touches(for: self)?.allSatisfy { $0.phase == .ended || $0.phase == .cancelled } ?? true
    if isOver { state = .failed }
  }
}
