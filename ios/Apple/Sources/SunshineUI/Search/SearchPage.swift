// The page `Search` (FIND-1). Skeleton: package 25 writes it.
import SunshinePresentation
import SwiftUI

struct SearchPage: View {
  let model: SearchPageModel

  var body: some View {
    ElementPage(model.root) {
      ScrollView {
        VStack(alignment: .leading, spacing: 0) { ElementViews(elements: model.root.children) }
      }
    }
  }
}
