import Foundation
import SunshineApp
import SunshineCore
import SunshineData
import SunshinePlatform
import SunshinePresentation
import SunshineState

extension AppFactory {
  /// Sunshine itself, over the app's own graph and elements. Step 52's last view is written here; the
  /// handlers of the storage steps write the rest.
  public static var sunshine: AppFactory { sunshine(licences: Data()) }

  /// `licences`: the content of the app's `licences.json` (CFG-3).
  public static func sunshine(licences: Data) -> AppFactory {
    AppFactory(
      name: "Sunshine", make: { GraphApp(platform: $0, window: $1, licences: licences) },
      seed: { platform, seed in
        guard case .lastView(let centre, let zoom) = seed else { return false }
        let settings = Settings(platform: platform)
        settings.set(.lastView, StoredView(centre: centre, zoom: zoom))
        settings.shutDown()
        return true
      })
  }
}

/// Sunshine behind the agent's protocol: an `AppGraph`, whose elements the device reads and operates.
@MainActor
public final class GraphApp: HostedApp {
  /// For the handlers of the areas, which read and operate what `HostedApp` does not name.
  public let graph: AppGraph

  init(platform: Platform, window: WindowMetrics, licences: Data) {
    graph = AppGraph(platform: platform, licences: licences)
    hostedResize(window)
  }

  public var hostedRoots: [any HostedElement] { graph.screen.roots }

  public func hostedStart(restoring saved: Data?) throws {
    guard let saved else { return graph.start(.launch) }
    let state: SavedState
    do {
      state = try JSONDecoder().decode(SavedState.self, from: saved)
    } catch {
      throw SideError(.broken, "the app cannot read its saved state of \(saved.count) bytes: \(error)")
    }
    graph.start(.return(state))
  }
  public func hostedEnteredBackground() -> Data {
    (try? JSONEncoder().encode(graph.enteredBackground())) ?? Data()
  }
  public func hostedSavedState() -> Data { (try? JSONEncoder().encode(graph.savedState())) ?? Data() }
  public func hostedEnteredForeground() { graph.enteredForeground() }
  public func hostedShutDown(_ done: @escaping @MainActor () -> Void) { graph.shutDown(done) }

  public func hostedResize(_ window: WindowMetrics) {
    graph.screen.windowChanged(
      LayoutSize(width: window.width, height: window.height),
      insets: LayoutInsets(top: window.top, left: window.left, bottom: window.bottom, right: window.right))
  }

  /// The map fills the window, the crosshair marks its centre, and the floating elements stand where the app's own layout puts them,
  /// once their views have been measured. Everything else only the screen knows (D6.4).
  public func hostedFrame(of element: any HostedElement) -> ScreenRect? {
    let chrome = graph.screen.map.chrome
    if element.hostedID == TestID.map.raw {
      return ScreenRect(x: 0, y: 0, width: chrome.window.width, height: chrome.window.height)
    }
    if element.hostedID == TestID.crosshair.raw {
      // As the map view marks it (`MapView.swift`).
      let (crosshair, size) = (graph.screen.map.scene.crosshair, CrosshairModel.size)
      return ScreenRect(x: crosshair.x - size / 2, y: crosshair.y - size / 2, width: size, height: size)
    }
    let floating: [(Element, FloatingElement)] = [
      (chrome.buttons.pill, .searchPill), (chrome.buttons.settings, .settingsButton),
      (chrome.toggle.group, .overlayToggle), (chrome.status.card, .statusCard), (chrome.offline, .offlineNotice),
      (chrome.topCard.hint, .topCard), (chrome.topCard.attribution.card, .topCard), (chrome.debug.box, .debugBox),
      (chrome.buttons.attribution, .attributionButton), (chrome.location.button, .locationButton),
      (chrome.notice.notice, .locationNotice), (graph.screen.map.panel.panel, .panel),
    ]
    guard let place = floating.first(where: { $0.0 === element })?.1, let frame = chrome.layout.frames[place] else {
      return nil
    }
    return ScreenRect(x: frame.x, y: frame.y, width: frame.width, height: frame.height)
  }

  public func hostedTouch(_ id: String, _ fingers: [[TimedPoint]], in view: ScreenRect?) {
    for event in Self.events(fingers, in: view, at: graph.platform.clock.now) {
      if id == TestID.timeTape.raw { graph.tape.touches(event) } else { graph.gestures.touches(event) }
    }
  }

  /// One event per moment, with every finger that has a sample there, in pt of the view.
  static func events(_ fingers: [[TimedPoint]], in view: ScreenRect?, at now: Instant) -> [[TouchSample]] {
    let (left, top) = (view?.x ?? 0, view?.y ?? 0)
    let samples = fingers.enumerated().flatMap { finger, path in
      path.enumerated().map { i, p in
        TouchSample(
          id: finger + 1, phase: i == 0 ? .began : i == path.count - 1 ? .ended : .moved, x: p.x - left, y: p.y - top,
          at: now, realMs: p.ms)
      }
    }
    return Dictionary(grouping: samples, by: \.realMs).sorted { $0.key < $1.key }.map(\.value)
  }

  public func hostedBack() { graph.screen.back() }
  public func hostedTapOutsideDialog() { graph.screen.dismissDialog() }

  /// The location notice is the one that a swipe takes away (POS-3).
  public func hostedDismiss(_ element: any HostedElement) {
    if element.hostedID == TestID.locationNotice.raw { graph.screen.notice.dismiss() }
  }

  /// The app has no key commands of its own: Return in a field is its search key, and what else a
  /// hardware keyboard does is the system's (Full Keyboard Access).
  public func hostedKey(_ name: String) -> Bool {
    let focused = hostedElements.lazy.compactMap { $0 as? FieldElement }.first(where: \.isFocused)
    guard name == "Enter", let submit = focused?.onSubmit else { return false }
    submit()
    return true
  }
}

extension Element: HostedElement {
  public var hostedID: String { id.raw }
  public var hostedRole: String { role.rawValue }
  public var hostedIsShown: Bool { isShown }
  public var hostedText: String {
    guard let field = self as? FieldElement, text.isEmpty else { return text }
    return field.placeholder
  }
  public var hostedName: String? { name }
  public var hostedValue: String? {
    guard let slider = self as? SliderElement, value == nil else { return value }
    return slider.stops.indices.contains(slider.index) ? slider.stops[slider.index] : nil
  }
  public var hostedIsEnabled: Bool { isEnabled }
  public var hostedIsSelected: Bool? { isSelected }
  public var hostedIsOn: Bool? { isOn }
  public var hostedHasFocus: Bool { (self as? FieldElement)?.isFocused ?? false }
  public var hostedSymbol: String? { symbol }
  public var hostedStates: [String: String] { states }
  public var hostedActions: [String] { actions }
  public var hostedLinks: [String] { (self as? LinkLineElement)?.links.map(\.text) ?? [] }
  public var hostedStops: [String] { (self as? SliderElement)?.stops ?? [] }
  public var hostedChildren: [any HostedElement] { children }

  public func hostedActivate() {
    activate()
    // The platform gives a field the focus with the tap.
    if isEnabled { (self as? FieldElement)?.onFocus?(true) }
  }
  public func hostedPerform(_ action: String) { onAction?(action) }
  public func hostedOpenLink(_ text: String) {
    guard let line = self as? LinkLineElement, let link = line.links.first(where: { $0.text == text }) else { return }
    line.onOpen?(link.address)
  }
  public func hostedChangeText(_ text: String) { (self as? FieldElement)?.typed = text }
  public func hostedMoveSlider(to stop: Int, letGo: Bool) { (self as? SliderElement)?.onMove?(stop, letGo) }
}
