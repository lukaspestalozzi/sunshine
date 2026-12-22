// The whole screen: the page in front and its dialog (design D4.7). Skeleton: package 18 gives it
// the page host, the sheets and their motions.
import SunshinePresentation
import SwiftUI

public struct RootView: View {
  private let screen: ScreenModel

  public init(screen: ScreenModel) {
    self.screen = screen
  }

  public var body: some View {
    WindowReader(screen: screen) {
      ZStack {
        Color.white
        page
        if let dialog = screen.dialog {
          Color.black.opacity(0.4)
          self.dialog(dialog)
            .padding(16)
            .background(Color.white)
        }
      }
    }
  }

  @ViewBuilder private var page: some View {
    switch screen.page {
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
