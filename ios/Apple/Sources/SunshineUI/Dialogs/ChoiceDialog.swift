// The single-choice dialog of a setting (CFG-1).
import SunshinePresentation
import SwiftUI

struct ChoiceDialog: View {
  let model: ChoiceDialogModel

  var body: some View {
    ElementGroup(model.root) {
      VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
        ElementText(model.title, .title)
        ElementGroup(model.options) {
          VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(model.options.rows.enumerated()), id: \.offset) { row in
              ElementOption(row.element, fillsWidth: true)
            }
          }
        }
        ElementButton(model.cancel, .edged)
          .frame(maxWidth: .infinity, alignment: .trailing)
      }
      .padding(CGFloat(Metrics.padding))
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}
