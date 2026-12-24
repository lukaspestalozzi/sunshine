// The floating elements over the map (VIEW-10, VIEW-11): each is measured at the width that the layout
// gives it and stands where the layout says. Between them the map takes the touches.
import SunshinePresentation
import SwiftUI

extension EnvironmentValues {
  /// What the docked panel keeps free below its content: the part of the window under the safe area.
  @Entry var panelInset = CGFloat(0)
}

struct ChromeView: View {
  let model: ChromeModel
  let panel: PanelModel

  var body: some View {
    let layout = model.layout
    ZStack(alignment: .topLeading) {
      controls(layout)
      foot(layout)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  /// In reading order; what is not shown draws nothing.
  @ViewBuilder private func controls(_ layout: ChromeLayout) -> some View {
    SearchPill(model: model.buttons)
      .modifier(Kept(place: place(.searchPill, layout)))
      .modifier(Placed(place: place(.searchPill, layout)))
    ElementButton(model.buttons.settings, .edged)
      .modifier(Measured(place: place(.settingsButton, layout)))
      .modifier(Placed(place: place(.settingsButton, layout)))
    OverlayToggleView(model: model.toggle)
      .modifier(Kept(place: place(.overlayToggle, layout)))
      .modifier(Placed(place: place(.overlayToggle, layout)))
    StatusCardView(model: model.status, place: place(.statusCard, layout))
      .modifier(Placed(place: place(.statusCard, layout)))
    OfflineNotice(element: model.offline, place: place(.offlineNotice, layout))
      .modifier(Placed(place: place(.offlineNotice, layout)))
    TopCardView(model: model.topCard, place: place(.topCard, layout))
      .modifier(Placed(place: place(.topCard, layout)))
    DebugBoxView(model: model.debug, lines: layout.debugLines)
      .modifier(Measured(place: place(.debugBox, layout), lines: layout.debugLines ?? model.debug.box.rows.count))
      .modifier(Placed(place: place(.debugBox, layout)))
  }

  @ViewBuilder private func foot(_ layout: ChromeLayout) -> some View {
    ElementButton(model.buttons.attribution, .edged)
      .modifier(Measured(place: place(.attributionButton, layout)))
      .modifier(Placed(place: place(.attributionButton, layout)))
    LocationButtonView(model: model.location)
      .modifier(Measured(place: place(.locationButton, layout)))
      .modifier(Placed(place: place(.locationButton, layout)))
    NoticeView(model: model.notice)
      .modifier(Kept(place: place(.locationNotice, layout)))
      .modifier(Placed(place: place(.locationNotice, layout)))
    PanelView(model: panel, scrollsWhole: layout.panelScrollsWhole, chrome: model)
      .environment(\.panelInset, layout.kind == .compact ? CGFloat(model.insets.bottom) : 0)
      .modifier(MeasuredPanel(place: place(.panel, layout), room: layout.panelRoom))
  }

  private func place(_ element: FloatingElement, _ layout: ChromeLayout) -> ChromePlace {
    ChromePlace(
      chrome: model, element: element, width: model.widths[element] ?? 0, frame: layout.frames[element],
      scrolls: layout.scrolling.contains(element))
  }
}

/// What the layout gives an element.
@MainActor struct ChromePlace {
  let chrome: ChromeModel
  let element: FloatingElement
  /// The most that it may be wide.
  let width: Double
  /// nil: it is not measured yet, or it hides for lack of room.
  let frame: LayoutRect?
  let scrolls: Bool

  func measured(_ size: CGSize, lines: Int = 0) {
    chrome.measured(element, LayoutSize(width: Double(size.width), height: Double(size.height)), lines: lines)
  }
}

/// Tells the layout how high an element is at its width, whatever place it has got.
struct Measured: ViewModifier {
  let place: ChromePlace
  /// The lines that the debug box draws.
  var lines = 0

  /// Also another number of lines of the same height is told.
  private struct Drawn: Equatable, Sendable {
    var size: CGSize
    var lines: Int
  }

  func body(content: Content) -> some View {
    content
      .fixedSize(horizontal: false, vertical: true)
      .onGeometryChange(for: Drawn.self) { [lines] proxy in
        Drawn(size: proxy.size, lines: lines)
      } action: { drawn in
        place.measured(drawn.size, lines: drawn.lines)
      }
  }
}

/// Measures an element that never hides. At the largest text sizes a small or low window may have less room
/// than it takes: then it scrolls (LOOK-5).
private struct Kept: ViewModifier {
  let place: ChromePlace

  func body(content: Content) -> some View {
    if place.scrolls {
      ScrollView(.vertical) {
        content
          .modifier(Measured(place: place))
          .frame(maxWidth: .infinity, alignment: .leading)
      }
    } else {
      content.modifier(Measured(place: place))
    }
  }
}

/// Puts an element at its place. One without a place is there to be measured alone: it is not drawn, and
/// no element for assistive technology (`isOnlyMeasured`; `accessibilityHidden` around a group with an
/// identifier left it in the tree in the simulator).
private struct Placed: ViewModifier {
  let place: ChromePlace

  func body(content: Content) -> some View {
    if let frame = place.frame {
      content
        .frame(width: CGFloat(place.width), height: CGFloat(frame.height), alignment: .topLeading)
        .offset(x: CGFloat(frame.x), y: CGFloat(frame.y))
    } else {
      content
        .frame(width: CGFloat(place.width), alignment: .topLeading)
        .environment(\.isOnlyMeasured, true)
        .hidden()
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
  }
}

/// The panel takes the height that it needs, up to its room, and scrolls inside by itself.
private struct MeasuredPanel: ViewModifier {
  let place: ChromePlace
  let room: Double

  func body(content: Content) -> some View {
    content
      .onGeometryChange(for: CGSize.self) { proxy in
        proxy.size
      } action: { size in
        place.measured(size)
      }
      .frame(width: CGFloat(place.width), alignment: .topLeading)
      .frame(maxHeight: CGFloat(room), alignment: .top)
      .offset(x: CGFloat(place.frame?.x ?? 0), y: CGFloat(place.frame?.y ?? 0))
      .opacity(place.frame == nil ? 0 : 1)
      .allowsHitTesting(place.frame != nil)
      .accessibilityHidden(place.frame == nil)
  }
}

/// A card that scrolls when it has less room than it takes (VIEW-11): its ground and its id stay in
/// place, and its parts move.
struct ChromeCard<Content: View>: View {
  let element: Element
  let place: ChromePlace
  let content: () -> Content

  init(_ element: Element, at place: ChromePlace, @ViewBuilder content: @escaping () -> Content) {
    self.element = element
    self.place = place
    self.content = content
  }

  var body: some View {
    ElementGroup(element) {
      parts
        .frame(height: place.scrolls ? place.frame.map { CGFloat($0.height) } : nil)
        .floating()
    }
  }

  @ViewBuilder private var parts: some View {
    if place.scrolls {
      ScrollView(.vertical) { whole }
    } else {
      whole
    }
  }

  private var whole: some View {
    VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
      content()
    }
    .padding(CGFloat(Metrics.panelPadding))
    .frame(maxWidth: .infinity, alignment: .leading)
    .modifier(Measured(place: place))
  }
}

/// `You are offline. Map tiles may be missing.` (STATE-2): plain text on Paper. Where it has less room than it
/// takes, the text scrolls and its ground stays in place.
private struct OfflineNotice: View {
  let element: Element
  let place: ChromePlace

  var body: some View {
    if element.isShown {
      parts
        .frame(height: place.scrolls ? place.frame.map { CGFloat($0.height) } : nil)
        .floating()
        .described(by: element)
    }
  }

  @ViewBuilder private var parts: some View {
    if place.scrolls {
      ScrollView(.vertical) {
        text.frame(maxWidth: .infinity, alignment: .leading)
      }
    } else {
      text
    }
  }

  private var text: some View {
    Text(element.visibleText)
      .typeset(.small)
      .drawn(in: .plain)
      .fixedSize(horizontal: false, vertical: true)
      .padding(.horizontal, CGFloat(Metrics.padding))
      .padding(.vertical, CGFloat(Metrics.smallPadding))
      .modifier(Measured(place: place))
  }
}
