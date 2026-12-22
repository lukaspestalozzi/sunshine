// The page `Search` (FIND-1, FIND-3, FIND-4, FIND-8): the field in the top bar, and under it the
// notice line and the list, which scroll together: at the largest text a low window has no room for the
// line beside the list (LOOK-5).
import SunshinePresentation
import SwiftUI

struct SearchPage: View {
  let model: SearchPageModel

  var body: some View {
    ElementPage(model.root) {
      VStack(alignment: .leading, spacing: 0) {
        bar
        ScrollView {
          VStack(alignment: .leading, spacing: 0) {
            SearchLine(model.notice)
            SearchLine(model.noneFound)
            heading
            entries
            attribution
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.bottom, CGFloat(Metrics.padding))
        }
      }
    }
  }

  private var bar: some View {
    HStack(spacing: CGFloat(Metrics.gap)) {
      ElementButton(model.back)
      HStack(spacing: 0) {
        ElementField(model.field)
          .frame(maxWidth: .infinity)
          .padding(.leading, CGFloat(Metrics.padding))
        ElementButton(model.clear)
      }
      .floating()
    }
    .padding(.horizontal, CGFloat(Metrics.gap))
    .padding(.vertical, CGFloat(Metrics.lineGap))
  }

  private var heading: some View {
    ElementText(model.recentHeading, .label, in: .secondary)
      .padding(.horizontal, CGFloat(Metrics.padding))
      .padding(.vertical, model.recentHeading.isShown ? CGFloat(Metrics.smallPadding) : 0)
  }

  private var entries: some View {
    ElementGroup(model.results) {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(model.results.rows) { row in
          SearchEntryRow(row: row)
        }
      }
    }
  }

  private var attribution: some View {
    ElementLinkLine(model.attribution)
      .padding(.horizontal, CGFloat(Metrics.padding))
      .padding(.vertical, model.attribution.isShown ? CGFloat(Metrics.smallPadding) : 0)
  }
}

/// The notice line, or `No places found`.
private struct SearchLine: View {
  let element: Element

  init(_ element: Element) {
    self.element = element
  }

  var body: some View {
    ElementText(element, .body, in: .secondary)
      .padding(.horizontal, CGFloat(Metrics.padding))
      .padding(.vertical, element.isShown ? CGFloat(Metrics.smallPadding) : 0)
  }
}

/// An entry: the title over its second line, and the distance at the right.
private struct SearchEntryRow: View {
  let row: SearchRow

  var body: some View {
    ElementPartsButton(row) {
      HStack(spacing: CGFloat(Metrics.padding)) {
        VStack(alignment: .leading, spacing: CGFloat(Metrics.lineGap)) {
          ElementText(row.title)
          ElementText(row.line, .small, in: .secondary)
        }
        Spacer(minLength: 0)
        ElementText(row.distance, .small, in: .secondary)
      }
    }
  }
}
