import XCTest

/// What XCTest reports while a command runs: it goes back to the driver with the answer and does
/// not fail the test.
private final class Issues: @unchecked Sendable {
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
private final class Inbox: @unchecked Sendable {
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

/// One test that stays connected to the driver and does what it says, until `quit` or the end of
/// the link. It knows nothing of the app.
@MainActor final class Hands: XCTestCase {
  private let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  private var apps: [String: XCUIApplication] = [:]

  nonisolated override func record(_ issue: XCTIssue) { issues.add(issue.compactDescription) }

  func testServe() {
    continueAfterFailure = true
    guard let link = Link.toDriver(seconds: 60) else {
      print("HANDS no driver on port \(driverPort)")
      return
    }
    link.post(["hello": "hands", "connect_ms": link.connectMs])
    let inbox = Inbox()
    Thread.detachNewThread {
      while let message = link.next() { inbox.put(message) }
      inbox.put(["do": "quit"])
    }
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
      answer["issues"] = issues.take()
      link.post(answer)
    }
    print("HANDS end")
  }

  private func carryOut(_ command: String, _ m: Message) -> Message {
    switch command {
    case "ping":
      return [:]
    case "state":
      return ["state": Int(app(m).state.rawValue)]
    case "activate":
      app(m).activate()
    case "home":
      XCUIDevice.shared.press(.home)
    case "rotate":
      XCUIDevice.shared.orientation = (m["to"] as? String) == "landscape" ? .landscapeLeft : .portrait
    case "tap":
      point(m, "x", "y").tap()
    case "drag":
      point(m, "x", "y").press(
        forDuration: number(m, "press", 0.05), thenDragTo: point(m, "toX", "toY"),
        withVelocity: velocity(m), thenHoldForDuration: number(m, "hold", 0.1))
    case "pinch":
      let element = find(m)
      if !element.exists { return ["error": "no such element"] }
      element.pinch(withScale: number(m, "scale", 2), velocity: number(m, "speed", 2))
    case "type":
      app(m).typeText(m["text"] as? String ?? "")
    case "key":
      return key(m)
    case "snapshot":
      return snapshot(m)
    case "tree":
      return ["tree": (m["in"] as? String == "board" ? board : app(m)).debugDescription]
    case "look":
      return look(find(m))
    case "wait":
      let element = find(m)
      let end = Date(timeIntervalSinceNow: number(m, "seconds", 5))
      while !element.exists && Date() < end { usleep(100_000) }
      return look(element)
    case "touch":
      let element = find(m)
      if !element.exists { return ["exists": false] }
      element.tap()
      return ["exists": true]
    case "swipe":
      return swipe(m)
    case "wheel":
      app(m).pickerWheels.element(boundBy: Int(number(m, "index"))).adjust(
        toPickerWheelValue: m["to"] as? String ?? "")
    default:
      return ["error": "unknown command \(command)"]
    }
    return [:]
  }

  /// The app that `bundle` names; `rig.mjs` always names one.
  private func app(_ m: Message) -> XCUIApplication {
    let bundle = m["bundle"] as? String ?? ""
    if let known = apps[bundle] { return known }
    let app = XCUIApplication(bundleIdentifier: bundle)
    apps[bundle] = app
    return app
  }

  /// A point in pt from the top left of the app's window, or of the screen with `in: board`.
  private func point(_ m: Message, _ x: String, _ y: String) -> XCUICoordinate {
    let root = m["in"] as? String == "board" ? board : app(m)
    return root.coordinate(withNormalizedOffset: CGVector(dx: 0, dy: 0))
      .withOffset(CGVector(dx: number(m, x), dy: number(m, y)))
  }

  private func velocity(_ m: Message) -> XCUIGestureVelocity {
    switch m["velocity"] as? String ?? "" {
    case "slow": return .slow
    case "fast": return .fast
    case "default": return .default
    default: return XCUIGestureVelocity(rawValue: CGFloat(number(m, "speed", 1000)))
    }
  }

  /// The element that `type`, `is` (identifier or label), `has` (a part of either) and `index` name.
  private func find(_ m: Message) -> XCUIElement {
    let root: XCUIElement = m["in"] as? String == "board" ? board : app(m)
    var query = root.descendants(matching: kind(m["type"] as? String ?? "any"))
    if let text = m["is"] as? String {
      query = query.matching(NSPredicate(format: "identifier == %@ OR label == %@", text, text))
    }
    if let text = m["has"] as? String {
      query = query.matching(
        NSPredicate(format: "identifier CONTAINS[c] %@ OR label CONTAINS[c] %@", text, text))
    }
    return query.element(boundBy: Int(number(m, "index")))
  }

  private func kind(_ name: String) -> XCUIElement.ElementType {
    switch name {
    case "button": return .button
    case "cell": return .cell
    case "icon": return .icon
    case "alert": return .alert
    case "switch": return .switch
    case "wheel": return .pickerWheel
    case "keyboard": return .keyboard
    default: return .any
    }
  }

  private func typeName(_ type: XCUIElement.ElementType) -> String {
    switch type {
    case .button: return "button"
    case .staticText: return "text"
    case .switch: return "switch"
    case .image: return "image"
    case .map: return "map"
    default: return "\(type.rawValue)"
    }
  }

  private func look(_ element: XCUIElement) -> Message {
    if !element.exists { return ["exists": false] }
    return [
      "exists": true, "hittable": element.isHittable, "label": element.label,
      "identifier": element.identifier, "value": element.value.map { "\($0)" } ?? "",
      "frame": numbers(element.frame),
    ]
  }

  private func swipe(_ m: Message) -> Message {
    let element: XCUIElement = m["is"] == nil && m["has"] == nil ? board : find(m)
    if !element.exists { return ["exists": false] }
    switch m["to"] as? String ?? "" {
    case "left": element.swipeLeft(velocity: velocity(m))
    case "right": element.swipeRight(velocity: velocity(m))
    case "up": element.swipeUp(velocity: velocity(m))
    default: element.swipeDown(velocity: velocity(m))
    }
    return ["exists": true]
  }

  private func key(_ m: Message) -> Message {
    let name = m["key"] as? String ?? ""
    let modifiers: XCUIElement.KeyModifierFlags = m["shift"] as? Bool == true ? [.shift] : []
    let named: [String: XCUIKeyboardKey] = [
      "Tab": .tab, "Enter": .return, "Space": .space, "Escape": .escape, "Backspace": .delete,
      "ArrowLeft": .leftArrow, "ArrowRight": .rightArrow, "ArrowUp": .upArrow,
      "ArrowDown": .downArrow,
    ]
    if let special = named[name] {
      app(m).typeKey(special, modifierFlags: modifiers)
    } else {
      app(m).typeKey(name, modifierFlags: modifiers)
    }
    return [:]
  }

  /// Every element of the app, flat, as the accessibility tree has it.
  private func snapshot(_ m: Message) -> Message {
    let root = m["in"] as? String == "board" ? board : app(m)
    guard let top = try? root.snapshot() else { return ["error": "no snapshot"] }
    var elements: [Message] = []
    var open: [any XCUIElementSnapshot] = [top]
    while let element = open.popLast() {
      elements.append([
        "type": typeName(element.elementType), "identifier": element.identifier, "label": element.label,
        "value": element.value.map { "\($0)" } ?? "",
        "frame": numbers(element.frame), "enabled": element.isEnabled,
        "selected": element.isSelected, "focus": element.hasFocus,
      ])
      open.append(contentsOf: element.children.reversed())
    }
    return ["elements": elements]
  }
}

private func numbers(_ rect: CGRect) -> [Double] {
  [rect.minX, rect.minY, rect.width, rect.height].map { $0.isFinite ? Double($0) : -1 }
}
