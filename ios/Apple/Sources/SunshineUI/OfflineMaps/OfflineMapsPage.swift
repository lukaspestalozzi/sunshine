// The page `Offline maps` (REG-2). Skeleton: package 32 writes it.
import SunshinePresentation
import SwiftUI

struct OfflineMapsPage: View {
  let model: OfflineMapsPageModel

  var body: some View {
    ElementPage(model.root) {
      ScrollView {
        VStack(alignment: .leading, spacing: 0) { ElementViews(elements: model.root.children) }
      }
    }
  }
}
