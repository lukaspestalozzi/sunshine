// The information panel (INFO-3): the row of the chips stays in place, everything below it scrolls when
// the panel gets less room than it takes. Where it has too little even for them, they scroll too (I38).
import Observation

@MainActor @Observable public final class PanelModel {
  public let panel: Element
  public let chips: ChipsModel
  public let badge: BadgeModel
  public let headline: HeadlineModel
  public let tape: TapeModel
  public let strip: StripModel
  public let details: DetailsModel

  public init(_ app: AppState) {
    chips = ChipsModel(app)
    badge = BadgeModel(app)
    headline = HeadlineModel(app)
    strip = StripModel(app)
    tape = TapeModel(app, strip: strip)
    details = DetailsModel(app)
    // In reading order (LOOK-5); the name is overview decision 14's.
    panel = Element(
      .sunPanel, .group, name: "Sun information",
      children: [
        chips.date, chips.time, chips.now, badge.badge, headline.headline, tape.tape, details.toggle, strip.progress,
        details.details,
      ])
  }
}
