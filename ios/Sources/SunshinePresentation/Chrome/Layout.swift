// Where the floating elements stand (VIEW-10, VIEW-11): arithmetic over measured sizes, so that the
// order in which they give way is tested without a screen. Stub that stacks: package 26 writes the
// body.

/// The floating elements of the map screen.
public enum FloatingElement: String, Sendable, Codable, CaseIterable {
  case searchPill
  case settingsButton
  case overlayToggle
  case statusCard
  case offlineNotice
  case topCard
  case debugBox
  case attributionButton
  case locationButton
  case locationNotice
  case panel
}

public struct ChromeInput: Sendable, Hashable {
  public var window: LayoutSize
  public var insets: LayoutInsets
  /// The size that each shown element would take at a width; an element that is absent is not shown.
  public var sizes: [FloatingElement: LayoutSize]
  /// The card that the attribution button opened scrolls and never hides (VIEW-13).
  public var topCardStays: Bool

  public init(
    window: LayoutSize, insets: LayoutInsets, sizes: [FloatingElement: LayoutSize], topCardStays: Bool = false
  ) {
    self.window = window
    self.insets = insets
    self.sizes = sizes
    self.topCardStays = topCardStays
  }
}

public struct ChromeLayout: Sendable, Hashable {
  public enum Kind: String, Sendable, Codable {
    /// One column at the top and the panel docked to the bottom.
    case compact
    /// Two columns, one on each side of the crosshair.
    case wide
  }

  public var kind: Kind
  /// Each element's place in the window. One that is lower than its measured size scrolls.
  public var frames: [FloatingElement: LayoutRect]
  /// What hides for lack of room.
  public var hidden: Set<FloatingElement>
  /// How many of the debug box's lines still fit; nil: all.
  public var debugLines: Int?

  public init(
    kind: Kind, frames: [FloatingElement: LayoutRect], hidden: Set<FloatingElement> = [], debugLines: Int? = nil
  ) {
    self.kind = kind
    self.frames = frames
    self.hidden = hidden
    self.debugLines = debugLines
  }
}

/// How wide each element may get in a window: what the views measure their heights at.
public func chromeWidths(window: LayoutSize, insets: LayoutInsets) -> [FloatingElement: Double] {
  let width = max(0, window.width - insets.left - insets.right)
  return Dictionary(uniqueKeysWithValues: FloatingElement.allCases.map { ($0, width) })
}

public func chromeLayout(_ input: ChromeInput) -> ChromeLayout {
  var frames: [FloatingElement: LayoutRect] = [:]
  var y = input.insets.top
  for element in FloatingElement.allCases where element != .panel {
    guard let size = input.sizes[element] else { continue }
    frames[element] = LayoutRect(x: input.insets.left, y: y, width: size.width, height: size.height)
    y += size.height
  }
  if let panel = input.sizes[.panel] {
    let bottom = input.window.height - input.insets.bottom
    frames[.panel] = LayoutRect(
      x: input.insets.left, y: bottom - panel.height, width: panel.width, height: panel.height)
  }
  return ChromeLayout(kind: .compact, frames: frames)
}
