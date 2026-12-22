// Every test id, written once (STEPS 10.2, LOOK-6). A test compares the catalogue with STEPS.md's;
// scenarios use no other id. The boundary check keeps the texts of ids out of every other file.

/// The identifier of an element for tests: on iOS its accessibility identifier.
public struct TestID: Hashable, Sendable, CustomStringConvertible {
  public let raw: String

  public init(_ raw: String) {
    self.raw = raw
  }

  /// For a part of an element that has no id of its own, such as the label in a row. The view gives
  /// it no identifier.
  public static let unnamed = TestID("")

  public var isUnnamed: Bool { raw.isEmpty }
  public var description: String { raw }
}

extension TestID {
  // Map screen (VIEW-1)
  public static let mapScreen = TestID("map-screen")
  public static let map = TestID("map")
  public static let overlayLayer = TestID("overlay-layer")
  public static let crosshair = TestID("crosshair")
  public static let sunLine = TestID("sun-line")
  public static let sunSymbol = TestID("sun-symbol")
  public static let positionDot = TestID("position-dot")
  public static let positionAccuracy = TestID("position-accuracy")
  public static let coordinatesLabel = TestID("coordinates-label")
  public static let coordinatesText = TestID("coordinates-text")
  public static let settingsButton = TestID("settings-button")
  public static let locationButton = TestID("location-button")
  public static let attributionButton = TestID("attribution-button")
  public static let overlayToggle = TestID("overlay-toggle")
  public static let overlayOptionOff = TestID("overlay-option-off")
  public static let overlayOptionSunShade = TestID("overlay-option-sun-shade")
  public static let overlayStatusCard = TestID("overlay-status-card")
  public static let overlayNotice = TestID("overlay-notice")
  public static let overlayLegend = TestID("overlay-legend")
  public static let legendShade = TestID("legend-shade")
  public static let legendShadeSwatch = TestID("legend-shade-swatch")
  public static let legendUnknown = TestID("legend-unknown")
  public static let legendUnknownSwatch = TestID("legend-unknown-swatch")
  public static let offlineNotice = TestID("offline-notice")
  public static let firstRunHint = TestID("first-run-hint")
  public static let firstRunHintText = TestID("first-run-hint-text")
  public static let firstRunHintGotIt = TestID("first-run-hint-got-it")
  public static let attribution = TestID("attribution")
  public static let attributionMap = TestID("attribution-map")
  public static let attributionElevation = TestID("attribution-elevation")
  public static let debugBox = TestID("debug-box")
  public static let locationNotice = TestID("location-notice")
  public static let locationNoticeAction = TestID("location-notice-action")
  public static let sunPanel = TestID("sun-panel")
  public static let dateButton = TestID("date-button")
  public static let selectedTime = TestID("selected-time")
  public static let nowButton = TestID("now-button")
  public static let sunState = TestID("sun-state")
  public static let sunshineHeadline = TestID("sunshine-headline")
  public static let timeTape = TestID("time-tape")
  public static let timeTapeStrip = TestID("time-tape-strip")
  public static let timeTapeNeedle = TestID("time-tape-needle")
  public static let tapeProgress = TestID("tape-progress")
  public static let detailsToggle = TestID("details-toggle")
  public static let details = TestID("details")
  public static let detailsAltitude = TestID("details-altitude")
  public static let detailsDayLength = TestID("details-day-length")
  public static let detailsAzimuth = TestID("details-azimuth")
  public static let detailsElevation = TestID("details-elevation")
  public static let detailsSunrise = TestID("details-sunrise")
  public static let detailsSunset = TestID("details-sunset")
  public static let detailsCivilDawn = TestID("details-civil-dawn")
  public static let detailsCivilDusk = TestID("details-civil-dusk")
  public static let detailsWholeDay = TestID("details-whole-day")
  public static let detailsTimeZone = TestID("details-time-zone")
  public static let dateDialog = TestID("date-dialog")
  public static let dateDialogOk = TestID("date-dialog-ok")
  public static let dateDialogCancel = TestID("date-dialog-cancel")
  public static let timeDialog = TestID("time-dialog")
  public static let timeDialogOk = TestID("time-dialog-ok")
  public static let timeDialogCancel = TestID("time-dialog-cancel")

  // `Settings` page (CFG-1)
  public static let settingsPage = TestID("settings-page")
  public static let settingsBack = TestID("settings-back")
  public static let settingsTitle = TestID("settings-title")
  public static let settingsOfflineMaps = TestID("settings-offline-maps")
  public static let settingsSectionDisplay = TestID("settings-section-display")
  public static let settingsSectionMap = TestID("settings-section-map")
  public static let settingsSectionCalculation = TestID("settings-section-calculation")
  public static let settingsSectionStorage = TestID("settings-section-storage")
  public static let settingsSectionDebug = TestID("settings-section-debug")
  public static let settingsSectionAbout = TestID("settings-section-about")
  public static let settingCoordinates = TestID("setting-coordinates")
  public static let settingKeepScreenOn = TestID("setting-keep-screen-on")
  public static let settingStartAt = TestID("setting-start-at")
  public static let settingStartAtNote = TestID("setting-start-at-note")
  public static let settingOverlayOpacity = TestID("setting-overlay-opacity")
  public static let settingOverlayOpacityValue = TestID("setting-overlay-opacity-value")
  public static let settingShadeResolution = TestID("setting-shade-resolution")
  public static let settingCustomResolution = TestID("setting-custom-resolution")
  public static let settingBrowsedLimit = TestID("setting-browsed-limit")
  public static let clearBrowsedButton = TestID("clear-browsed-button")
  public static let clearBrowsedMessage = TestID("clear-browsed-message")
  public static let settingReuseSearches = TestID("setting-reuse-searches")
  public static let clearSavedButton = TestID("clear-saved-button")
  public static let clearSavedMessage = TestID("clear-saved-message")
  public static let debugSwitchTimings = TestID("debug-switch-timings")
  public static let debugSwitchTiles = TestID("debug-switch-tiles")
  public static let debugSwitchDayState = TestID("debug-switch-day-state")
  public static let debugSwitchAgreement = TestID("debug-switch-agreement")
  public static let aboutVersion = TestID("about-version")
  public static let aboutLicence = TestID("about-licence")
  public static let aboutMapAttribution = TestID("about-map-attribution")
  public static let aboutElevationAttribution = TestID("about-elevation-attribution")
  public static let aboutSearchAttribution = TestID("about-search-attribution")
  public static let aboutIcons = TestID("about-icons")
  public static let aboutFont = TestID("about-font")
  public static let aboutOpenSourceLicences = TestID("about-open-source-licences")
  public static let choiceDialog = TestID("choice-dialog")
  public static let choiceDialogCancel = TestID("choice-dialog-cancel")

  // `Custom resolution` page (OVL-9)
  public static let customResolutionPage = TestID("custom-resolution-page")
  public static let customResolutionBack = TestID("custom-resolution-back")
  public static let customResolutionTitle = TestID("custom-resolution-title")
  public static let customSunShadeCell = TestID("custom-sun-shade-cell")
  public static let customSunShadeCellValue = TestID("custom-sun-shade-cell-value")
  public static let customSunShadeStep = TestID("custom-sun-shade-step")
  public static let customSunShadeStepValue = TestID("custom-sun-shade-step-value")

  // `Offline maps` page (REG-2)
  public static let offlinePage = TestID("offline-page")
  public static let offlineBack = TestID("offline-back")
  public static let offlineTitle = TestID("offline-title")
  public static let downloadButton = TestID("download-button")
  public static let downloadInfo = TestID("download-info")
  public static let regionsHeading = TestID("regions-heading")
  public static let noRegions = TestID("no-regions")
  public static let deleteDialog = TestID("delete-dialog")
  public static let deleteDialogText = TestID("delete-dialog-text")
  public static let deleteDialogConfirm = TestID("delete-dialog-confirm")
  public static let deleteDialogCancel = TestID("delete-dialog-cancel")
  public static let storageMap = TestID("storage-map")
  public static let storageElevation = TestID("storage-elevation")

  // `Search` page (FIND-1)
  public static let searchPage = TestID("search-page")
  public static let searchBack = TestID("search-back")
  public static let searchField = TestID("search-field")
  public static let searchClear = TestID("search-clear")
  public static let searchNotice = TestID("search-notice")
  public static let searchNoneFound = TestID("search-none-found")
  public static let searchResults = TestID("search-results")
  public static let searchRecentHeading = TestID("search-recent-heading")
  public static let searchAttribution = TestID("search-attribution")

  // Ids of the app's own (STEPS 10.1): no scenario names them.
  public static let licencesDialog = TestID("licences-dialog")
  public static let licencesDialogClose = TestID("licences-dialog-close")
}

// The repeated elements, by their position in display order, from 1.
extension TestID {
  /// `512 MiB` has `choice-option-512-mib`: lower case, every run of other characters as one `-`.
  public static func choiceOption(_ text: String) -> TestID {
    let words = text.lowercased().split { !($0.isLetter || $0.isNumber) }
    return choiceOption(id: words.joined(separator: "-"))
  }

  public static func region(_ n: Int) -> TestID { numbered("region", "\(n)") }
  public static func regionName(_ n: Int) -> TestID { numbered("region", "\(n)", "-name") }
  public static func regionStatus(_ n: Int) -> TestID { numbered("region", "\(n)", "-status") }
  public static func regionDelete(_ n: Int) -> TestID { numbered("region", "\(n)", "-delete") }

  public static func searchResult(_ n: Int) -> TestID { numbered("search-result", "\(n)") }
  public static func searchResultTitle(_ n: Int) -> TestID { numbered("search-result", "\(n)", "-title") }
  public static func searchResultLine(_ n: Int) -> TestID { numbered("search-result", "\(n)", "-line") }
  public static func searchResultDistance(_ n: Int) -> TestID { numbered("search-result", "\(n)", "-distance") }

  public static func searchRecent(_ n: Int) -> TestID { numbered("search-recent", "\(n)") }
  public static func searchRecentTitle(_ n: Int) -> TestID { numbered("search-recent", "\(n)", "-title") }
  public static func searchRecentLine(_ n: Int) -> TestID { numbered("search-recent", "\(n)", "-line") }
  public static func searchRecentDistance(_ n: Int) -> TestID { numbered("search-recent", "\(n)", "-distance") }

  private static func choiceOption(id: String) -> TestID { TestID("choice-option-\(id)") }
  private static func numbered(_ prefix: String, _ n: String, _ part: String = "") -> TestID {
    TestID("\(prefix)-\(n)\(part)")
  }

  /// Every id of STEPS 10.2 that exists on iOS, as it is written there: `<n>` for a position and
  /// `<option>` for an option.
  public static let catalogue: [String] =
    singles.map(\.raw) + [choiceOption(id: "<option>").raw]
    + ["", "-name", "-status", "-delete"].map { numbered("region", "<n>", $0).raw }
    + ["search-result", "search-recent"].flatMap { prefix in
      ["", "-title", "-line", "-distance"].map { numbered(prefix, "<n>", $0).raw }
    }

  /// The ids of elements that exist once.
  public static let singles: [TestID] = [
    .mapScreen, .map, .overlayLayer, .crosshair, .sunLine, .sunSymbol, .positionDot, .positionAccuracy,
    .coordinatesLabel, .coordinatesText, .settingsButton, .locationButton, .attributionButton, .overlayToggle,
    .overlayOptionOff, .overlayOptionSunShade, .overlayStatusCard, .overlayNotice, .overlayLegend,
    .legendShade, .legendShadeSwatch, .legendUnknown, .legendUnknownSwatch, .offlineNotice, .firstRunHint,
    .firstRunHintText, .firstRunHintGotIt, .attribution, .attributionMap, .attributionElevation, .debugBox,
    .locationNotice, .locationNoticeAction, .sunPanel, .dateButton, .selectedTime, .nowButton, .sunState,
    .sunshineHeadline, .timeTape, .timeTapeStrip, .timeTapeNeedle, .tapeProgress, .detailsToggle, .details,
    .detailsAltitude, .detailsDayLength, .detailsAzimuth, .detailsElevation, .detailsSunrise, .detailsSunset,
    .detailsCivilDawn, .detailsCivilDusk, .detailsWholeDay, .detailsTimeZone, .dateDialog, .dateDialogOk,
    .dateDialogCancel, .timeDialog, .timeDialogOk, .timeDialogCancel, .settingsPage, .settingsBack,
    .settingsTitle, .settingsOfflineMaps, .settingsSectionDisplay, .settingsSectionMap,
    .settingsSectionCalculation, .settingsSectionStorage, .settingsSectionDebug, .settingsSectionAbout,
    .settingCoordinates, .settingKeepScreenOn, .settingStartAt, .settingStartAtNote, .settingOverlayOpacity,
    .settingOverlayOpacityValue, .settingShadeResolution, .settingCustomResolution, .settingBrowsedLimit,
    .clearBrowsedButton, .clearBrowsedMessage, .settingReuseSearches, .clearSavedButton, .clearSavedMessage,
    .debugSwitchTimings, .debugSwitchTiles, .debugSwitchDayState, .debugSwitchAgreement, .aboutVersion,
    .aboutLicence, .aboutMapAttribution, .aboutElevationAttribution, .aboutSearchAttribution, .aboutIcons,
    .aboutFont, .aboutOpenSourceLicences, .choiceDialog, .choiceDialogCancel, .customResolutionPage,
    .customResolutionBack, .customResolutionTitle, .customSunShadeCell, .customSunShadeCellValue,
    .customSunShadeStep, .customSunShadeStepValue, .offlinePage, .offlineBack, .offlineTitle, .downloadButton,
    .downloadInfo, .regionsHeading, .noRegions, .deleteDialog, .deleteDialogText, .deleteDialogConfirm,
    .deleteDialogCancel, .storageMap, .storageElevation, .searchPage, .searchBack, .searchField, .searchClear,
    .searchNotice, .searchNoneFound, .searchResults, .searchRecentHeading, .searchAttribution,
  ]
}
