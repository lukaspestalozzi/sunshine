// What a screen shows, as objects (design D4.5). Every element with a test id of STEPS 10.2 is one
// `Element`; the views draw these objects and nothing else, and the model device reads and operates
// the same ones.
import Foundation
import Observation

/// What an element is for assistive technology (step 187).
public enum Role: String, Sendable, Codable, CaseIterable {
  case text
  case button
  case toggle
  case slider
  case adjustable
  case link
  case heading
  case field
  case choiceGroup
  case option
  case image
  case group
  case page
  case dialog
}

@MainActor @Observable open class Element: Identifiable {
  @ObservationIgnored public let id: TestID
  @ObservationIgnored public let role: Role
  /// Not hidden by its own screen. It is on the screen (step 100) when it can be reached from
  /// `ScreenModel.roots` through elements that are shown.
  public var isShown = true
  /// Its own visible text (STEPS 3.4); a group's text is its children's.
  public var text: String
  /// The accessible name, where the visible text does not give it, and the accessible value (LOOK-5).
  public var name: String?
  public var value: String?
  public var isEnabled = true
  /// A segment or an option: whether it is the chosen one; nil: neither.
  public var isSelected: Bool?
  /// A switch: whether it is on; nil: none.
  public var isOn: Bool?
  /// The Material Symbol that it shows (10.3).
  public var symbol: String?
  /// The readable states of 10.3, by their names there.
  public var states: [String: String] = [:]
  /// Its named accessibility actions (step 188), in order.
  public var actions: [String] = []
  /// Whether a change of its text is announced without moving the focus (LOOK-5).
  public var isAnnounced = false
  public var children: [Element] = []
  /// A tap.
  @ObservationIgnored public var onActivate: (@MainActor () -> Void)?
  /// A named action.
  @ObservationIgnored public var onAction: (@MainActor (String) -> Void)?

  public init(
    _ id: TestID, _ role: Role, text: String = "", name: String? = nil, symbol: String? = nil,
    children: [Element] = []
  ) {
    self.id = id
    self.role = role
    self.text = text
    self.name = name
    self.symbol = symbol
    self.children = children
  }

  /// The visible text of the element and its shown descendants in reading order (STEPS 3.4).
  open var visibleText: String {
    let parts = [text] + children.filter(\.isShown).map(\.visibleText)
    return parts.map { $0.split(whereSeparator: \.isWhitespace).joined(separator: " ") }
      .filter { !$0.isEmpty }.joined(separator: " ")
  }

  /// The accessible name: the stated one, else the visible text.
  public var accessibleName: String { name ?? visibleText }

  /// A tap, as the views and the model device give it: nothing happens on a disabled element.
  public func activate() {
    if isEnabled { onActivate?() }
  }

  /// The element and everything under it that is shown, in reading order.
  public var shownTree: [Element] { isShown ? [self] + children.flatMap(\.shownTree) : [] }
}

/// A text field.
@MainActor @Observable public final class FieldElement: Element {
  public var placeholder = ""
  public var isFocused = false
  /// The user has changed the text.
  @ObservationIgnored public var onChange: (@MainActor (String) -> Void)?
  /// The keyboard's Return or Search key (step 86).
  @ObservationIgnored public var onSubmit: (@MainActor () -> Void)?
  /// The focus has come or gone by the platform.
  @ObservationIgnored public var onFocus: (@MainActor (Bool) -> Void)?

  public init(_ id: TestID, placeholder: String, name: String? = nil) {
    super.init(id, .field, name: name)
    self.placeholder = placeholder
  }

  /// The text as the platform's field edits it: what the user types goes to `onChange`.
  public var typed: String {
    get { text }
    set { if newValue != text { onChange?(newValue) } }
  }

  public override var visibleText: String { text.isEmpty ? placeholder : super.visibleText }
}

/// A slider with fixed stops.
@MainActor @Observable public final class SliderElement: Element {
  /// The text of each stop, such as `60 %`.
  public var stops: [String] = []
  public var index = 0
  /// The user has moved it to a stop; `letGo`: and has let it go.
  @ObservationIgnored public var onMove: (@MainActor (Int, _ letGo: Bool) -> Void)?

  public init(_ id: TestID, name: String, stops: [String], index: Int = 0) {
    super.init(id, .slider, name: name)
    self.stops = stops
    self.index = index
  }
}

/// A line of text with links in it.
@MainActor @Observable public final class LinkLineElement: Element {
  /// The linked parts of `text`, in order, each found after the one before.
  public var links: [(text: String, address: String)] = []
  @ObservationIgnored public var onOpen: (@MainActor (String) -> Void)?

  public init(_ id: TestID, text: String, links: [(text: String, address: String)]) {
    super.init(id, .text, text: text)
    self.links = links
  }

  /// The text in pieces, in order: each link with its address, and what stands between them.
  public var pieces: [(text: String, address: String?)] {
    var pieces: [(text: String, address: String?)] = []
    var rest = text[...]
    for link in links {
      guard let range = rest.range(of: link.text) else { continue }
      if range.lowerBound > rest.startIndex { pieces.append((String(rest[..<range.lowerBound]), nil)) }
      pieces.append((link.text, link.address))
      rest = rest[range.upperBound...]
    }
    if !rest.isEmpty { pieces.append((String(rest), nil)) }
    return pieces
  }
}

/// A list whose rows change. Its rows are its children.
@MainActor @Observable public final class ListElement<Row: Element>: Element {
  public var rows: [Row] {
    get { children.compactMap { $0 as? Row } }
    set { children = newValue }
  }

  public init(_ id: TestID, _ role: Role = .group, name: String? = nil) {
    super.init(id, role, name: name)
  }
}

/// An entry with a label and a value or a second line (STEPS 10.1): one element whose visible text is
/// both.
@MainActor @Observable public final class RowElement: Element {
  @ObservationIgnored public let label: Element
  @ObservationIgnored public let detail: Element

  public init(_ id: TestID, _ role: Role, label: String, detail: String = "", symbol: String? = nil) {
    self.label = Element(.unnamed, .text, text: label)
    self.detail = Element(.unnamed, .text, text: detail)
    super.init(id, role, symbol: symbol)
    children = [self.label, self.detail]
  }
}
