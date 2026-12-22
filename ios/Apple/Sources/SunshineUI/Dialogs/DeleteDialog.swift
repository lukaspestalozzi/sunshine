// The confirmation of a region's deletion (REG-6).
import SunshinePresentation
import SwiftUI

struct DeleteDialog: View {
  let model: DeleteDialogModel

  var body: some View {
    ElementGroup(model.root) {
      VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
        ElementText(model.question)
        HStack(spacing: CGFloat(Metrics.gap)) {
          Spacer(minLength: 0)
          ElementButton(model.cancel, .edged)
          ElementButton(model.confirm, .destructive)
        }
      }
      .padding(CGFloat(Metrics.padding))
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}
