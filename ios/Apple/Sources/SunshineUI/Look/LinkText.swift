// A text with links in it. SwiftUI's own gives a link the height of its letters, to touch and to
// assistive technology; LOOK-5 asks for 24 pt. So this view sets the text in lines by itself, and
// `LinkLineLayout` says where each link is touched and what VoiceOver has of it.
import SunshinePresentation
// Core Text comes with it.
import SwiftUI
import UIKit

struct LinkText: UIViewRepresentable {
  let element: LinkLineElement
  let pieces: [(text: String, address: String?)]
  let font: UIFont
  let spacing: Double

  func makeUIView(context: Context) -> LinkTextView { LinkTextView(id: element.id) }

  func updateUIView(_ view: LinkTextView, context: Context) {
    view.onOpen = { [element] address in element.onOpen?(address) }
    view.isOnlyMeasured = context.environment.isOnlyMeasured
    view.show(pieces, font: font, spacing: spacing)
  }

  func sizeThatFits(_ proposal: ProposedViewSize, uiView: LinkTextView, context: Context) -> CGSize? {
    uiView.size(at: proposal.width)
  }
}

/// A link for VoiceOver: a double tap opens it.
private final class LinkAccess: UIAccessibilityElement {
  var onActivate: (() -> Void)?

  override func accessibilityActivate() -> Bool {
    onActivate?()
    return true
  }
}

final class LinkTextView: UIView {
  /// A link of the text: its characters, in UTF-16 as Core Text counts them.
  private struct Link {
    var from, to: Int
    var address: String
  }

  /// The text in lines at a width.
  private struct Setting {
    var lines: [CTLine] = []
    var layout = LinkLineLayout(lines: 0, lineHeight: 0, spacing: 0, width: 0, parts: [])
  }

  var onOpen: ((String) -> Void)?
  /// Without room it is no element, and neither are its links (`Described.swift`).
  var isOnlyMeasured = false {
    didSet { if isOnlyMeasured != oldValue { offerElements() } }
  }

  /// The whole line, which has the element's id; its links follow it, each an element of its own.
  private lazy var whole = UIAccessibilityElement(accessibilityContainer: self)
  private var accesses: [LinkAccess] = []
  private let id: TestID
  private var pieces: [(text: String, address: String?)] = []
  private var font = UIFont.systemFont(ofSize: 14)
  private var spacing = 0.0
  private var typesetter: CTTypesetter?
  private var length = 0
  private var links: [Link] = []
  private var setting = Setting()
  /// The link that a finger holds down.
  private var pressed: Int?

  init(id: TestID) {
    self.id = id
    super.init(frame: .zero)
    isOpaque = false
    backgroundColor = .clear
    contentMode = .redraw
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) { return nil }

  /// Shows a text in pieces, those with an address as links.
  func show(_ pieces: [(text: String, address: String?)], font: UIFont, spacing: Double) {
    let isSame =
      pieces.count == self.pieces.count
      && zip(pieces, self.pieces).allSatisfy { $0.text == $1.text && $0.address == $1.address }
    guard !isSame || font != self.font || spacing != self.spacing else { return }
    self.pieces = pieces
    self.font = font
    self.spacing = spacing
    let ink = NSAttributedString.Key(kCTForegroundColorAttributeName as String)
    let text = NSMutableAttributedString()
    links = []
    for piece in pieces {
      var attributes: [NSAttributedString.Key: Any] = [.font: font, ink: UIColor(Palette.ink).cgColor]
      let from = text.length
      if piece.address != nil { attributes[.underlineStyle] = NSUnderlineStyle.single.rawValue }
      text.append(NSAttributedString(string: piece.text, attributes: attributes))
      if let address = piece.address { links.append(Link(from: from, to: text.length, address: address)) }
    }
    length = text.length
    typesetter = CTTypesetterCreateWithAttributedString(text as CFAttributedString)
    if !isSame { describe(text.string) }
    invalidateIntrinsicContentSize()
    setNeedsLayout()
    setNeedsDisplay()
  }

  // MARK: The lines

  private func typeset(at width: Double) -> Setting {
    guard let typesetter else { return Setting() }
    var lines: [CTLine] = []
    var parts: [LinkLineLayout.Part] = []
    var widest = 0.0
    var start = 0
    while start < length {
      let count = max(1, CTTypesetterSuggestLineBreak(typesetter, start, width))
      let line = CTTypesetterCreateLine(typesetter, CFRange(location: start, length: count))
      let own = CTLineGetTypographicBounds(line, nil, nil, nil) - CTLineGetTrailingWhitespaceWidth(line)
      for (index, link) in links.enumerated() where link.from < start + count && link.to > start {
        parts.append(
          LinkLineLayout.Part(
            link: index, line: lines.count,
            from: Double(CTLineGetOffsetForStringIndex(line, max(link.from, start), nil)),
            to: min(own, Double(CTLineGetOffsetForStringIndex(line, min(link.to, start + count), nil)))))
      }
      widest = max(widest, own)
      lines.append(line)
      start += count
    }
    return Setting(
      lines: lines,
      layout: LinkLineLayout(
        lines: lines.count, lineHeight: Double(font.lineHeight), spacing: spacing, width: widest, parts: parts))
  }

  /// The size that the text takes at a width; nil: as wide as it likes.
  func size(at width: CGFloat?) -> CGSize {
    let most = min(max(Double(width ?? .infinity), 1), 100_000)
    let size = typeset(at: most).layout.size
    let scale = max(1, Double(traitCollection.displayScale))
    return CGSize(width: (size.width * scale).rounded(.up) / scale, height: size.height)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    // The width that the text has asked for may be rounded.
    setting = typeset(at: Double(bounds.width) + 0.01)
    place()
    setNeedsDisplay()
  }

  override func draw(_ rect: CGRect) {
    guard let context = UIGraphicsGetCurrentContext() else { return }
    let scale = max(1, traitCollection.displayScale)
    // Core Text counts from the bottom.
    context.textMatrix = .identity
    context.translateBy(x: 0, y: bounds.height)
    context.scaleBy(x: 1, y: -1)
    for (index, line) in setting.lines.enumerated() {
      let baseline = ((CGFloat(setting.layout.top(of: index)) + font.ascender) * scale).rounded() / scale
      context.textPosition = CGPoint(x: 0, y: bounds.height - baseline)
      CTLineDraw(line, context)
    }
  }

  // MARK: Touch

  private func link(at point: CGPoint) -> Int? { setting.layout.link(atX: Double(point.x), y: Double(point.y)) }

  /// Beside its links it leaves a touch to what lies under it.
  override func point(inside point: CGPoint, with event: UIEvent?) -> Bool { link(at: point) != nil }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
    pressed = touches.first.flatMap { link(at: $0.location(in: self)) }
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
    let last = touches.first.flatMap { link(at: $0.location(in: self)) }
    if let pressed, pressed == last { open(pressed) }
    pressed = nil
  }

  /// A list that begins to scroll takes the finger.
  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { pressed = nil }

  private func open(_ link: Int) {
    if links.indices.contains(link) { onOpen?(links[link].address) }
  }

  // MARK: Assistive technology

  /// VoiceOver reads the line, then its links in their order.
  private func describe(_ text: String) {
    whole.accessibilityLabel = text
    whole.accessibilityTraits = .staticText
    if !id.isUnnamed { whole.accessibilityIdentifier = id.raw }
    let linked = pieces.filter { $0.address != nil }
    accesses = linked.enumerated().map { index, piece in
      let access = LinkAccess(accessibilityContainer: self)
      access.accessibilityLabel = piece.text
      access.accessibilityTraits = .link
      access.onActivate = { [weak self] in self?.open(index) }
      return access
    }
    offerElements()
  }

  private func offerElements() {
    accessibilityElements = [whole] + accesses
    if isOnlyMeasured { accessibilityElements = [] }
  }

  private func place() {
    whole.accessibilityFrameInContainerSpace = bounds.insetBy(dx: 0, dy: CGFloat(setting.layout.margin))
    for (index, access) in accesses.enumerated() {
      guard let place = setting.layout.place(of: index) else { continue }
      access.accessibilityFrameInContainerSpace = CGRect(
        x: place.x, y: place.y, width: place.width, height: place.height)
    }
  }
}
