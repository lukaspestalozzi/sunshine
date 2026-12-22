// The page `Settings` with About (CFG-1 to CFG-4, REG-2). Stub: package 23 writes the body.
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
    .settingOverlayOpacity, name: "Overlay opacity", stops: (2...9).map { "\($0 * 10) %" }, index: 4)
  public let opacityValue = Element(.settingOverlayOpacityValue, .text, text: "60 %")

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
  public let licence: LinkLineElement
  public let mapAttribution: LinkLineElement
  public let elevationAttribution: LinkLineElement
  public let searchAttribution: LinkLineElement
  public let icons = Element(.aboutIcons, .text, text: "Icons: Material Symbols (Apache License 2.0)")
  public let font = Element(
    .aboutFont, .text, text: "Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)")
  public let licences = Element(.aboutOpenSourceLicences, .button, text: "Open-source licences")

  @ObservationIgnored private let app: AppState

  public init(_ app: AppState) {
    self.app = app
    back = app.backButton(.settingsBack)
    licence = app.linkLine(
      .aboutLicence,
      AttributionLine(
        text: "Licence: Apache-2.0", links: [("Apache-2.0", "https://www.apache.org/licenses/LICENSE-2.0")]))
    mapAttribution = app.linkLine(.aboutMapAttribution, .map)
    elevationAttribution = app.linkLine(.aboutElevationAttribution, .elevation)
    searchAttribution = app.linkLine(.aboutSearchAttribution, .search)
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

    startAtNote.isShown = false
    customResolution.isShown = app.settings.values.shadeResolution == .custom
    for message in [clearBrowsedMessage, clearSavedMessage] {
      message.isShown = false
      message.isAnnounced = true
    }
    for (element, key) in switches {
      element.isOn = app.settings.values[keyPath: key.path]
      element.onActivate = { [app, weak element] in
        guard let element else { return }
        let on = !(element.isOn ?? false)
        element.isOn = on
        app.settings.set(key, on)
      }
    }
    for (element, setting) in choices {
      element.onActivate = { [app] in app.router.present(.choice(setting)) }
    }
    offlineMaps.onActivate = { [app] in app.router.open(.offlineMaps) }
    customResolution.onActivate = { [app] in app.router.open(.customResolution) }
    licences.onActivate = { [app] in app.router.present(.licences) }
  }

  private var switches: [(Element, SettingKey<Bool>)] {
    [
      (keepScreenOn, .keepScreenOn), (timings, .debugTimings), (tiles, .debugTiles), (dayState, .debugDayState),
      (agreement, .debugAgreement),
    ]
  }

  private var choices: [(Element, SettingName)] {
    [
      (coordinates, .coordinates), (startAt, .startAt), (shadeResolution, .shadeResolution),
      (browsedLimit, .browsedLimit), (reuseSearches, .reuseSearches),
    ]
  }
}
