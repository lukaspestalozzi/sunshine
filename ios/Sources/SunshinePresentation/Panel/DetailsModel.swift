// The `Details` toggle and the details (INFO-1, INFO-3, INFO-9). Stub: package 24 writes the body.
import Observation

@MainActor @Observable public final class DetailsModel {
  public let toggle = Element(
    .detailsToggle, .button, text: "Details", name: "Show details", symbol: "expand_more")
  public let details: Element
  public let altitude = RowElement(.detailsAltitude, .text, label: "Altitude", detail: "…")
  public let dayLength = RowElement(.detailsDayLength, .text, label: "Day length")
  public let azimuth = RowElement(.detailsAzimuth, .text, label: "Azimuth")
  public let elevation = RowElement(.detailsElevation, .text, label: "Elevation")
  public let sunrise = RowElement(.detailsSunrise, .text, label: "Sunrise")
  public let sunset = RowElement(.detailsSunset, .text, label: "Sunset")
  public let civilDawn = RowElement(.detailsCivilDawn, .text, label: "Civil dawn")
  public let civilDusk = RowElement(.detailsCivilDusk, .text, label: "Civil dusk")
  public let wholeDay = Element(.detailsWholeDay, .text)
  public let timeZone = RowElement(.detailsTimeZone, .text, label: "Time zone")

  public init(_ app: AppState) {
    wholeDay.isShown = false
    details = Element(
      .details, .group,
      children: [
        altitude, dayLength, azimuth, elevation, sunrise, sunset, civilDawn, civilDusk, wholeDay, timeZone,
      ])
    details.isShown = app.settings.values.detailsExpanded
    toggle.onActivate = { [app, details] in
      details.isShown.toggle()
      app.settings.set(.detailsExpanded, details.isShown)
    }
  }
}
