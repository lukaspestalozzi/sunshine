// The attribution card: the two lines of SRC-2 and the legend, its rows side by side where they fit
// (VIEW-13).
import SunshinePresentation
import SwiftUI

struct AttributionCard: View {
  let model: AttributionModel
  let place: ChromePlace

  var body: some View {
    ChromeCard(model.card, at: place) {
      ElementLinkLine(model.mapLine)
      ElementLinkLine(model.elevationLine)
      ElementGroup(model.legend) {
        ViewThatFits(in: .horizontal) {
          HStack(spacing: CGFloat(Metrics.padding)) { rows }
          VStack(alignment: .leading, spacing: CGFloat(Metrics.lineGap)) { rows }
        }
      }
    }
  }

  @ViewBuilder private var rows: some View {
    LegendRow(row: model.shade, swatch: model.shadeSwatch, text: model.shadeText, colour: Palette.shade)
    LegendRow(row: model.unknown, swatch: model.unknownSwatch, text: model.unknownText, colour: nil)
  }
}

private struct LegendRow: View {
  let row: Element
  let swatch: Element
  let text: Element
  /// nil: the pattern of unknown (LOOK-3).
  let colour: Colour?

  var body: some View {
    ElementGroup(row) {
      HStack(spacing: CGFloat(Metrics.symbolGap)) {
        ElementSwatch(element: swatch, colour: colour)
        ElementText(text, .small)
      }
    }
  }
}
