import UIKit

/// S1's screen on an iPhone 17 (402 x 874 pt): a text field, a view that takes raw touches as the
/// app's map will, and 120 labels.
@MainActor func makeRoot() -> UIViewController {
  let screen = ScreenController()
  AppLink.shared.start { command, message, reply in answer(command, message, reply) }
  return screen
}

/// The screen that is shown now; a fresh window replaces it.
@MainActor private var current: ScreenController?

@MainActor private func answer(_ command: String, _ message: Message, _ reply: @escaping AppLink.Reply) {
  guard let screen = current else { return reply(["error": "no screen"]) }
  switch command {
  case "ping":
    reply([:])
  case "gestures":
    // What the touches did since the last question.
    let gestures = screen.map.gestures
    screen.map.gestures = []
    reply(["gestures": gestures])
  case "field":
    reply(["text": screen.field.text ?? "", "focused": screen.field.isFirstResponder])
  case "clear":
    screen.field.text = ""
    if message["blur"] as? Bool == true { screen.field.resignFirstResponder() }
    reply([:])
  case "anchor":
    screen.placeAnchor(
      kind: message["kind"] as? String ?? "view",
      frame: CGRect(
        x: number(message, "x") - number(message, "size") / 2,
        y: number(message, "y") - number(message, "size") / 2,
        width: number(message, "size"), height: number(message, "size")))
    reply([:])
  case "fresh":
    freshWindow(reply)
  default:
    reply(["error": "unknown command \(command)"])
  }
}

/// A new window with a new screen in place of the old one, as every scenario will get one.
@MainActor private func freshWindow(_ reply: @escaping AppLink.Reply) {
  guard let old = current?.view.window, let scene = old.windowScene else {
    return reply(["error": "no window"])
  }
  let start = Date()
  let window = UIWindow(windowScene: scene)
  window.backgroundColor = .white
  window.rootViewController = ScreenController()
  window.makeKeyAndVisible()
  window.layoutIfNeeded()
  (scene.delegate as? SceneDelegate)?.window = window
  old.isHidden = true
  old.rootViewController = nil
  CATransaction.flush()
  DispatchQueue.main.async { reply(["window_ms": Date().timeIntervalSince(start) * 1000]) }
}

final class ScreenController: UIViewController {
  let field = UITextField()
  let map = TouchView()
  private var anchorView: UIView?

  override func viewDidLoad() {
    super.viewDidLoad()
    current = self
    view.backgroundColor = .white
    field.frame = CGRect(x: 20, y: 70, width: 360, height: 40)
    field.borderStyle = .roundedRect
    field.autocorrectionType = .no
    field.autocapitalizationType = .none
    field.spellCheckingType = .no
    field.accessibilityIdentifier = "field"
    view.addSubview(field)
    map.frame = CGRect(x: 0, y: 120, width: 402, height: 440)
    map.backgroundColor = .lightGray
    map.isMultipleTouchEnabled = true
    view.addSubview(map)
    for index in 0..<120 {
      let label = UILabel()
      label.text = "\(index)"
      label.font = .systemFont(ofSize: 9)
      label.accessibilityIdentifier = "label-\(index)"
      label.frame = CGRect(x: 10 + (index % 12) * 32, y: 570 + (index / 12) * 24, width: 30, height: 20)
      view.addSubview(label)
    }
  }

  /// The element for a pinch about a point: a view that lets every touch through, or an
  /// accessibility element without any view.
  func placeAnchor(kind: String, frame: CGRect) {
    anchorView?.removeFromSuperview()
    anchorView = nil
    map.accessibilityElements = nil
    if kind == "view" {
      let anchor = UIView(frame: frame)
      anchor.isUserInteractionEnabled = false
      anchor.isAccessibilityElement = true
      anchor.accessibilityIdentifier = "anchor"
      anchor.accessibilityLabel = "anchor"
      view.addSubview(anchor)
      anchorView = anchor
    } else {
      let anchor = UIAccessibilityElement(accessibilityContainer: map)
      anchor.accessibilityIdentifier = "anchor"
      anchor.accessibilityLabel = "anchor"
      anchor.accessibilityFrameInContainerSpace = view.convert(frame, to: map)
      map.accessibilityElements = [anchor]
    }
  }
}

/// Records every gesture from the first finger down to the last finger up, in the window's points.
final class TouchView: UIView {
  var gestures: [Message] = []
  private var down: [UITouch] = []
  private var first: CGPoint = .zero
  private var last: CGPoint = .zero
  private var began: TimeInterval = 0
  private var fingers = 0
  private var samples = 0
  /// The points halfway between two fingers, one per event.
  private var centres: [[Double]] = []

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
    if down.isEmpty, let touch = touches.first {
      first = touch.location(in: nil)
      began = touch.timestamp
      fingers = 0
      samples = 0
      centres = []
    }
    down.append(contentsOf: touches)
    fingers = max(fingers, down.count)
    take()
  }

  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) { take() }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { lift(touches, "up") }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) {
    lift(touches, "cancelled")
  }

  private func take() {
    samples += 1
    if let touch = down.first { last = touch.location(in: nil) }
    if down.count == 2 {
      let a = down[0].location(in: nil)
      let b = down[1].location(in: nil)
      centres.append([(a.x + b.x) / 2, (a.y + b.y) / 2])
    }
  }

  private func lift(_ touches: Set<UITouch>, _ how: String) {
    if let touch = touches.first(where: { $0 === down.first }) { last = touch.location(in: nil) }
    let end = touches.first?.timestamp ?? began
    down.removeAll { touches.contains($0) }
    if !down.isEmpty { return }
    gestures.append([
      "fingers": fingers, "start": [Double(first.x), Double(first.y)],
      "end": [Double(last.x), Double(last.y)],
      "ms": (end - began) * 1000, "samples": samples, "how": how, "centres": centres,
    ])
  }
}
