// The typefaces and the text sizes of LOOK-2, at the device's default text size; the views scale them
// with it (LOOK-5).

/// A bundled typeface. Its files are in `ios/App/Resources/Fonts/` and named in the app's
/// `UIAppFonts` (ios/project.yml).
public enum Typeface: String, Sendable, CaseIterable {
  case text = "Atkinson Hyperlegible Next"
  /// The debug box alone.
  case mono = "Atkinson Hyperlegible Mono"

  /// The font's own name in its file. Both are variable: the views always state the weight.
  public var postScriptName: String {
    switch self {
    case .text: "AtkinsonHyperlegibleNext-Regular"
    case .mono: "AtkinsonHyperlegibleMono-ExtraLight"
    }
  }

  /// The files that hold its characters, the first one first. The typefaces have no `′` and `″`: the
  /// two marks of coordinates come from Noto Sans, cut to them (EARTH-5, decision 12).
  public var files: [String] {
    switch self {
    case .text: ["AtkinsonHyperlegibleNext.ttf", Self.marksFile]
    case .mono: ["AtkinsonHyperlegibleMono.ttf", Self.marksFile]
    }
  }

  public static let marksFile = "NotoSansMarks.ttf"
  public static let marksPostScriptName = "NotoSans-Regular"
  /// Ascent and descent together, as a share of the size: the same in every bundled file.
  public static let lineShare = 1.3
}

/// The text styles of the app's own surfaces.
public enum TypeStyle: String, Sendable, CaseIterable {
  /// A page's or a dialog's title.
  case title
  /// The headline of the panel; a section's heading.
  case heading
  /// Body text and the labels of rows: at least 16 pt.
  case body
  /// The labels of buttons, chips and segments.
  case label
  /// Second lines, notes and the attribution lines: at least 12 pt.
  case small
  /// The hour labels of the tape and the progress in the footer.
  case tiny
  /// The debug box: the least that LOOK-2 allows, because its lines give way first (VIEW-11).
  case mono

  public var typeface: Typeface { self == .mono ? .mono : .text }

  /// pt at the default text size.
  public var size: Double {
    switch self {
    case .title: 22
    case .heading: 18
    case .body, .label: 16
    case .small: 14
    case .tiny: 13
    case .mono: 12
    }
  }

  /// On the axis `wght`.
  public var weight: Double {
    switch self {
    case .title, .heading: 700
    case .label: 600
    case .body, .small, .tiny, .mono: 400
    }
  }

  /// The least extra space between two lines with which a link in a line of this style is as high as
  /// LOOK-5 asks.
  public var linkSpacing: Double { max(0, Metrics.linkTarget - size * Typeface.lineShare) }
}
