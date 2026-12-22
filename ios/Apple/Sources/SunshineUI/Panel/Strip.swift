// The progress of the strip in the footer; the strip itself is drawn in the tape (INFO-6).
import SunshinePresentation
import SwiftUI

struct StripFooter: View {
  let model: StripModel

  var body: some View {
    ElementText(model.progress, .tiny)
  }
}
