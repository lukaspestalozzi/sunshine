// The line towards the sun and its symbol (INFO-10). Stub: package 27 writes the body.
import Observation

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
  public internal(set) var style = SunLineStyle.dotted
  public internal(set) var fill = SunSymbolFill.fog

  public init(_ app: AppState) {
    line.isShown = false
    symbol.isShown = false
  }
}
