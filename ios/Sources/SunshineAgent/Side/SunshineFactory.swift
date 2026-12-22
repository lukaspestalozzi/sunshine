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

  public func hostedStart(restoring saved: Data?) {
    let state = saved.flatMap { try? JSONDecoder().decode(SavedState.self, from: $0) }
    graph.start(state.map { .return($0) } ?? .launch)
  }
  public func hostedEnteredBackground() -> Data {
    (try? JSONEncoder().encode(graph.enteredBackground())) ?? Data()
  }
  public func hostedEnteredForeground() { graph.enteredForeground() }
  public func hostedShutDown(_ done: @escaping @MainActor () -> Void) { graph.shutDown(done) }

  public func hostedResize(_ window: WindowMetrics) {
    graph.screen.windowChanged(
      LayoutSize(width: window.width, height: window.height),
      insets: LayoutInsets(top: window.top, left: window.left, bottom: window.bottom, right: window.right))
  }

  /// One event per moment, with every finger that has a sample there.
  public func hostedTouch(_ id: String, _ fingers: [[TimedPoint]]) {
    let samples = fingers.enumerated().flatMap { finger, path in
      path.enumerated().map { i, p in
        TouchSample(
          id: finger + 1, phase: i == 0 ? .began : i == path.count - 1 ? .ended : .moved, x: p.x, y: p.y,
          at: graph.platform.clock.now, realMs: p.ms)
      }
    }
    for (_, event) in Dictionary(grouping: samples, by: \.realMs).sorted(by: { $0.key < $1.key }) {
      if id == TestID.timeTape.raw { graph.tape.touches(event) } else { graph.gestures.touches(event) }
    }
  }

  public func hostedBack() { graph.screen.back() }
  public func hostedTapOutsideDialog() { graph.screen.dismissDialog() }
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
