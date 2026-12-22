// The date chip, the time chip and `Now` (INFO-4). Skeleton: package 24 writes it.
import SunshinePresentation
import SwiftUI

struct ChipsView: View {
  let model: ChipsModel

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ElementView(model.date)
      ElementView(model.time)
      ElementView(model.now)
    }
  }
}
