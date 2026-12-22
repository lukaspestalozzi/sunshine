// The information panel (INFO-3), the same in both layouts: the row of the chips stays in place, and
// what is below it scrolls when the panel gets less height than it takes. Where even the chips and a line
// have no room, at the largest text in a low window, the chips scroll with the rest (LOOK-5).
import SunshinePresentation
import SwiftUI

struct PanelView: View {
  let model: PanelModel
  /// Whether the chips scroll too.
  let scrollsWhole: Bool
  /// Is told how high the chips are.
  let chrome: ChromeModel
  @Environment(\.panelInset) private var inset
  @Environment(\.dynamicTypeSize) private var textSize

  var body: some View {
    parts
      .frame(maxWidth: .infinity, alignment: .leading)
      .floating()
      .described(by: model.panel)
  }

  @ViewBuilder private var parts: some View {
    if scrollsWhole {
      ScrollView(.vertical) {
        VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
          chips
          rest
        }
        .modifier(PanelPadding(inset: inset))
      }
    } else {
      VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
        chips
        ViewThatFits(in: .vertical) {
          rest
          ScrollView(.vertical) { rest }
        }
      }
      .modifier(PanelPadding(inset: inset))
    }
  }

  private var chips: some View {
    ChipsView(model: model.chips)
      .modifier(MeasuredChips(chrome: chrome, line: TypeStyle.heading.font(at: textSize).lineHeight))
  }

  private var rest: some View {
    VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
      // The badge stands before the headline, or above it where a line has no room for both.
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .center, spacing: CGFloat(Metrics.gap)) {
          BadgeView(model: model.badge)
          HeadlineView(model: model.headline)
        }
        VStack(alignment: .leading, spacing: CGFloat(Metrics.lineGap)) {
          BadgeView(model: model.badge)
          HeadlineView(model: model.headline)
        }
      }
      TapeRepresentable(model: model.tape)
      HStack(spacing: CGFloat(Metrics.gap)) {
        DetailsToggle(model: model.details)
        Spacer(minLength: 0)
        StripFooter(model: model.strip)
      }
      DetailsView(model: model.details)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// Around what the panel shows. `inset`: what lies under the safe area where the panel is docked.
private struct PanelPadding: ViewModifier {
  let inset: CGFloat

  func body(content: Content) -> some View {
    content
      .padding(CGFloat(Metrics.panelPadding))
      .padding(.bottom, inset)
      .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// Tells the layout how high the chips and a line of the headline are.
private struct MeasuredChips: ViewModifier {
  let chrome: ChromeModel
  let line: CGFloat

  /// Also another height of the line alone is told.
  private struct Heights: Equatable, Sendable {
    var chips: CGFloat
    var line: CGFloat
  }

  func body(content: Content) -> some View {
    content
      .onGeometryChange(for: Heights.self) { [line] proxy in
        Heights(chips: proxy.size.height, line: line)
      } action: { heights in
        chrome.measuredChips(Double(heights.chips), line: Double(heights.line))
      }
  }
}
