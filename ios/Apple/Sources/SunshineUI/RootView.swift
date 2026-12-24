// The whole screen: the pages in front and the dialog over them (design D4.7). It fills the window;
// the pages keep inside the insets themselves.
import SunshinePresentation
import SwiftUI
import UIKit

/// The root of the window. It hands UIKit what VoiceOver is told of a new page or dialog, and takes its
/// escape where no view inside has: from the parts that UIKit draws, such as a link in a text.
public final class RootController: UIHostingController<RootView> {
  private let screen: ScreenModel

  public init(screen: ScreenModel) {
    self.screen = screen
    super.init(rootView: RootView(screen: screen))
    screen.voice.onChange = { [weak self] focus, messages in
      let element = focus.flatMap { self?.element($0.raw) }
      UIAccessibility.post(notification: .screenChanged, argument: element)
      for message in messages { message.post() }
    }
  }

  @available(*, unavailable)
  public required init?(coder: NSCoder) { return nil }

  public override func accessibilityPerformEscape() -> Bool { screen.escape() }

  /// What assistive technology has under an identifier; nil: it is not on the screen. SwiftUI's elements
  /// are no views, but the elements of one.
  private func element(_ identifier: String) -> NSObject? {
    var waiting: [NSObject] = [view]
    var seen: Set<ObjectIdentifier> = []
    while let node = waiting.popLast() {
      guard seen.insert(ObjectIdentifier(node)).inserted, !node.accessibilityElementsHidden else { continue }
      if let view = node as? UIView, view.isHidden { continue }
      if self.identifier(of: node) == identifier { return node }
      var parts = (node.accessibilityElements ?? []).compactMap { $0 as? NSObject }
      if parts.isEmpty {
        let count = node.accessibilityElementCount()
        if count != NSNotFound, count > 0 {
          parts = (0..<count).compactMap { node.accessibilityElement(at: $0) as? NSObject }
        }
      }
      if let view = node as? UIView { parts += view.subviews }
      waiting.append(contentsOf: parts.reversed())
    }
    return nil
  }

  private func identifier(of node: NSObject) -> String? {
    if let node = node as? any UIAccessibilityIdentification { return node.accessibilityIdentifier }
    let name = "accessibilityIdentifier"
    return node.responds(to: NSSelectorFromString(name)) ? node.value(forKey: name) as? String : nil
  }
}

/// VoiceOver's escape on a page that has a way back, and on a dialog.
private struct Escape: ViewModifier {
  let screen: ScreenModel
  let isOn: Bool

  func body(content: Content) -> some View {
    if isOn {
      content.accessibilityAction(.escape) { screen.escape() }
    } else {
      content
    }
  }
}

public struct RootView: View {
  private let screen: ScreenModel
  @Environment(\.accessibilityVoiceOverEnabled) private var hasVoiceOver

  public init(screen: ScreenModel) {
    self.screen = screen
  }

  public var body: some View {
    WindowReader(screen: screen) {
      ZStack {
        PageHost(screen.pages, width: screen.map.chrome.window.width) {
          page($0).modifier(Escape(screen: screen, isOn: $0.up != nil))
        }
        // VoiceOver stays in an open dialog.
        .accessibilityHidden(hasVoiceOver && screen.sheet.isOpen)
        SheetHost(screen) { dialog($0).modifier(Escape(screen: screen, isOn: true)) }
          // One that is leaving is no longer there for VoiceOver.
          .accessibilityHidden(hasVoiceOver && !screen.sheet.isOpen)
        Announcer(screen: screen)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(Color(Palette.paper))
      .environment(\.windowInsets, insets)
      .ignoresSafeArea()
    }
    // LOOK-1: a light appearance only.
    .preferredColorScheme(.light)
  }

  private var insets: EdgeInsets {
    let insets = screen.map.chrome.insets
    return EdgeInsets(top: insets.top, leading: insets.left, bottom: insets.bottom, trailing: insets.right)
  }

  @ViewBuilder private func page(_ page: Page) -> some View {
    switch page {
    case .map: MapScreenView(model: screen.map)
    case .settings: SettingsPage(model: screen.settings)
    case .search: SearchPage(model: screen.search)
    case .customResolution: CustomResolutionPage(model: screen.customResolution)
    case .offlineMaps: OfflineMapsPage(model: screen.offlineMaps)
    }
  }

  @ViewBuilder private func dialog(_ dialog: Dialog) -> some View {
    switch dialog {
    case .date: DateDialog(model: screen.datePicker)
    case .clock: ClockDialog(model: screen.clockPicker)
    case .choice: ChoiceDialog(model: screen.choice)
    case .deleteRegion: DeleteDialog(model: screen.delete)
    case .licences: LicencesDialog(model: screen.licences)
    }
  }
}
