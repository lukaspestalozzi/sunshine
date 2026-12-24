// The confirmation of a region's deletion (REG-6).
import SunshinePresentation
import SwiftUI

struct DeleteDialog: View {
  let model: DeleteDialogModel

  var body: some View {
    DialogBody(root: model.root) {
      ElementText(model.question)
    } buttons: {
      DialogButtons(cancel: model.cancel, confirm: model.confirm, look: .destructive)
    }
  }
}
