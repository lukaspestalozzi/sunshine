// The information panel (INFO-3). Stub: package 24 writes the body.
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
    panel = Element(
      .sunPanel, .group,
      children: [
        chips.date, chips.time, chips.now, badge.badge, headline.headline, tape.tape, details.toggle, strip.progress,
        details.details,
      ])
  }
}
