import Foundation
import SunshineAgent

/// The app's elements as snapshots. The bounds are the app's own layout where it computes them
/// (`HostedApp.hostedFrame`); every other element stands in a list: one row of 44 pt per element
/// with something of its own, over the width of what holds it, in reading order. A page whose list
/// is longer than the window scrolls. So a tap reaches the right element, and no bounds of a list
/// mean anything: the steps of 6.11 on them need the simulator.
@MainActor
final class ModelScreen: Screen {
  let process: ModelProcess
  /// How far each page's list is scrolled, by the page's test id.
  private(set) var offsets: [String: Double] = [:]
  static let row = 44.0

  init(process: ModelProcess) { self.process = process }

  func reset() { offsets = [:] }

  func window() async throws -> WindowMetrics { process.agent?.window ?? .standard }

  func screenshot() async throws -> Data { throw ModelDevice.cannot("a screenshot") }

  func snapshot() async throws -> [ElementSnapshot] { try read().map(\.snapshot) }

  /// An element with its snapshot; the window comes first and has no element.
  struct Placed {
    var element: (any HostedElement)?
    var snapshot: ElementSnapshot
  }

  func read() throws -> [Placed] {
    let app = try process.app()
    let window = process.agent?.window ?? .standard
    var root = ElementSnapshot()
    root.role = "window"
    root.frame = ScreenRect(x: 0, y: 0, width: window.width, height: window.height)
    var all = [Placed(element: nil, snapshot: root)]
    var list = List(y: window.top, app: app, window: window)
    // The page, then the dialog over it: its rows follow the page's.
    let roots = app.hostedRoots.map { add($0, to: &all, &list, isShown: true) }
    all[0].snapshot.children = roots
    if let page = roots.first { scroll(page, &all, contentEnd: list.y, window) }
    return all
  }

  private struct List {
    var y: Double
    let app: any HostedApp
    let window: WindowMetrics
  }

  private func add(
    _ e: any HostedElement, to all: inout [Placed], _ list: inout List, isShown: Bool
  ) -> Int {
    let index = all.count
    let isShown = isShown && e.hostedIsShown
    var s = ElementSnapshot()
    s.id = e.hostedID
    s.role = Self.roles[e.hostedRole] ?? e.hostedRole
    s.text = e.hostedText
    s.lines = e.hostedLines
    s.value = e.hostedValue ?? ""
    s.actions = e.hostedActions
    s.isEnabled = e.hostedIsEnabled
    s.isSelected = e.hostedIsSelected ?? false
    s.isOn = e.hostedIsOn
    s.isShown = isShown
    s.hasFocus = e.hostedHasFocus
    s.stops = e.hostedStops
    all.append(Placed(element: e, snapshot: s))

    let given = list.app.hostedFrame(of: e)
    let top = given?.y ?? list.y
    // A row for what the element shows itself, or for an element with nothing inside.
    let children = e.hostedChildren
    if given == nil, isShown, !e.hostedText.isEmpty || children.isEmpty { list.y += Self.row }
    var indices: [Int] = []
    for child in children { indices.append(add(child, to: &all, &list, isShown: isShown)) }
    let frame =
      given ?? ScreenRect(x: 0, y: top, width: list.window.width, height: isShown ? max(list.y - top, 0) : 0)
    all[index].snapshot.children = indices
    all[index].snapshot.frame = frame
    // Assistive technology reads the name, or else the texts inside.
    all[index].snapshot.name =
      e.hostedName
      ?? ([e.hostedText] + indices.map { all[$0].snapshot.name }).filter { !$0.isEmpty }.joined(separator: ", ")
    let links = e.hostedLinks
    all[index].snapshot.links = links.enumerated().map { i, text in
      let width = frame.width / Double(links.count)
      return .init(
        text: text, frame: ScreenRect(x: frame.x + Double(i) * width, y: frame.y, width: width, height: frame.height))
    }
    return index
  }

  /// Makes a page whose list is longer than the window scroll, and moves its rows by its offset.
  private func scroll(_ page: Int, _ all: inout [Placed], contentEnd: Double, _ window: WindowMetrics) {
    guard contentEnd > window.height, let element = all[page].element else { return }
    let hidden = contentEnd - window.height
    let offset = min(max(offsets[element.hostedID] ?? 0, 0), hidden)
    all[page].snapshot.frame = all[0].snapshot.frame
    all[page].snapshot.scroll = .init(offset: offset, contentHeight: contentEnd, visibleHeight: window.height)
    for i in all.indices.dropFirst(page + 1) {
      all[i].snapshot.frame.y -= offset
      for l in all[i].snapshot.links.indices { all[i].snapshot.links[l].frame.y -= offset }
    }
  }

  /// Scrolls the page by so many pt towards its end.
  func scroll(by distance: Double) throws {
    guard let page = try read().first(where: { $0.snapshot.scroll != nil }), let scroll = page.snapshot.scroll else {
      return
    }
    let hidden = scroll.contentHeight - scroll.visibleHeight
    offsets[page.snapshot.id] = min(max(scroll.offset + distance, 0), hidden)
  }

  /// `Element.Role` in the words of STEPS 3.3.
  private static let roles = [
    "toggle": "switch", "adjustable": "adjustable control", "field": "text field",
    "choiceGroup": "group of single choices",
  ]
}
