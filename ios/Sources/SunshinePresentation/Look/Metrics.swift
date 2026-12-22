// The sizes and distances of the app's own surfaces, in pt.

public enum Metrics {
  /// The least side of what can be touched, and of a link inside text (LOOK-5).
  public static let touchTarget = 48.0
  public static let linkTarget = 24.0

  /// Between floating elements, and from them to the safe area.
  public static let gap = 8.0
  /// Inside a card, a row or a page, from its edge to its text.
  public static let padding = 16.0
  public static let smallPadding = 8.0
  /// Inside the information panel and the cards over the map.
  public static let panelPadding = 12.0
  /// Over and under the lines of the debug box: with it a line of two rows stands between the first-run
  /// hint and the crosshair of an iPhone of 402 × 874 pt.
  public static let debugPadding = 3.0
  /// Between a symbol and its text, and between two lines that belong together.
  public static let symbolGap = 8.0
  public static let lineGap = 4.0

  public static let icon = 24.0
  public static let corner = 12.0
  public static let sheetCorner = 20.0
  /// The line around a surface that floats, and the Ink edge of what is Sun.
  public static let edge = 1.0
  public static let sunEdge = 1.5

  /// The switch: its track and its knob.
  public static let switchWidth = 52.0
  public static let switchHeight = 32.0
  public static let switchKnob = 20.0

  /// How much of the page a dialog lets through: Ink at this opacity lies over it.
  public static let scrim = 0.4
  /// The opacity of what a finger holds down, and of the location button's dimmed icon (LOOK-4).
  public static let pressed = 0.6
  public static let dimmed = 0.5
}
