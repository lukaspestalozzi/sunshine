// The page `Settings` (CFG-1). Skeleton: package 23 writes it.
import SunshinePresentation
import SwiftUI

struct SettingsPage: View {
  let model: SettingsPageModel

  var body: some View {
    ElementPage(model.root) {
      ScrollView {
        VStack(alignment: .leading, spacing: 0) { ElementViews(elements: model.root.children) }
      }
    }
  }
}
