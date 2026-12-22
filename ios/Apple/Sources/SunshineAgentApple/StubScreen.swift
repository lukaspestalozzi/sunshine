// The stub of the self-test on the simulator (design D6.7): UIKit views for its elements, each with
// the test id, name, value and role that assistive technology reads, and the scene of stated colours
// behind them. What changed is drawn again, and nothing else: a field keeps its focus and a list its
// place.
//
// The map fills the window, as Sunshine's does, and its middle is free for fingers: the list of the
// other elements ends above it, and the tape stands at the bottom edge. A page without a map gives its
// list the whole window. A dialog is a card over the middle with room around it.
import SunshineAgent
import UIKit

final class StubScreen: UIViewController {
  private let app: StubApp
  private var sheets: [StubSheet] = []
  private var laidOut: CGSize?
  /// The left edge of a page, from which a swipe leads back (step 81).
  private var edge: UIView?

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

  /// Only in a window can something have the focus: this controller for its keys, or the stub's field.
  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    _ = becomeFirstResponder()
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

  func refresh() {
    let roots = app.hostedRoots
    if sheets.count != roots.count || !zip(sheets, roots).allSatisfy({ $0.root === $1 }) {
      for old in sheets where !roots.contains(where: { $0 === old.root }) { old.removeFromSuperview() }
      sheets = roots.enumerated().map { i, root in
        if let old = sheets.first(where: { $0.root === root }) { return old }
        return StubSheet(app: app, root: root, isDialog: i > 0) { [weak self] in self?.act($0) }
      }
      for sheet in sheets {
        sheet.frame = view.bounds
        sheet.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(sheet)
      }
      placeEdge(isOnPage: roots.first?.hostedID != "map-screen")
    }
    for sheet in sheets { sheet.refresh() }
  }

  private func placeEdge(isOnPage: Bool) {
    edge?.removeFromSuperview()
    edge = nil
    guard isOnPage else { return }
    let edge = StubSwipeView { [weak self] in self?.act { self?.app.hostedBack() } }
    edge.frame = CGRect(x: 0, y: 0, width: StubSheet.edge, height: view.bounds.height)
    edge.autoresizingMask = [.flexibleRightMargin, .flexibleHeight]
    view.addSubview(edge)
    self.edge = edge
  }

  private func act(_ f: () -> Void) {
    f()
    refresh()
  }

  // MARK: Keys (step 86)

  private static let keys: [(name: String, input: String, flags: UIKeyModifierFlags)] = [
    ("Enter", "\r", []), ("Escape", UIKeyCommand.inputEscape, []), ("Backspace", UIKeyCommand.inputDelete, []),
    ("Tab", "\t", []), ("Shift+Tab", "\t", .shift), ("Space", " ", []),
    ("ArrowLeft", UIKeyCommand.inputLeftArrow, []), ("ArrowRight", UIKeyCommand.inputRightArrow, []),
    ("ArrowUp", UIKeyCommand.inputUpArrow, []), ("ArrowDown", UIKeyCommand.inputDownArrow, []),
    ("+", "+", []), ("=", "=", []), ("-", "-", []),
  ]

  override var canBecomeFirstResponder: Bool { true }

  /// A field with the focus takes the keys that write into it, before these are asked for.
  override var keyCommands: [UIKeyCommand]? {
    Self.keys.map { key in
      let command = UIKeyCommand(input: key.input, modifierFlags: key.flags, action: #selector(pressed(_:)))
      // Else the system keeps these for moving its own focus.
      command.wantsPriorityOverSystemBehavior = key.name.hasSuffix("Tab") || key.name.hasPrefix("Arrow")
      return command
    }
  }

  @objc private func pressed(_ command: UIKeyCommand) {
    guard let key = Self.keys.first(where: { $0.input == command.input && $0.flags == command.modifierFlags }) else {
      return
    }
    act { _ = app.hostedKey(key.name) }
  }
}

/// A page or a dialog with its list, whose rows are replaced one by one.
private final class StubSheet: UIView {
  /// How far from the left edge of a page nothing stands: the swipe back begins there.
  static let edge = 24.0
  private static let cardWidth = 340.0
  private static let cardHeight = 460.0
  private static let tapeHeight = 60.0
  /// How far above the map's middle the list ends.
  private static let free = 40.0

  let root: any HostedElement
  private let app: StubApp
  private let isDialog: Bool
  /// Performs what a control does, and draws what has changed.
  private let act: (() -> Void) -> Void
  /// What holds the rows: the sheet itself, or a dialog's card.
  private let card: UIView
  private let list = UIStackView()
  private var map: StubTouchView?
  private var tape: StubTouchView?
  /// The view of each element, with everything that it shows as one text.
  private var rows: [ObjectIdentifier: (text: String, view: UIView)] = [:]
  private var placed: [UIView] = []
  private var focusedRow: ObjectIdentifier?

  init(app: StubApp, root: any HostedElement, isDialog: Bool, act: @escaping (() -> Void) -> Void) {
    self.app = app
    self.root = root
    self.isDialog = isDialog
    self.act = act
    card = UIView()
    super.init(frame: .zero)
    let holder: UIView = isDialog ? card : self
    holder.accessibilityIdentifier = root.hostedID
    // Else XCTest leaves out a view that only holds others.
    holder.accessibilityContainerType = .semanticGroup
    holder.backgroundColor = root.hostedID == "map-screen" ? .clear : .white
    if isDialog { addCard() }
    let hasMap = root.hostedChildren.contains { $0.hostedID == "map" }
    if hasMap { addMap() }
    addList(to: holder, endsAboveMiddle: hasMap)
    if hasMap { addTape() }
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  // MARK: The parts

  private func addCard() {
    let outside = StubTapView { [weak self] in
      guard let self else { return }
      act { self.app.hostedTapOutsideDialog() }
    }
    outside.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    addSubview(outside)
    card.translatesAutoresizingMaskIntoConstraints = false
    addSubview(card)
    let height = card.heightAnchor.constraint(equalToConstant: Self.cardHeight)
    height.priority = .defaultHigh
    NSLayoutConstraint.activate([
      card.centerXAnchor.constraint(equalTo: centerXAnchor), card.centerYAnchor.constraint(equalTo: centerYAnchor),
      card.widthAnchor.constraint(equalToConstant: Self.cardWidth), height,
      card.heightAnchor.constraint(lessThanOrEqualTo: heightAnchor, constant: -100),
    ])
  }

  private func addMap() {
    let map = StubTouchView(app: app, id: "map")
    map.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    addSubview(map)
    self.map = map
  }

  /// As wide as the window, so that its middle, where the needle stands, is the window's.
  private func addTape() {
    let tape = StubTouchView(app: app, id: "time-tape")
    tape.backgroundColor = .lightGray
    tape.translatesAutoresizingMaskIntoConstraints = false
    addSubview(tape)
    NSLayoutConstraint.activate([
      tape.leadingAnchor.constraint(equalTo: leadingAnchor), tape.trailingAnchor.constraint(equalTo: trailingAnchor),
      tape.bottomAnchor.constraint(equalTo: safeAreaLayoutGuide.bottomAnchor),
      tape.heightAnchor.constraint(equalToConstant: Self.tapeHeight),
    ])
    self.tape = tape
  }

  private func addList(to holder: UIView, endsAboveMiddle: Bool) {
    let scroller = StubScrollView()
    scroller.translatesAutoresizingMaskIntoConstraints = false
    // Its rows begin under the system's bar, and the bar's height belongs to what it scrolls.
    scroller.contentInsetAdjustmentBehavior = .always
    scroller.scrollsToTop = false
    scroller.delaysContentTouches = false
    holder.addSubview(scroller)
    list.axis = .vertical
    list.alignment = .leading
    list.translatesAutoresizingMaskIntoConstraints = false
    scroller.addSubview(list)
    let bottom =
      endsAboveMiddle
      ? scroller.bottomAnchor.constraint(equalTo: holder.centerYAnchor, constant: -Self.free)
      : scroller.bottomAnchor.constraint(equalTo: holder.bottomAnchor)
    let content = scroller.contentLayoutGuide
    NSLayoutConstraint.activate([
      scroller.topAnchor.constraint(equalTo: holder.topAnchor), bottom,
      scroller.leadingAnchor.constraint(equalTo: holder.leadingAnchor),
      scroller.trailingAnchor.constraint(equalTo: holder.trailingAnchor),
      list.topAnchor.constraint(equalTo: content.topAnchor),
      list.bottomAnchor.constraint(equalTo: content.bottomAnchor),
      list.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: isDialog ? 10 : Self.edge),
      list.trailingAnchor.constraint(equalTo: content.trailingAnchor),
    ])
    if isDialog, !root.hostedText.isEmpty {
      let title = UILabel()
      title.text = root.hostedText
      list.addArrangedSubview(title)
      placed.append(title)
    }
    if let picker = picker() {
      list.addArrangedSubview(picker)
      placed.append(picker)
    }
  }

  // MARK: What changes

  func refresh() {
    let shown = Set(root.hostedChildren.filter(\.hostedIsShown).map(\.hostedID))
    map?.isHidden = !shown.contains("map")
    tape?.isHidden = !shown.contains("time-tape")
    var kept: Set<ObjectIdentifier> = []
    var order = placed
    var fields: [(view: UIView, element: any HostedElement)] = []
    for e in root.hostedChildren where e.hostedIsShown {
      if e.hostedID == "map", let map {
        describe(map, e)
        map.accessibilityTraits = .image
        map.fill(app.fills)
        continue
      }
      let id = ObjectIdentifier(e)
      kept.insert(id)
      if e.hostedID == "time-tape", let tape {
        describe(tape, e)
        tape.accessibilityTraits = .adjustable
        continue
      }
      let text = written(e)
      let view: UIView
      if let old = rows[id], old.text == text {
        view = old.view
      } else {
        rows[id]?.view.removeFromSuperview()
        view = row(e)
        rows[id] = (text, view)
      }
      if let frame = app.hostedFrame(of: e) {
        place(view, at: frame)
      } else if view is StubSwipeView {
        float(view)
      } else {
        order.append(view)
      }
      if e.hostedRole == "field" { fields.append((view, e)) }
    }
    for (id, row) in rows where !kept.contains(id) {
      row.view.removeFromSuperview()
      rows[id] = nil
    }
    // A view that already stands in the list moves without losing the focus.
    for (i, view) in order.enumerated() {
      let there = list.arrangedSubviews
      if i >= there.count || there[i] !== view { list.insertArrangedSubview(view, at: i) }
    }
    for field in fields { focus(field.view, field.element) }
  }

  /// At the bounds that a command of the self-test states, over everything else of the page.
  private func place(_ view: UIView, at frame: ScreenRect) {
    guard view.superview !== self else { return }
    view.translatesAutoresizingMaskIntoConstraints = false
    addSubview(view)
    NSLayoutConstraint.activate([
      view.leadingAnchor.constraint(equalTo: leadingAnchor, constant: frame.x),
      view.topAnchor.constraint(equalTo: topAnchor, constant: frame.y),
      view.widthAnchor.constraint(equalToConstant: frame.width),
      view.heightAnchor.constraint(equalToConstant: frame.height),
    ])
  }

  /// Where a short notice stands without stated bounds: over the tape, as Sunshine's does over its panel.
  private func float(_ view: UIView) {
    guard view.superview !== self else { return }
    view.translatesAutoresizingMaskIntoConstraints = false
    addSubview(view)
    NSLayoutConstraint.activate([
      view.leadingAnchor.constraint(equalTo: leadingAnchor, constant: Self.edge),
      view.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -Self.edge),
      view.bottomAnchor.constraint(equalTo: tape?.topAnchor ?? safeAreaLayoutGuide.bottomAnchor, constant: -12),
    ])
  }

  /// The stub gives its field the focus once, as the search page does: as soon as it is in a window.
  private func focus(_ view: UIView, _ e: any HostedElement) {
    let id = ObjectIdentifier(e)
    if !e.hostedHasFocus {
      if focusedRow == id { focusedRow = nil }
    } else if focusedRow != id {
      if view.isFirstResponder || view.becomeFirstResponder() { focusedRow = id }
    }
  }

  /// Everything that a view shows, as one text: its row is built anew when it differs.
  private func written(_ e: any HostedElement) -> String {
    // A field shows what is typed into it by itself, and would lose the focus with a new view.
    let isField = e.hostedRole == "field"
    let parts: [String] = [
      e.hostedID, e.hostedRole, isField ? "" : e.hostedText, e.hostedName ?? "",
      isField ? "" : e.hostedValue ?? "", "\(e.hostedIsShown)",
      "\(e.hostedIsEnabled)", "\(e.hostedIsSelected ?? false)", "\(e.hostedIsOn ?? false)",
      e.hostedSymbol ?? "", e.hostedActions.joined(separator: ","), e.hostedLinks.joined(separator: ","),
      app.hostedFrame(of: e).map { "\($0)" } ?? "",
    ]
    return parts.joined(separator: "|") + "[" + e.hostedChildren.map { written($0) }.joined(separator: ";") + "]"
  }

  /// The text of an element that shows it in parts, such as an entry with its label and its value.
  private func title(_ e: any HostedElement) -> String {
    let parts = [e.hostedText] + e.hostedChildren.filter(\.hostedIsShown).map { title($0) }
    let text = parts.filter { !$0.isEmpty }.joined(separator: " ")
    return text.isEmpty ? e.hostedSymbol ?? "" : text
  }

  // MARK: The rows

  /// A size that gives way to the bounds that a command states.
  private func prefer(_ constraint: NSLayoutConstraint) {
    constraint.priority = .defaultHigh
    constraint.isActive = true
  }

  private func row(_ e: any HostedElement) -> UIView {
    let view: UIView
    switch e.hostedRole {
    case "button", "option", "link":
      let button = UIButton(type: .system)
      let title = title(e)
      button.setTitle(title.isEmpty ? " " : title, for: .normal)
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
      view = slider(e)
    case "field":
      let field = UITextField()
      field.borderStyle = .roundedRect
      field.placeholder = e.hostedValue == nil ? e.hostedText : nil
      field.text = e.hostedValue
      field.autocorrectionType = .no
      field.autocapitalizationType = .none
      field.addAction(
        UIAction { [weak field] _ in e.hostedChangeText(field?.text ?? "") }, for: .editingChanged)
      field.addAction(UIAction { _ in e.hostedActivate() }, for: .editingDidBegin)
      prefer(field.widthAnchor.constraint(equalToConstant: 180))
      view = field
    case "choiceGroup", "group":
      return group(e)
    default:
      if !e.hostedLinks.isEmpty { return line(e) }
      let label = UILabel()
      label.text = e.hostedText
      if e.hostedRole == "heading" { label.accessibilityTraits = .header }
      view = e.hostedID.hasSuffix("notice") ? notice(label, e) : label
    }
    describe(view, e)
    // A page's rows are as high as the model's; the list over the map has less room.
    prefer(view.heightAnchor.constraint(greaterThanOrEqualToConstant: map == nil ? 44 : 30))
    // An element without a text is on the screen all the same, as on the model.
    prefer(view.widthAnchor.constraint(greaterThanOrEqualToConstant: 20))
    return view
  }

  private func slider(_ e: any HostedElement) -> UIView {
    let slider = UISlider()
    let stops = e.hostedStops
    slider.maximumValue = Float(max(1, stops.count - 1))
    slider.value = Float(stops.firstIndex(of: e.hostedValue ?? "") ?? 0)
    slider.isContinuous = false
    slider.addAction(
      UIAction { [weak self, weak slider] _ in
        guard let slider else { return }
        self?.act { e.hostedMoveSlider(to: Int(slider.value.rounded()), letGo: true) }
        // Where the stub has it, also when it did not move.
        slider.value = Float(stops.firstIndex(of: e.hostedValue ?? "") ?? 0)
      }, for: .valueChanged)
    prefer(slider.widthAnchor.constraint(equalToConstant: 180))
    return slider
  }

  /// A short notice, which a swipe takes away (step 83).
  private func notice(_ label: UILabel, _ e: any HostedElement) -> UIView {
    let notice = StubSwipeView { [weak self] in
      guard let self else { return }
      act { self.app.hostedDismiss(e) }
    }
    label.isAccessibilityElement = false
    label.translatesAutoresizingMaskIntoConstraints = false
    notice.addSubview(label)
    let edges = [
      label.leadingAnchor.constraint(equalTo: notice.leadingAnchor),
      label.trailingAnchor.constraint(equalTo: notice.trailingAnchor),
      label.topAnchor.constraint(equalTo: notice.topAnchor),
      label.bottomAnchor.constraint(equalTo: notice.bottomAnchor),
    ]
    NSLayoutConstraint.activate(edges)
    notice.accessibilityTraits = .staticText
    return notice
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
  private func line(_ e: any HostedElement) -> UIView {
    let label = UILabel()
    label.text = e.hostedText
    let stack = UIStackView(arrangedSubviews: [label])
    stack.axis = .horizontal
    stack.spacing = 8
    describe(label, e)
    for link in e.hostedLinks {
      let button = UIButton(type: .system)
      button.setTitle(link, for: .normal)
      button.accessibilityTraits = .link
      button.addAction(UIAction { [weak self] _ in self?.act { e.hostedOpenLink(link) } }, for: .touchUpInside)
      stack.addArrangedSubview(button)
    }
    prefer(stack.heightAnchor.constraint(greaterThanOrEqualToConstant: 30))
    return stack
  }

  /// The system's calendar or its wheels in the 24-hour form, as the app's dialogs have them (92, 93).
  private func picker() -> UIDatePicker? {
    let isDate = root.hostedID == "date-dialog"
    guard isDialog, isDate || root.hostedID == "time-dialog" else { return nil }
    let picker = UIDatePicker()
    picker.datePickerMode = isDate ? .date : .time
    picker.preferredDatePickerStyle = isDate ? .inline : .wheels
    picker.locale = Locale(identifier: "en_GB")
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
    picker.calendar = calendar
    picker.timeZone = calendar.timeZone
    let now = app.wallClock
    let parts = DateComponents(
      year: now.date.year, month: now.date.month, day: now.date.day, hour: now.time.hour, minute: now.time.minute)
    if let date = calendar.date(from: parts) { picker.date = date }
    picker.addAction(
      UIAction { [weak self, weak picker] _ in
        guard let self, let picker else { return }
        let parts = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: picker.date)
        let picked =
          isDate
          ? String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
          : String(format: "%02d:%02d", parts.hour ?? 0, parts.minute ?? 0)
        act { _ = try? self.app.hostedCommand("pick \(picked)") }
      }, for: .valueChanged)
    prefer(picker.widthAnchor.constraint(equalToConstant: Self.cardWidth - 20))
    return picker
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
}

/// Its rows scroll with a finger on a button too, but not with one on a control or a notice that
/// follows the finger itself.
private final class StubScrollView: UIScrollView {
  override func touchesShouldCancel(in view: UIView) -> Bool { !(view is UISlider || view is StubSwipeView) }

  /// A list at its beginning stays there when the system's bar takes its place.
  override func adjustedContentInsetDidChange() {
    super.adjustedContentInsetDidChange()
    if !isTracking, contentOffset.y <= 0 { contentOffset.y = -adjustedContentInset.top }
  }
}

/// Hears of a finger that left at least 50 pt to the right of where it came down.
private final class StubSwipeView: UIView {
  private let swiped: () -> Void
  private var start: CGPoint?

  init(_ swiped: @escaping () -> Void) {
    self.swiped = swiped
    super.init(frame: .zero)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) { start = touches.first?.location(in: nil) }
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { start = nil }
  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
    guard let start, let end = touches.first?.location(in: nil) else { return }
    self.start = nil
    if end.x - start.x > 50, end.x - start.x > abs(end.y - start.y) { swiped() }
  }
}

/// Hears of a tap: what lies around a dialog.
private final class StubTapView: UIView {
  private let tapped: () -> Void

  init(_ tapped: @escaping () -> Void) {
    self.tapped = tapped
    super.init(frame: .zero)
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { tapped() }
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

  private var drawn: [StubApp.Fill] = []

  /// The rectangles of the scene, without the screen's colour management (sRGB).
  func fill(_ fills: [StubApp.Fill]) {
    guard fills != drawn else { return }
    drawn = fills
    for old in layer.sublayers ?? [] { old.removeFromSuperlayer() }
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
