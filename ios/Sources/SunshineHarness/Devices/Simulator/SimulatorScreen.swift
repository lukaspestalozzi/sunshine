import Foundation
import SunshineAgent

/// What the screen shows, read from outside the app: the accessibility tree by Hands, the window
/// from the agent's scene.
struct SimulatorScreen: Screen {
  let hands: HandsClient
  let side: SimulatorSide
  let simctl: Simctl

  func snapshot() async throws -> [ElementSnapshot] {
    guard let elements = try await hands.send(HandsCommand("snapshot")).elements, !elements.isEmpty else {
      throw SideError(.broken, "Hands gave no elements")
    }
    return Self.snapshots(elements)
  }

  func window() async throws -> WindowMetrics {
    guard case .texts(let texts) = try await side.harness("harness-window"), texts.count == 7 else {
      throw SideError(.broken, "the harness app gave no window")
    }
    let n = texts.compactMap(Double.init)
    guard n.count == 7 else { throw SideError(.broken, "the harness app's window: \(texts)") }
    return WindowMetrics(width: n[0], height: n[1], top: n[2], bottom: n[3], left: n[4], right: n[5], scale: n[6])
  }

  func screenshot() async throws -> Data {
    let file = FileManager.default.temporaryDirectory.appending(path: "sunshine-\(UUID().uuidString).png")
    defer { try? FileManager.default.removeItem(at: file) }
    try await simctl.run("io", ["screenshot", "--type=png", file.path])
    return try Data(contentsOf: file)
  }

  /// The element types of Hands in the words of STEPS 3.3; the others are groups.
  private static let roles = [
    "application": "window", "button": "button", "switch": "switch", "slider": "slider", "link": "link",
    "text": "text", "image": "image", "field": "text field", "keyboard": "keyboard", "alert": "alert",
    "dialog": "dialog", "wheel": "adjustable control",
  ]

  /// The tree with the app's own element, the window, first. An element of size 0 is not shown.
  static func snapshots(_ elements: [HandsElement]) -> [ElementSnapshot] {
    var all = elements.map { e in
      var s = ElementSnapshot()
      s.id = e.type == "application" ? "" : e.identifier
      s.role = roles[e.type] ?? "group"
      if e.frame.count == 4 {
        s.frame = ScreenRect(x: e.frame[0], y: e.frame[1], width: e.frame[2], height: e.frame[3])
      }
      s.name = e.label
      s.value = e.value
      s.isEnabled = e.enabled
      s.isSelected = e.selected
      s.hasFocus = e.focus
      s.isShown = s.frame.width > 0 && s.frame.height > 0
      switch e.type {
      case "text", "link", "button": s.text = e.label
      case "switch":
        s.text = e.label
        s.isOn = e.value == "1"
      case "field":
        // XCTest gives an empty field its placeholder as the value.
        s.text = e.value.isEmpty ? e.placeholder : e.value
        if e.value == e.placeholder { s.value = "" }
      default: break
      }
      return s
    }
    for (i, e) in elements.enumerated() where elements.indices.contains(e.parent) {
      all[e.parent].children.append(i)
      if !all[e.parent].isShown, e.parent == 0 { all[0].isShown = true }
    }
    return all
  }
}
