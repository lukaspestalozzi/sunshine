// The page `Custom resolution` (OVL-9). Skeleton: package 23 writes it.
import SunshinePresentation
import SwiftUI

struct CustomResolutionPage: View {
  let model: CustomResolutionPageModel

  var body: some View {
    ScrollView { ElementView(model.root) }
  }
}
