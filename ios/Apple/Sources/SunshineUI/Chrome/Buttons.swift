// The search pill, the Settings button and the attribution button (VIEW-10). Skeleton: package 26 writes it.
import SunshinePresentation
import SwiftUI

struct ButtonsView: View {
  let model: ButtonsModel

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ElementView(model.pill)
      ElementView(model.settings)
      ElementView(model.attribution)
    }
  }
}
