// The single-choice dialog of a setting (CFG-1).
import SunshinePresentation
import SwiftUI

struct ChoiceDialog: View {
  let model: ChoiceDialogModel

  var body: some View {
    DialogBody(root: model.root) {
      ElementText(model.title, .title)
      ElementGroup(model.options) {
        VStack(alignment: .leading, spacing: 0) {
          ForEach(Array(model.options.rows.enumerated()), id: \.offset) { row in
            ElementOption(row.element, fillsWidth: true)
          }
        }
      }
    } buttons: {
      ElementButton(model.cancel, .edged)
    }
  }
}
