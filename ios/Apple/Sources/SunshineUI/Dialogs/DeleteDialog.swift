// The confirmation of a region's deletion (REG-6).
import SunshinePresentation
import SwiftUI

struct DeleteDialog: View {
  let model: DeleteDialogModel

  var body: some View {
    ElementGroup(model.root) {
      VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
        ElementText(model.question)
        DialogButtons(cancel: model.cancel, confirm: model.confirm, look: .destructive)
      }
      .padding(CGFloat(Metrics.padding))
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}
