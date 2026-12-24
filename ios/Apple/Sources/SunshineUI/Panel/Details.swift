// The `Details` toggle and the details (INFO-9). They unfold below the footer (INFO-3, LOOK-4).
import SunshinePresentation
import SwiftUI

/// The toggle: its text and the arrow of its state.
struct DetailsToggle: View {
  let model: DetailsModel

  var body: some View {
    ElementButton(model.toggle)
  }
}

struct DetailsView: View {
  let model: DetailsModel

  var body: some View {
    // They are drawn until they have gone, and `details` is no element any more from the tap on.
    if model.share > 0 {
      Unfolding(share: model.share) {
        VStack(alignment: .leading, spacing: 0) {
          DetailRow(element: model.altitude)
          DetailRow(element: model.dayLength)
          DetailRow(element: model.azimuth)
          DetailRow(element: model.elevation)
          DetailRow(element: model.sunrise)
          DetailRow(element: model.sunset)
          DetailRow(element: model.civilDawn)
          DetailRow(element: model.civilDusk)
          ElementText(model.wholeDay)
            .padding(.vertical, CGFloat(Metrics.lineGap))
          DetailRow(element: model.timeZone)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .described(by: model.details)
      }
      .clipped()
      .accessibilityHidden(!model.details.isShown)
    }
  }
}

/// A label and its value: side by side, or the value below where one line has no room for both.
private struct DetailRow: View {
  let element: RowElement

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(alignment: .firstTextBaseline, spacing: CGFloat(Metrics.padding)) {
        label
        Spacer(minLength: 0)
        value
      }
      VStack(alignment: .leading, spacing: 0) {
        label
        value
      }
    }
    .padding(.vertical, CGFloat(Metrics.lineGap))
    .described(by: element)
  }

  private var label: some View {
    Text(element.label.text)
      .typeset(.body)
      .drawn(in: .secondary)
      .fixedSize(horizontal: false, vertical: true)
  }

  private var value: some View {
    Text(element.detail.text)
      .typeset(.body)
      .drawn(in: .plain)
      .fixedSize(horizontal: false, vertical: true)
  }
}

/// Shows the top part of its content, and takes only that part's height.
private struct Unfolding: Layout {
  let share: Double

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    guard let content = subviews.first else { return .zero }
    let whole = content.sizeThatFits(ProposedViewSize(width: proposal.width, height: nil))
    return CGSize(width: whole.width, height: whole.height * CGFloat(share))
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    guard let content = subviews.first else { return }
    content.place(
      at: CGPoint(x: bounds.minX, y: bounds.minY), anchor: .topLeading,
      proposal: ProposedViewSize(width: bounds.width, height: nil))
  }
}
