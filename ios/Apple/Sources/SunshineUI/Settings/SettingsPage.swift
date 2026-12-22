// The page `Settings` (CFG-1). Skeleton: package 23 writes it.
import SunshinePresentation
import SwiftUI

struct SettingsPage: View {
  let model: SettingsPageModel

  var body: some View {
    ScrollView { ElementView(model.root) }
  }
}
