// The page `Custom resolution` (OVL-9). Skeleton: package 23 writes it.
import SunshinePresentation
import SwiftUI

struct CustomResolutionPage: View {
  let model: CustomResolutionPageModel

  var body: some View {
    ElementPage(model.root) {
      ScrollView {
        VStack(alignment: .leading, spacing: 0) { ElementViews(elements: model.root.children) }
      }
    }
  }
}
