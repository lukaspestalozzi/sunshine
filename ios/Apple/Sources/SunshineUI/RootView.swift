// The whole screen: the pages in front and the dialog over them (design D4.7). It fills the window;
// the pages keep inside the insets themselves.
import SunshinePresentation
import SwiftUI

public struct RootView: View {
  private let screen: ScreenModel
  @Environment(\.accessibilityVoiceOverEnabled) private var hasVoiceOver

  public init(screen: ScreenModel) {
    self.screen = screen
  }

  public var body: some View {
    WindowReader(screen: screen) {
      ZStack {
        PageHost(screen.pages, width: screen.map.chrome.window.width) { page($0) }
          // VoiceOver stays in an open dialog.
          .accessibilityHidden(hasVoiceOver && screen.sheet.isOpen)
        SheetHost(screen) { dialog($0) }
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
