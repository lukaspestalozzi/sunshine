// The stub of the self-test on the simulator (design D6.7): UIKit views for its elements, each with
// the test id, name, value and role that assistive technology reads, and the scene of stated colours
// behind them. It is drawn again when an element has changed.
import SunshineAgent
import UIKit

final class StubScreen: UIViewController {
  private let app: StubApp
  private var shown = ""
  private var laidOut: CGSize?

  init(app: StubApp) {
    self.app = app
    super.init(nibName: nil, bundle: nil)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .white
    refresh()
  }

  /// The stub hears of a window that changes, as Sunshine does from its own views.
  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    let before = laidOut
    laidOut = view.bounds.size
    guard let before, before != view.bounds.size, let window = view.window else { return }
    let insets = window.safeAreaInsets
    app.hostedResize(
      WindowMetrics(
        width: Double(window.bounds.width), height: Double(window.bounds.height), top: Double(insets.top),
        bottom: Double(insets.bottom), left: Double(insets.left), right: Double(insets.right),
        scale: Double(window.traitCollection.displayScale)))
  }

  /// Everything that a view shows, as one text: the screen is built anew when it differs.
  private func describe(_ e: any HostedElement) -> String {
    // A field shows what is typed into it by itself, and would lose the focus with a new view.
    let isField = e.hostedRole == "field"
    let parts: [String] = [
      e.hostedID, e.hostedRole, isField ? "" : e.hostedText, e.hostedName ?? "",
      isField ? "" : e.hostedValue ?? "", "\(e.hostedIsShown)",
      "\(e.hostedIsEnabled)", "\(e.hostedIsSelected ?? false)", "\(e.hostedIsOn ?? false)",
      e.hostedSymbol ?? "", e.hostedActions.joined(separator: ","), e.hostedLinks.joined(separator: ","),
    ]
    return parts.joined(separator: "|") + "[" + e.hostedChildren.map { describe($0) }.joined(separator: ";") + "]"
  }

  func refresh() {
    let now = app.hostedRoots.map { describe($0) }.joined(separator: "\n") + "\(app.fills)"
    guard now != shown else { return }
    shown = now
    for old in view.subviews { old.removeFromSuperview() }
    for (i, root) in app.hostedRoots.enumerated() { add(root, isDialog: i > 0) }
  }

  private func add(_ root: any HostedElement, isDialog: Bool) {
    let sheet = UIView(frame: view.bounds)
    sheet.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    sheet.accessibilityIdentifier = root.hostedID
    sheet.accessibilityViewIsModal = isDialog
    view.addSubview(sheet)
    let elements = root.hostedChildren.filter(\.hostedIsShown)
    if let map = elements.first(where: { $0.hostedID == "map" }) {
      let view = StubTouchView(app: app, id: "map")
      view.frame = sheet.bounds
      view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
      describe(view, map)
      view.accessibilityTraits = .image
      view.fill(app.fills)
      sheet.addSubview(view)
    }
    let scroller = UIScrollView()
    scroller.translatesAutoresizingMaskIntoConstraints = false
    if isDialog { sheet.backgroundColor = .white }
    sheet.addSubview(scroller)
    let list = UIStackView()
    list.axis = .vertical
    list.alignment = .leading
    list.translatesAutoresizingMaskIntoConstraints = false
    scroller.addSubview(list)
    let safe = sheet.safeAreaLayoutGuide
    NSLayoutConstraint.activate([
      scroller.topAnchor.constraint(equalTo: safe.topAnchor),
      scroller.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
      scroller.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
      // The map's right half stays free for touches.
      scroller.widthAnchor.constraint(equalTo: safe.widthAnchor, multiplier: 0.6),
      list.topAnchor.constraint(equalTo: scroller.contentLayoutGuide.topAnchor),
      list.bottomAnchor.constraint(equalTo: scroller.contentLayoutGuide.bottomAnchor),
      list.leadingAnchor.constraint(equalTo: scroller.contentLayoutGuide.leadingAnchor),
      list.trailingAnchor.constraint(equalTo: scroller.contentLayoutGuide.trailingAnchor),
    ])
    if isDialog, !root.hostedText.isEmpty {
      let title = UILabel()
      title.text = root.hostedText
      list.addArrangedSubview(title)
    }
    for element in elements where element.hostedID != "map" { list.addArrangedSubview(row(element)) }
  }

  private func row(_ e: any HostedElement) -> UIView {
    let view: UIView
    switch e.hostedRole {
    case "button", "option", "link":
      let button = UIButton(type: .system)
      button.setTitle(e.hostedText.isEmpty ? (e.hostedSymbol ?? " ") : e.hostedText, for: .normal)
      button.isEnabled = e.hostedIsEnabled
      button.isSelected = e.hostedIsSelected ?? false
      button.addAction(UIAction { [weak self] _ in self?.act { e.hostedActivate() } }, for: .touchUpInside)
      view = button
    case "toggle":
      let toggle = UISwitch()
      toggle.isOn = e.hostedIsOn ?? false
      toggle.isEnabled = e.hostedIsEnabled
      toggle.addAction(UIAction { [weak self] _ in self?.act { e.hostedActivate() } }, for: .valueChanged)
      view = toggle
    case "slider":
      let slider = UISlider()
      let stops = e.hostedStops
      slider.maximumValue = Float(max(1, stops.count - 1))
      slider.value = Float(stops.firstIndex(of: e.hostedValue ?? "") ?? 0)
      slider.isContinuous = false
      slider.addAction(
        UIAction { [weak self, weak slider] _ in
          guard let slider else { return }
          self?.act { e.hostedMoveSlider(to: Int(slider.value.rounded()), letGo: true) }
        }, for: .valueChanged)
      slider.widthAnchor.constraint(equalToConstant: 180).isActive = true
      view = slider
    case "field":
      let field = UITextField()
      field.borderStyle = .roundedRect
      field.placeholder = e.hostedValue == nil ? e.hostedText : nil
      field.text = e.hostedValue
      field.autocorrectionType = .no
      field.addAction(
        UIAction { [weak field] _ in e.hostedChangeText(field?.text ?? "") }, for: .editingChanged)
      field.addAction(UIAction { _ in e.hostedActivate() }, for: .editingDidBegin)
      field.widthAnchor.constraint(equalToConstant: 180).isActive = true
      view = field
    case "adjustable":
      let tape = StubTouchView(app: app, id: e.hostedID)
      tape.backgroundColor = .lightGray
      tape.widthAnchor.constraint(equalToConstant: 180).isActive = true
      view = tape
    case "choiceGroup", "group":
      return group(e)
    default:
      let label = UILabel()
      label.text = e.hostedText
      label.isAccessibilityElement = true
      if e.hostedRole == "heading" { label.accessibilityTraits = .header }
      if !e.hostedLinks.isEmpty { return line(label, e) }
      view = label
    }
    describe(view, e)
    view.heightAnchor.constraint(greaterThanOrEqualToConstant: 30).isActive = true
    return view
  }

  private func group(_ e: any HostedElement) -> UIView {
    let stack = UIStackView()
    stack.axis = .vertical
    stack.alignment = .leading
    stack.accessibilityIdentifier = e.hostedID
    for child in e.hostedChildren where child.hostedIsShown { stack.addArrangedSubview(row(child)) }
    return stack
  }

  /// A line of text and its links as buttons after it.
  private func line(_ label: UILabel, _ e: any HostedElement) -> UIView {
    let stack = UIStackView(arrangedSubviews: [label])
    stack.axis = .vertical
    stack.alignment = .leading
    describe(label, e)
    for link in e.hostedLinks {
      let button = UIButton(type: .system)
      button.setTitle(link, for: .normal)
      button.accessibilityTraits = .link
      button.addAction(UIAction { [weak self] _ in self?.act { e.hostedOpenLink(link) } }, for: .touchUpInside)
      stack.addArrangedSubview(button)
    }
    return stack
  }

  /// What assistive technology reads of an element.
  private func describe(_ view: UIView, _ e: any HostedElement) {
    view.isAccessibilityElement = true
    view.accessibilityIdentifier = e.hostedID
    if e.hostedRole != "field" { view.accessibilityLabel = e.hostedName ?? e.hostedText }
    if e.hostedRole != "field", e.hostedRole != "toggle", let value = e.hostedValue { view.accessibilityValue = value }
    if e.hostedIsSelected == true { view.accessibilityTraits.insert(.selected) }
    view.accessibilityCustomActions = e.hostedActions.map { name in
      UIAccessibilityCustomAction(name: name) { _ in
        e.hostedPerform(name)
        return true
      }
    }
  }

  private func act(_ f: () -> Void) {
    f()
    refresh()
  }
}

/// The map and the tape: a gesture, from its first finger to its last, goes to the stub as samples.
private final class StubTouchView: UIView {
  private weak var app: StubApp?
  private let id: String
  private var order: [UITouch] = []
  private var paths: [[TimedPoint]] = []
  private var began = 0.0

  init(app: StubApp, id: String) {
    self.app = app
    self.id = id
    super.init(frame: .zero)
    isMultipleTouchEnabled = true
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  /// The rectangles of the scene, without the screen's colour management (sRGB).
  func fill(_ fills: [StubApp.Fill]) {
    for fill in fills {
      guard let hex = Int(fill.colour.dropFirst(), radix: 16), let space = CGColorSpace(name: CGColorSpace.sRGB) else {
        continue
      }
      let parts = [16, 8, 0].map { CGFloat((hex >> $0) & 255) / 255 }
      let layer = CALayer()
      layer.frame = CGRect(x: fill.frame.x, y: fill.frame.y, width: fill.frame.width, height: fill.frame.height)
      layer.backgroundColor = CGColor(colorSpace: space, components: parts + [1])
      self.layer.addSublayer(layer)
    }
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
    if order.isEmpty { began = touches.first?.timestamp ?? 0 }
    for touch in touches {
      order.append(touch)
      paths.append([sample(touch)])
    }
  }
  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) { add(touches) }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { end(touches, event) }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { end(touches, event) }

  private func sample(_ touch: UITouch) -> TimedPoint {
    let p = touch.location(in: nil)
    return TimedPoint(x: Double(p.x), y: Double(p.y), ms: (touch.timestamp - began) * 1000)
  }

  private func add(_ touches: Set<UITouch>) {
    for touch in touches {
      if let i = order.firstIndex(of: touch) { paths[i].append(sample(touch)) }
    }
  }

  private func end(_ touches: Set<UITouch>, _ event: UIEvent?) {
    add(touches)
    let isOver = (event?.touches(for: self) ?? touches).allSatisfy { $0.phase == .ended || $0.phase == .cancelled }
    guard isOver else { return }
    let paths = paths
    self.paths = []
    order = []
    app?.hostedTouch(id, paths, in: ScreenRect(convert(bounds, to: nil)))
  }
}
