// The page `Offline maps` (REG-2). Skeleton: package 32 writes it.
import SunshinePresentation
import SwiftUI

struct OfflineMapsPage: View {
  let model: OfflineMapsPageModel

  var body: some View {
    ScrollView { ElementView(model.root) }
  }
}
