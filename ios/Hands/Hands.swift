// The hands of the driver on the simulator (design D6.3, spike S1's option A): one UI test that stays
// connected to the driver and performs its touches, types, and reads the accessibility tree and the
// system's alerts, until `quit` or the end of the link. It knows nothing of Sunshine: the driver
// names the app by its bundle identifier and every place by coordinates. Trust-critical (QA-8).
//
// Every command has `do`, `id` and `bundle`; lengths are in pt from the top left of the app's window,
// or of the screen with `in: "board"`. Every answer has the command's `id`, `ms`, and `error` when it
// could not be carried out.
//
//     ping
//     state                             the app's XCUIApplication.State as `number`
//     activate · home · rotate (to)     the app comes to the front; the Home button; portrait, landscape
//     tap (x, y, count)                 one tap or a double tap
//     drag (x, y, toX, toY, press, speed, hold)
//                                       pt/s; without a hold the finger leaves in motion
//     pinch (is, scale, speed) · turn (is, degrees, speed)
//                                       two fingers on the element with that identifier
//     type (text) · key (key, shift)    into what has the focus
//     wheel (index, to)                 turns a picker's wheel to a value
//     snapshot (type, seconds)          every element of the app as `elements`, a parent before its
//                                       children, each with `parent`; with a type that of the first
//                                       such element, or none when it does not come in time
//     touch (type, is, has, seconds)    taps the middle of an element of the app or of the screen: an
//                                       icon, a button of an alert; answers `exists`
//     look (type, is, has, seconds)     waits so long for an element and describes it; `hittable`: a
//                                       finger would reach it now
//     swipe (to)                        across the screen: left, right, up, down
import XCTest

/// What XCTest reports while a command runs: it goes to the driver with the answer.
private final class Issues {
  private let lock = NSLock()
  private var texts: [String] = []
  func add(_ text: String) {
    lock.lock()
    texts.append(text)
    lock.unlock()
  }
  func take() -> [String] {
    lock.lock()
    defer { lock.unlock() }
    let all = texts
    texts = []
    return all
  }
}

/// The driver's commands, from the thread that reads the link to the test's main thread.
private final class Inbox {
  private let lock = NSCondition()
  private var messages: [Message] = []
  func put(_ message: Message) {
    lock.lock()
    messages.append(message)
    lock.signal()
    lock.unlock()
  }
  func take(seconds: Double) -> Message? {
    lock.lock()
    defer { lock.unlock() }
    if messages.isEmpty { _ = lock.wait(until: Date(timeIntervalSinceNow: seconds)) }
    return messages.isEmpty ? nil : messages.removeFirst()
  }
}

private let issues = Issues()

private func number(_ m: Message, _ key: String, _ otherwise: Double = 0) -> Double {
  (m[key] as? NSNumber)?.doubleValue ?? otherwise
}

private func numbers(_ rect: CGRect) -> [Double] {
  [rect.minX, rect.minY, rect.width, rect.height].map { $0.isFinite ? Double($0) : -1 }
}

@MainActor final class Hands: XCTestCase {
  private let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  private var apps: [String: XCUIApplication] = [:]

  nonisolated override func record(_ issue: XCTIssue) {
    // A remark of the system's performance checker on the threads of a process, not a command that failed.
    if issue.compactDescription.contains("avoid priority inversions") { return }
    issues.add(issue.compactDescription)
  }

  func testServe() {
    continueAfterFailure = true
    // The driver waits for Hands; the other way round only for a driver that has not started.
    guard let link = HandsLink.toDriver(seconds: 600) else {
      print("HANDS no driver on port \(HandsLink.port)")
      return
    }
    // The first look at the system's screen took over a minute in the middle of a step (round 8).
    _ = board.alerts.element(boundBy: 0).exists
    _ = issues.take()
    guard link.send(["hello": "hands"]) else { return }
    let inbox = Inbox()
    let reader = Thread {
      while let message = link.next() { inbox.put(message) }
      inbox.put(["do": "quit"])
    }
    // The main thread waits for it.
    reader.qualityOfService = .userInteractive
    reader.start()
    while true {
      guard let message = inbox.take(seconds: 0.02) else {
        _ = RunLoop.current.run(mode: .default, before: Date())
        continue
      }
      let command = message["do"] as? String ?? ""
      if command == "quit" { break }
      _ = issues.take()
      let start = Date()
      var answer = carryOut(command, message)
      answer["ms"] = Date().timeIntervalSince(start) * 1000
      answer["id"] = message["id"]
      let reported = issues.take()
      if answer["error"] == nil, !reported.isEmpty { answer["error"] = reported.joined(separator: " | ") }
      if !link.send(answer) { break }
    }
    print("HANDS end")
  }

  private func carryOut(_ command: String, _ m: Message) -> Message {
    switch command {
    case "ping": return [:]
    case "state": return ["number": Double(app(m).state.rawValue)]
    case "activate": app(m).activate()
    case "home": XCUIDevice.shared.press(.home)
    case "rotate": XCUIDevice.shared.orientation = (m["to"] as? String) == "landscape" ? .landscapeLeft : .portrait
    case "tap":
      if number(m, "count", 1) == 2 { point(m, "x", "y").doubleTap() } else { point(m, "x", "y").tap() }
    case "drag":
      point(m, "x", "y").press(
        forDuration: number(m, "press", 0.05), thenDragTo: point(m, "toX", "toY"),
        withVelocity: XCUIGestureVelocity(rawValue: CGFloat(number(m, "speed", 1000))),
        thenHoldForDuration: number(m, "hold", 0.1))
    case "pinch", "turn":
      let element = find(m)
      guard element.exists else { return ["error": "no element \(m["is"] ?? "")"] }
      let speed = CGFloat(number(m, "speed", 2))
      if command == "pinch" {
        element.pinch(withScale: CGFloat(number(m, "scale", 1)), velocity: speed)
      } else {
        element.rotate(CGFloat(number(m, "degrees") * .pi / 180), withVelocity: speed)
      }
    case "type": app(m).typeText(m["text"] as? String ?? "")
    case "key": key(m)
    case "wheel":
      app(m).pickerWheels.element(boundBy: Int(number(m, "index"))).adjust(toPickerWheelValue: m["to"] as? String ?? "")
    case "snapshot": return snapshot(m)
    case "touch":
      let element = find(m)
      guard isThere(element, m) else { return ["exists": false] }
      // By its place: `tap()` of the element failed once in 20 tries to say whether an icon can be hit.
      element.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
      return ["exists": true]
    case "look": return look(m)
    case "swipe":
      switch m["to"] as? String ?? "" {
      case "left": board.swipeLeft()
      case "right": board.swipeRight()
      case "up": board.swipeUp()
      default: board.swipeDown()
      }
    default: return ["error": "unknown command \(command)"]
    }
    return [:]
  }

  /// The app that `bundle` names, or the system's own screen.
  private func app(_ m: Message) -> XCUIApplication {
    if m["in"] as? String == "board" { return board }
    let bundle = m["bundle"] as? String ?? ""
    if let known = apps[bundle] { return known }
    let app = XCUIApplication(bundleIdentifier: bundle)
    apps[bundle] = app
    return app
  }

  private func point(_ m: Message, _ x: String, _ y: String) -> XCUICoordinate {
    app(m).coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0))
      .withOffset(CGVector(dx: number(m, x), dy: number(m, y)))
  }

  /// The first element of a `type` whose identifier or label `is` a text or `has` a part of it.
  private func find(_ m: Message) -> XCUIElement {
    let types: [String: XCUIElement.ElementType] = [
      "button": .button, "icon": .icon, "alert": .alert, "switch": .switch, "cell": .cell, "keyboard": .keyboard,
    ]
    var query = app(m).descendants(matching: types[m["type"] as? String ?? ""] ?? .any)
    if let text = m["is"] as? String {
      query = query.matching(NSPredicate(format: "identifier == %@ OR label == %@", text, text))
    }
    if let text = m["has"] as? String {
      query = query.matching(NSPredicate(format: "identifier CONTAINS[c] %@ OR label CONTAINS[c] %@", text, text))
    }
    return query.element(boundBy: Int(number(m, "index")))
  }

  /// `waitForExistence` alone asks for the first time after a second.
  private func isThere(_ element: XCUIElement, _ m: Message) -> Bool {
    element.exists || element.waitForExistence(timeout: number(m, "seconds", 0))
  }

  private func look(_ m: Message) -> Message {
    let element = find(m)
    guard isThere(element, m) else { return ["exists": false] }
    // Not by the frame: an icon of another page of the Home Screen has one on the screen.
    let before = issues.take()
    var isHittable = element.isHittable
    // XCTest now and then fails to say it, and says it the next time (spike S4).
    if !issues.take().isEmpty { isHittable = element.isHittable }
    for text in before { issues.add(text) }
    return [
      "exists": true, "hittable": isHittable, "label": element.label, "identifier": element.identifier,
      "frame": numbers(element.frame),
    ]
  }

  private func key(_ m: Message) {
    let name = m["key"] as? String ?? ""
    let modifiers: XCUIElement.KeyModifierFlags = m["shift"] as? Bool == true ? [.shift] : []
    let named: [String: XCUIKeyboardKey] = [
      "Tab": .tab, "Enter": .return, "Space": .space, "Escape": .escape, "Backspace": .delete,
      "ArrowLeft": .leftArrow, "ArrowRight": .rightArrow, "ArrowUp": .upArrow, "ArrowDown": .downArrow,
    ]
    if let special = named[name] {
      app(m).typeKey(special, modifierFlags: modifiers)
    } else {
      app(m).typeKey(name, modifierFlags: modifiers)
    }
  }

  /// The names of the types that the driver maps to a role; the others keep their number.
  private func typeName(_ type: XCUIElement.ElementType) -> String {
    switch type {
    case .application: return "application"
    case .window: return "window"
    case .button: return "button"
    case .staticText: return "text"
    case .switch, .toggle: return "switch"
    case .slider: return "slider"
    case .link: return "link"
    case .image, .icon: return "image"
    case .textField, .searchField, .secureTextField, .textView: return "field"
    case .scrollView: return "scroller"
    case .keyboard: return "keyboard"
    case .alert: return "alert"
    case .sheet, .dialog: return "dialog"
    case .datePicker, .picker: return "picker"
    case .pickerWheel: return "wheel"
    case .other: return "other"
    default: return "\(type.rawValue)"
    }
  }

  private func snapshot(_ m: Message) -> Message {
    var root: XCUIElement = app(m)
    if m["type"] != nil {
      root = find(m)
      guard isThere(root, m) else { return ["elements": [Message]()] }
    }
    guard let top = try? root.snapshot() else { return ["error": "the app has no accessibility tree"] }
    var elements: [Message] = []
    var waiting: [(element: any XCUIElementSnapshot, parent: Int)] = [(top, -1)]
    while let (element, parent) = waiting.popLast() {
      let index = elements.count
      elements.append([
        "type": typeName(element.elementType), "identifier": element.identifier, "label": element.label,
        "value": element.value.map { "\($0)" } ?? "", "placeholder": element.placeholderValue ?? "",
        "frame": numbers(element.frame), "enabled": element.isEnabled, "selected": element.isSelected,
        "focus": element.hasFocus, "parent": parent,
      ])
      waiting.append(contentsOf: element.children.reversed().map { ($0, index) })
    }
    return ["elements": elements]
  }
}
