// What the agent reads of the device and of UIKit's accessibility (`Side/HarnessReading.swift`):
// the settings as the app has them, and what XCTest does not give of an element. Trust-critical
// (QA-8).
import Foundation
import SunshineAgent
import UIKit

extension ScreenRect {
  init(_ rect: CGRect) {
    self.init(x: Double(rect.minX), y: Double(rect.minY), width: Double(rect.width), height: Double(rect.height))
  }
}

extension ScreenAgent {
  /// The window on the screen: beside its corner only in a window of the iPad.
  private var place: CGRect {
    guard let screen = window.windowScene?.screen else { return window.frame }
    return window.convert(window.bounds, to: screen.coordinateSpace)
  }

  func device() -> DeviceReading {
    var reading = DeviceReading()
    guard let scene = window.windowScene else { return reading }
    // The scene's, not the window's: the app may state its own for its window.
    let traits = scene.traitCollection
    reading.textSize = traits.preferredContentSizeCategory.rawValue
      .replacingOccurrences(of: "UICTContentSizeCategory", with: "")
    // The app declares the light appearance alone, which its scene then keeps; the screen has the device's.
    reading.isDark =
      traits.userInterfaceStyle == .dark || scene.screen.traitCollection.userInterfaceStyle == .dark
    reading.reduceMotion = UIAccessibility.isReduceMotionEnabled
    reading.window = ScreenRect(place)
    reading.screen = ScreenRect(scene.screen.bounds)
    return reading
  }

  // MARK: The accessibility tree

  /// Every node of the window's tree, a parent before its children: views, and what a view answers for
  /// in place of its subviews, such as the elements of SwiftUI.
  private func nodes() -> [NSObject] {
    var found: [NSObject] = []
    var seen: Set<ObjectIdentifier> = []
    var waiting: [NSObject] = [window]
    while let node = waiting.popLast() {
      guard seen.insert(ObjectIdentifier(node)).inserted else { continue }
      let view = node as? UIView
      if let view, view.isHidden || view.alpha < 0.01 { continue }
      found.append(node)
      // A picker is one control: its wheels scroll, and none of them is a list of the app.
      if node is UIDatePicker || node is UIPickerView { continue }
      var children: [NSObject] = []
      if let own = node.accessibilityElements {
        children = own.compactMap { $0 as? NSObject }
      } else {
        let count = node.accessibilityElementCount()
        if count != NSNotFound, count > 0 {
          children = (0..<count).compactMap { node.accessibilityElement(at: $0) as? NSObject }
        }
      }
      if let view { children += view.subviews }
      waiting.append(contentsOf: children.reversed())
    }
    return found
  }

  private func identifier(of node: NSObject) -> String {
    if let node = node as? any UIAccessibilityIdentification { return node.accessibilityIdentifier ?? "" }
    let name = "accessibilityIdentifier"
    guard node.responds(to: NSSelectorFromString(name)) else { return "" }
    return node.value(forKey: name) as? String ?? ""
  }

  /// Where the element with a test id stands in the window; nil: it is not on the screen.
  func frame(of id: String) -> ScreenRect? {
    let origin = place.origin
    return nodes().first { identifier(of: $0) == id }
      .map { ScreenRect($0.accessibilityFrame.offsetBy(dx: -origin.x, dy: -origin.y)) }
  }

  /// `app`: whose elements say what they are declared as.
  func reading(of app: (any HostedApp)?) -> ScreenReading {
    var reading = ScreenReading()
    var declared: [String: any HostedElement] = [:]
    for element in app?.hostedElements ?? [] where element.hostedIsShown && declared[element.hostedID] == nil {
      declared[element.hostedID] = element
    }
    let origin = place.origin
    let nodes = nodes()
    let links = nodes.compactMap { node -> ScreenReading.Link? in
      guard node.accessibilityTraits.contains(.link), let text = node.accessibilityLabel, !text.isEmpty else {
        return nil
      }
      return .init(text: text, frame: ScreenRect(node.accessibilityFrame.offsetBy(dx: -origin.x, dy: -origin.y)))
    }
    for node in nodes {
      let (label, value) = (node.accessibilityLabel ?? "", node.accessibilityValue ?? "")
      if !label.isEmpty || !value.isEmpty {
        reading.words.append("\(label)|\(value)|\(node.accessibilityTraits.rawValue)")
      }
      if let view = node as? UIScrollView, !(view is UITextView) { add(view, to: &reading) }
      if let view = node as? UIView, view is any UITextInput, view.isFirstResponder {
        reading.focus = ScreenRect(view.convert(view.bounds, to: window))
      }
      let id = identifier(of: node)
      if id.isEmpty { continue }
      var item = ScreenReading.Item(
        id: id, frame: ScreenRect(node.accessibilityFrame.offsetBy(dx: -origin.x, dy: -origin.y)))
      item.isHeading = node.accessibilityTraits.contains(.header)
      item.isAdjustable = node.accessibilityTraits.contains(.adjustable)
      item.actions = (node.accessibilityCustomActions ?? []).map { $0.name }
      if let element = declared[id] {
        item.declaredRole = element.hostedRole
        item.lines = element.hostedLines
        item.stops = element.hostedStops
        for text in element.hostedLinks {
          // The same link can stand in several lines: the one next to this element is its own.
          func distance(_ l: ScreenReading.Link) -> Double {
            abs(l.frame.y + l.frame.height / 2 - item.frame.y - item.frame.height / 2) + abs(l.frame.x - item.frame.x)
          }
          let same = links.filter { $0.text == text }
          if let own = same.min(by: { distance($0) < distance($1) }) { item.links.append(own) }
        }
      }
      reading.items.append(item)
    }
    if let box = declared["debug-box"] {
      let drawn = Set(nodes.compactMap { $0.accessibilityLabel })
      reading.givenWay = box.hostedChildren.filter { $0.hostedIsShown && !drawn.contains($0.hostedText) }
        .map { $0.hostedText }
    }
    return reading
  }

  private func add(_ view: UIScrollView, to reading: inout ScreenReading) {
    let insets = view.adjustedContentInset
    let height = view.contentSize.height + insets.top + insets.bottom
    guard height > view.bounds.height + 0.5, view.bounds.height > 0 else { return }
    var scroller = ScreenReading.Scroller(
      frame: ScreenRect(view.convert(view.bounds, to: window)),
      offset: Double(view.contentOffset.y + insets.top), contentHeight: Double(height),
      visibleHeight: Double(view.bounds.height))
    scroller.visible = ScreenRect(view.convert(view.bounds.inset(by: insets), to: window))
    reading.scrollers.append(scroller)
  }

  /// Steps 87 and 188's action, called on the element that VoiceOver would call it on.
  func perform(_ name: String, on id: String) throws {
    let actions = nodes().filter { identifier(of: $0) == id }.flatMap { $0.accessibilityCustomActions ?? [] }
    guard let action = actions.first(where: { $0.name == name }) else {
      throw SideError(.refused, "#\(id) offers no action \(name), only \(actions.map { $0.name })")
    }
    if let handler = action.actionHandler {
      guard handler(action) else { throw SideError(.refused, "#\(id) did not perform \(name)") }
    } else if let target = action.target as? NSObject {
      _ = target.perform(action.selector, with: action)
    } else {
      throw SideError(.broken, "the action \(name) of #\(id) has neither a handler nor a target")
    }
  }

  // MARK: The files (259)

  /// The files of the app's container, and which of them a backup of the device takes. The system
  /// leaves out the caches and the temporary files, and what is marked as excluded.
  func files() -> [FileReading] {
    UserDefaults.standard.synchronize()
    let home = URL(fileURLWithPath: NSHomeDirectory())
    var excluded: [String: Bool] = ["": false, "tmp": true, "Library/Caches": true]
    func isExcluded(_ path: String) -> Bool {
      if let known = excluded[path] { return known }
      let around = path.split(separator: "/").dropLast().joined(separator: "/")
      let values = try? home.appending(path: path).resourceValues(forKeys: [.isExcludedFromBackupKey])
      let result = isExcluded(around) || values?.isExcludedFromBackup == true
      excluded[path] = result
      return result
    }
    let all = FileManager.default.enumerator(atPath: home.path)?.allObjects as? [String] ?? []
    return all.compactMap { path in
      var isFolder: ObjCBool = false
      guard FileManager.default.fileExists(atPath: home.appending(path: path).path, isDirectory: &isFolder),
        !isFolder.boolValue
      else { return nil }
      return FileReading(path: path, isBackedUp: !isExcluded(path))
    }
  }
}
