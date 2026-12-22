// The single-choice dialog of a setting (CFG-1). Skeleton: package 23 writes it.
import SunshinePresentation
import SwiftUI

struct ChoiceDialog: View {
  let model: ChoiceDialogModel

  var body: some View {
    ElementView(model.root)
  }
}
