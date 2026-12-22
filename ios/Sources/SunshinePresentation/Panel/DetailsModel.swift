// The `Details` toggle and the details (INFO-1, INFO-3, INFO-9, INFO-11).
import Observation
import SunshineCore
import SunshineState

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
  /// How much of the details is drawn: 1 when they are expanded, 0 when they are collapsed, between the
  /// two while they come or go (LOOK-4).
  public private(set) var share: Double

  @ObservationIgnored private let app: AppState
  @ObservationIgnored private let motion: Motion
  /// The sun's events of one day at one place, kept while only the time changes.
  @ObservationIgnored private var events: (day: Day, place: LatLon, sun: SunEvents)?

  public init(_ app: AppState) {
    self.app = app
    motion = Motion(app.platform, label: "details")
    let isExpanded = app.settings.values.detailsExpanded
    share = isExpanded ? 1 : 0
    wholeDay.isShown = false
    details = Element(
      .details, .group,
      children: [
        altitude, dayLength, azimuth, elevation, sunrise, sunset, civilDawn, civilDusk, wholeDay, timeZone,
      ])
    details.isShown = isExpanded
    say(isExpanded)
    toggle.onActivate = { [weak self] in self?.turn() }
    update()
    app.selection.onChange { [weak self] in self?.update() }
    app.camera.onMove { [weak self] _ in self?.update() }
    app.point.observe { [weak self] in self?.update() }
    app.router.onShutDown { [motion] in motion.stop() }
  }

  /// A tap on the toggle: the state is another one at once, and the panel moves to it.
  private func turn() {
    let isExpanded = !details.isShown
    app.settings.set(.detailsExpanded, isExpanded)
    details.isShown = isExpanded
    say(isExpanded)
    update()
    motion.move(from: share, to: isExpanded ? 1 : 0, { [weak self] in self?.share = $0 })
  }

  /// The toggle's name is fixed (LOOK-5): its symbol and its value say the state.
  private func say(_ isExpanded: Bool) {
    toggle.symbol = isExpanded ? "expand_less" : "expand_more"
    toggle.value = isExpanded ? "Expanded" : "Collapsed"
  }

  /// Everything for the crosshair and the selected time, whatever the terrain (SKY-3). Collapsed details
  /// cost nothing: they are written when they expand.
  private func update() {
    guard details.isShown else { return }
    let selection = app.selection
    let place = app.camera.camera.centre
    altitude.detail.show(altitudeText(app.point.altitude))

    let sun = app.sun
    azimuth.detail.show(azimuthText(sun.azimuth))
    elevation.detail.show(elevationText(apparentElevation(geometric: sun.geometricElevation)))

    let events = events(of: selection.day, at: place)
    dayLength.detail.show(dayLengthText(events.dayLengthSeconds))
    for (row, time) in [
      (sunrise, events.sunrise), (sunset, events.sunset), (civilDawn, events.civilDawn), (civilDusk, events.civilDusk),
    ] {
      row.detail.show(
        time.map {
          timeText($0, in: selection.zone, offsetIfDiffersFrom: selection.selected, alwaysOffset: false)
        } ?? "none this day")
    }
    let hasNeither = events.sunrise == nil && events.sunset == nil
    if hasNeither {
      wholeDay.show("Sun \(events.dayLengthSeconds > 0 ? "above" : "below") the horizon all day")
    }
    if wholeDay.isShown != hasNeither { wholeDay.isShown = hasNeither }
    timeZone.detail.show(selection.zone.id)
  }

  private func events(of day: Day, at place: LatLon) -> SunEvents {
    if let events, events.day == day, events.place == place { return events.sun }
    let sun = sunEvents(of: day, place)
    events = (day, place, sun)
    return sun
  }
}

extension AppState {
  /// Where the sun stands at the crosshair at the selected time: computed, or as a scenario states it
  /// (STEPS 4.3, step 202). The details and the sun line show the same one.
  var sun: SunPosition {
    if let stated = platform.hook?.overrides.sun {
      return SunPosition(azimuth: stated.azimuth, geometricElevation: stated.geometricElevation)
    }
    return sunPosition(at: selection.selected, camera.camera.centre)
  }
}

// MARK: The values' texts (INFO-1, INFO-9)

func altitudeText(_ altitude: Loadable<Double>) -> String {
  switch altitude {
  case .loading: "…"
  case .known(let metres): "\(Int(metres.rounded())) m"
  case .unknown: "unknown"
  }
}

/// `8 h 33 min`, to the nearest minute.
func dayLengthText(_ seconds: Double) -> String {
  let minutes = Int((seconds / 60).rounded())
  return "\(minutes / 60) h \(minutes % 60) min"
}

/// `127° SE`: whole degrees, 360 shown as 0, and the nearest of the eight directions.
func azimuthText(_ degrees: Double) -> String {
  let directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
  let eighth = Int(((degrees + 22.5) / 45).rounded(.down)) % 8
  return "\(Int(degrees.rounded()) % 360)° \(directions[eighth])"
}

/// `23.4°`: one decimal, a minus sign below 0, and no `-0.0`.
func elevationText(_ degrees: Double) -> String {
  let tenths = Int((degrees * 10).rounded())
  return "\(tenths < 0 ? "-" : "")\(abs(tenths) / 10).\(abs(tenths) % 10)°"
}
