import UIKit

/// S5's app: says what the device's settings are, and shows one control at a time.
@MainActor func makeRoot() -> UIViewController {
  let screen = DeviceController()
  AppLink.shared.start { command, message, reply in reply(screen.answer(command, message)) }
  return screen
}

final class DeviceController: UIViewController {
  private var picker: UIDatePicker?
  private var keys: [Message] = []

  override var canBecomeFirstResponder: Bool { true }

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .white
  }

  func answer(_ command: String, _ message: Message) -> Message {
    switch command {
    case "device":
      return device()
    case "show":
      show(message["what"] as? String ?? "", date: number(message, "date"))
      return [:]
    case "date":
      return ["date": picker?.date.timeIntervalSince1970 ?? 0]
    case "keys":
      let seen = keys
      keys = []
      return ["keys": seen, "first": isFirstResponder]
    default:
      return ["error": "unknown command \(command)"]
    }
  }

  private func device() -> Message {
    guard let window = view.window, let scene = window.windowScene else { return ["error": "no window"] }
    let frame = window.convert(window.bounds, to: scene.screen.coordinateSpace)
    return [
      "textSize": UIApplication.shared.preferredContentSizeCategory.rawValue,
      "body": Double(UIFont.preferredFont(forTextStyle: .body).pointSize),
      "reduceMotion": UIAccessibility.isReduceMotionEnabled,
      "boldText": UIAccessibility.isBoldTextEnabled,
      "increaseContrast": UIAccessibility.isDarkerSystemColorsEnabled,
      "window": numbers(frame), "screen": numbers(scene.screen.bounds),
    ]
  }

  /// `wheels` and `calendar` are the two pickers of the app's dialogs, in 24-hour form and UTC;
  /// `keys` makes the screen itself take a hardware keyboard's keys.
  private func show(_ what: String, date: Double) {
    picker?.removeFromSuperview()
    picker = nil
    keys = []
    resignFirstResponder()
    if what == "keys" { becomeFirstResponder() }
    if what != "wheels" && what != "calendar" { return }
    let picker = UIDatePicker()
    picker.locale = Locale(identifier: "en_GB")
    picker.timeZone = TimeZone(identifier: "UTC")
    picker.datePickerMode = what == "wheels" ? .time : .date
    picker.preferredDatePickerStyle = what == "wheels" ? .wheels : .inline
    picker.date = Date(timeIntervalSince1970: date)
    picker.frame = CGRect(x: 20, y: 120, width: 360, height: what == "wheels" ? 216 : 360)
    view.addSubview(picker)
    self.picker = picker
  }

  override func pressesBegan(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
    for press in presses {
      guard let key = press.key else { continue }
      keys.append([
        "code": Int(key.keyCode.rawValue), "shift": key.modifierFlags.contains(.shift), "text": key.characters,
      ])
    }
  }
}
