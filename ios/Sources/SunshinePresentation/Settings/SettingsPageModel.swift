// The page `Settings` with About (CFG-1 to CFG-4, REG-2). It shows what the store holds: a tap changes
// the store, and the store tells the page.
import Observation
import SunshineState

@MainActor @Observable public final class SettingsPageModel {
  public let root: Element
  public let back: Element
  public let title = Element(.settingsTitle, .heading, text: "Settings")
  public let offlineMaps = RowElement(
    .settingsOfflineMaps, .button, label: "Offline maps", detail: "Download areas to use without a connection")

  public let display = Element(.settingsSectionDisplay, .heading, text: "Display")
  public let coordinates = RowElement(.settingCoordinates, .button, label: "Coordinates")
  public let keepScreenOn = Element(.settingKeepScreenOn, .toggle, text: "Keep screen on")

  public let map = Element(.settingsSectionMap, .heading, text: "Map")
  public let startAt = RowElement(.settingStartAt, .button, label: "Start at")
  public let startAtNote = Element(
    .settingStartAtNote, .text, text: "Location access is off: the map opens at the last view.")
  public let opacity = SliderElement(
    .settingOverlayOpacity, name: "Overlay opacity", stops: opacities.map { "\($0) %" })
  public let opacityValue = Element(.settingOverlayOpacityValue, .text)

  public let calculation = Element(.settingsSectionCalculation, .heading, text: "Calculation")
  public let shadeResolution = RowElement(.settingShadeResolution, .button, label: "Shade resolution")
  public let customResolution = RowElement(.settingCustomResolution, .button, label: "Custom resolution")

  public let storage = Element(.settingsSectionStorage, .heading, text: "Storage")
  public let browsedLimit = RowElement(.settingBrowsedLimit, .button, label: "Browsed tiles limit")
  public let clearBrowsed = Element(.clearBrowsedButton, .button, text: "Clear browsed tiles")
  public let clearBrowsedMessage = Element(.clearBrowsedMessage, .text)
  public let reuseSearches = RowElement(.settingReuseSearches, .button, label: "Reuse searches for")
  public let clearSaved = Element(.clearSavedButton, .button, text: "Clear saved places")
  public let clearSavedMessage = Element(.clearSavedMessage, .text)

  public let debug = Element(.settingsSectionDebug, .heading, text: "Debug")
  public let timings = Element(.debugSwitchTimings, .toggle, text: "Timings")
  public let tiles = Element(.debugSwitchTiles, .toggle, text: "Tiles")
  public let dayState = Element(.debugSwitchDayState, .toggle, text: "Day state")
  public let agreement = Element(.debugSwitchAgreement, .toggle, text: "Agreement check")

  public let about = Element(.settingsSectionAbout, .heading, text: "About")
  public let version = Element(.aboutVersion, .text, text: "\(Identity.name) \(Identity.version)")
  /// The licence and the three attributions: each line is one link, to its first address (CFG-3).
  public let licence: Element
  public let mapAttribution: Element
  public let elevationAttribution: Element
  public let searchAttribution: Element
  public let icons = Element(.aboutIcons, .text, text: "Icons: Material Symbols (Apache License 2.0)")
  public let font = Element(
    .aboutFont, .text, text: "Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)")
  public let licences = Element(.aboutOpenSourceLicences, .button, text: "Open-source licences")

  @ObservationIgnored private let app: AppState
  /// What the last clearing said, until the page opens again.
  @ObservationIgnored private var browsedResult: String?
  @ObservationIgnored private var isWatching = false

  public init(_ app: AppState) {
    self.app = app
    back = app.backButton(.settingsBack)
    licence = app.lineAsLink(
      .aboutLicence,
      AttributionLine(
        text: "Licence: Apache-2.0", links: [("Apache-2.0", "https://www.apache.org/licenses/LICENSE-2.0")]))
    mapAttribution = app.lineAsLink(.aboutMapAttribution, .map)
    elevationAttribution = app.lineAsLink(.aboutElevationAttribution, .elevation)
    searchAttribution = app.lineAsLink(.aboutSearchAttribution, .search)
    root = Element(.settingsPage, .page)
    root.children = [
      back, title, offlineMaps,
      display, coordinates, keepScreenOn,
      map, startAt, startAtNote, opacity, opacityValue,
      calculation, shadeResolution, customResolution,
      storage, browsedLimit, clearBrowsed, clearBrowsedMessage, reuseSearches, clearSaved, clearSavedMessage,
      debug, timings, tiles, dayState, agreement,
      about, version, licence, mapAttribution, elevationAttribution, searchAttribution, icons, font, licences,
    ]
    for message in [clearBrowsedMessage, clearSavedMessage] { message.isAnnounced = true }

    for (element, name) in choices {
      element.onActivate = { [app] in app.router.present(.choice(name)) }
    }
    for (element, key) in switches {
      element.onActivate = { [app] in app.settings.set(key, !app.settings.values[keyPath: key.path]) }
    }
    // Each stop takes effect at once, also one that a screen reader sets without letting go.
    opacity.onMove = { [app] stop, _ in app.settings.set(.overlayOpacityPercent, Self.opacities[stop]) }
    offlineMaps.onActivate = { [app] in app.router.open(.offlineMaps) }
    customResolution.onActivate = { [app] in app.router.open(.customResolution) }
    licences.onActivate = { [app] in app.router.present(.licences) }
    clearBrowsed.onActivate = { [weak self] in self?.clearBrowsedTiles() }
    clearSaved.onActivate = { [weak self] in self?.clearSavedPlaces() }

    app.settings.observe { [weak self] in self?.show() }
    app.router.onPage { [weak self] in
      if $0 == .settings { self?.opened() }
    }
    opened()
  }

  private static let opacities = Array(stride(from: 20, through: 90, by: 10))

  private var switches: [(Element, SettingKey<Bool>)] {
    [
      (keepScreenOn, .keepScreenOn), (timings, .debugTimings), (tiles, .debugTiles), (dayState, .debugDayState),
      (agreement, .debugAgreement),
    ]
  }

  /// The row that opens the choice of a setting.
  func row(of name: SettingName) -> Element? { choices.first { $0.1 == name }?.0 }

  private var choices: [(RowElement, SettingName)] {
    [
      (coordinates, .coordinates), (startAt, .startAt), (shadeResolution, .shadeResolution),
      (browsedLimit, .browsedLimit), (reuseSearches, .reuseSearches),
    ]
  }

  /// The page opens: what an earlier clearing said is gone.
  private func opened() {
    browsedResult = nil
    say(nil, in: clearSavedMessage)
    show()
  }

  /// Shows every value as it is now.
  private func show() {
    let values = app.settings.values
    for (element, name) in choices { element.detail.text = SettingChoice(name, app.settings).value }
    for (element, key) in switches { element.isOn = values[keyPath: key.path] }
    opacity.index = Self.opacities.firstIndex(of: values.overlayOpacityPercent) ?? 0
    opacityValue.text = opacity.stops[opacity.index]
    customResolution.isShown = values.shadeResolution == .custom
    customResolution.detail.text = "\(Int(values.custom.cellPt.rounded())) pt, \(values.custom.stepMinutes) min"
    showState()
  }

  /// What the location and the downloads say; it also changes while the page is open.
  private func showState() {
    watch()
    startAtNote.isShown = app.settings.values.startAt == .myLocation && app.location.isAccessMissing
    let isDownloading = app.regions.isDownloading
    clearBrowsed.isEnabled = !isDownloading
    say(isDownloading ? "Not available while a region is downloading" : browsedResult, in: clearBrowsedMessage)
  }

  /// Calls `showState` after the next change of what it reads.
  private func watch() {
    guard !isWatching else { return }
    isWatching = true
    withObservationTracking {
      _ = (app.location.isAccessMissing, app.regions.isDownloading)
    } onChange: { [weak self, tasks = app.platform.tasks] in
      // This comes just before the change.
      tasks.main("settings page") {
        self?.isWatching = false
        self?.showState()
      }
    }
  }

  private func clearBrowsedTiles() {
    browsedResult = nil
    showState()
    app.regions.clearBrowsed { [weak self] isDone in
      self?.browsedResult = isDone ? "Browsed tiles cleared" : "Browsed tiles could not be cleared"
      self?.showState()
    }
  }

  private func clearSavedPlaces() {
    // The same answer again is a new message: it is read out again.
    say(nil, in: clearSavedMessage)
    app.search.clearSaved { [weak self] isDone in
      guard let self else { return }
      say(isDone ? "Saved places cleared" : "Saved places could not be cleared. Try again.", in: clearSavedMessage)
    }
  }

  private func say(_ text: String?, in message: Element) {
    message.text = text ?? ""
    message.isShown = text != nil
  }
}

extension AppState {
  /// A line of About that is one link, to the first of its addresses.
  fileprivate func lineAsLink(_ id: TestID, _ line: AttributionLine) -> Element {
    let element = Element(id, .link, text: line.text)
    element.onActivate = { [platform] in
      if let link = line.links.first { platform.system.open(link.address) }
    }
    return element
  }
}
