// The `Details` toggle and the details (INFO-9). Skeleton: package 24 writes it.
import SunshinePresentation
import SwiftUI

struct DetailsView: View {
  let model: DetailsModel

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ElementView(model.toggle)
      ElementView(model.details)
    }
  }
}
