// The line towards the sun and its symbol (INFO-10): it follows the crosshair, the selected time and
// the controls that it stops before (INFO-11).
import Foundation
import Observation
import SunshineCore
import SunshinePlatform

public enum SunLineStyle: String, Sendable {
  case solid
  case dashed
  case dotted
}

/// How the disc of the sun symbol is filled (10.3).
public enum SunSymbolFill: String, Sendable {
  case sun
  case empty
  case night
  case hatched
  case fog
}

@MainActor @Observable public final class SunLineModel {
  /// Its states: `style`, `azimuth`, `length`.
  public let line = Element(.sunLine, .image)
  /// Its state: `fill`.
  public let symbol = Element(.sunSymbol, .image)
  /// The end of the line in pt of the map view; it starts at the crosshair. nil: nothing is drawn.
  public internal(set) var end: (x: Double, y: Double)?
  /// Where the crosshair stands, in pt of the map view.
  public private(set) var start = (x: 0.0, y: 0.0)
  public internal(set) var style = SunLineStyle.dotted
  public internal(set) var fill = SunSymbolFill.fog

  /// The disc's radius in pt, its edge included; the line ends at its centre.
  public nonisolated static let symbolRadius = 10.0
  /// The line of Ink, and the edge of Paper on each side of it.
  public nonisolated static let width = 2.0
  public nonisolated static let edge = 1.5
  /// The length as a share of the map's shorter side.
  nonisolated static let share = 2.0 / 9
  /// What stays free between the symbol and a control.
  nonisolated static let clear = 4.0

  /// What the line covers, from the crosshair to its end.
  public var lineFrame: LayoutRect {
    guard let end else { return .zero }
    let half = Self.width / 2 + Self.edge
    return LayoutRect(
      x: min(start.x, end.x) - half, y: min(start.y, end.y) - half, width: abs(end.x - start.x) + 2 * half,
      height: abs(end.y - start.y) + 2 * half)
  }

  public var symbolFrame: LayoutRect {
    guard let end else { return .zero }
    let radius = Self.symbolRadius
    return LayoutRect(x: end.x - radius, y: end.y - radius, width: 2 * radius, height: 2 * radius)
  }

  @ObservationIgnored private let app: AppState
  @ObservationIgnored private var frame: MapFrame?
  @ObservationIgnored private var chrome: ChromeModel?
  @ObservationIgnored private var nextFrame: Cancel?
  @ObservationIgnored private var watchesChrome = false

  public init(_ app: AppState) {
    self.app = app
    line.isShown = false
    symbol.isShown = false
    app.selection.onChange { [weak self] in self?.update() }
    app.point.observe { [weak self] in self?.update() }
  }

  /// The controls that the line stops before.
  func stop(before chrome: ChromeModel) { self.chrome = chrome }

  /// The scene draws a frame.
  func place(in frame: MapFrame) {
    self.frame = frame
    update()
  }

  private func update() {
    guard let frame else { return }
    let state = app.stateAtCrosshair
    let azimuth = app.sun.azimuth
    let centre = (x: frame.widthPt / 2, y: frame.heightPt / 2)
    // North is up (VIEW-6).
    let direction = (x: sin(azimuth * .pi / 180), y: -cos(azimuth * .pi / 180))
    let length = Self.length(
      min(frame.widthPt, frame.heightPt) * Self.share, from: centre, towards: direction, before: controls())
    let end = (x: centre.x + direction.x * length, y: centre.y + direction.y * length)
    if start != centre { start = centre }
    if self.end == nil || self.end! != end { self.end = end }
    let (style, fill) = Self.look(of: state)
    if style != self.style { self.style = style }
    if fill != self.fill { self.fill = fill }
    line.set("style", style.rawValue)
    line.set("azimuth", "\(azimuth)")
    line.set("length", "\(length)")
    symbol.set("fill", fill.rawValue)
    for element in [line, symbol] where !element.isShown { element.isShown = true }
  }

  /// The places of the controls; a change of them is another frame of the line.
  private func controls() -> [LayoutRect] {
    guard let chrome else { return [] }
    guard !watchesChrome else { return Array(chrome.layout.frames.values) }
    watchesChrome = true
    return withObservationTracking {
      Array(chrome.layout.frames.values)
    } onChange: { [weak self] in
      MainActor.assumeIsolated {
        guard let self else { return }
        self.watchesChrome = false
        guard self.nextFrame == nil else { return }
        self.nextFrame = self.app.platform.clock.onFrame { [weak self] in
          self?.nextFrame = nil
          self?.update()
        }
      }
    }
  }

  /// How far the line goes: its whole length, or less so that its symbol stays clear of every control.
  nonisolated static func length(
    _ whole: Double, from start: (x: Double, y: Double), towards direction: (x: Double, y: Double),
    before controls: [LayoutRect]
  ) -> Double {
    let reach = symbolRadius + clear
    return controls.reduce(whole) { length, control in
      // Where the ray goes into the control's surroundings, and where it leaves them.
      var (into, out) = (0.0, Double.infinity)
      let sides = [
        (start.x, direction.x, control.x - reach, control.x + control.width + reach),
        (start.y, direction.y, control.y - reach, control.y + control.height + reach),
      ]
      for (from, way, low, high) in sides {
        if abs(way) < 1e-9 {
          if from <= low || from >= high { return length }
        } else {
          let (a, b) = ((low - from) / way, (high - from) / way)
          into = max(into, min(a, b))
          out = min(out, max(a, b))
        }
      }
      return into < out ? min(length, into) : length
    }
  }

  nonisolated static func look(of state: StepState) -> (SunLineStyle, SunSymbolFill) {
    switch state {
    case .sun: (.solid, .sun)
    case .shade: (.dashed, .empty)
    case .night: (.dashed, .night)
    case .unknown: (.dotted, .hatched)
    case .notComputed: (.dotted, .fog)
    }
  }
}

extension Element {
  /// Changes a readable state, and tells the views only when it is another one.
  fileprivate func set(_ name: String, _ state: String) {
    if states[name] != state { states[name] = state }
  }
}
