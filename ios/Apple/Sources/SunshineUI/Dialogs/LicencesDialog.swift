// The notices of the bundled works (CFG-3): they scroll between the title and `Close`.
import SunshinePresentation
import SwiftUI

struct LicencesDialog: View {
  let model: LicencesDialogModel

  var body: some View {
    ElementGroup(model.root) {
      VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
        ElementText(model.title, .title)
        ScrollView {
          ElementGroup(model.works) {
            LazyVStack(alignment: .leading, spacing: CGFloat(2 * Metrics.padding)) {
              ForEach(Array(model.works.rows.enumerated()), id: \.offset) { work in
                WorkView(work: work.element)
              }
            }
          }
        }
        // The least height that the sheet host reckons with; the dialog takes all that there is.
        .frame(minHeight: 0, idealHeight: 160, maxHeight: .infinity)
        ElementButton(model.close, .edged)
          .frame(maxWidth: .infinity, alignment: .trailing)
      }
      .padding(CGFloat(Metrics.padding))
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

/// A work: its name, its licence, its address and the paragraphs of its notice.
private struct WorkView: View {
  let work: Element

  var body: some View {
    ElementGroup(work) {
      VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
        ForEach(Array(work.children.enumerated()), id: \.offset) { part in
          if let line = part.element as? LinkLineElement {
            ElementLinkLine(line)
          } else {
            ElementText(part.element, part.element.role == .heading ? .heading : .small)
          }
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}
