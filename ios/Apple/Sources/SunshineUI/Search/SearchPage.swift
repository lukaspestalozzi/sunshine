// The page `Search` (FIND-1). Skeleton: package 25 writes it.
import SunshinePresentation
import SwiftUI

struct SearchPage: View {
  let model: SearchPageModel

  var body: some View {
    ScrollView { ElementView(model.root) }
  }
}
