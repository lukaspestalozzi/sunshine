package sunshine.app.testhook

import java.util.Locale

/**
 * The test ids of `openspec/STEPS.md` 10.2 that Android has (LOOK-6): every element that a step
 * touches or reads carries its id as `Modifier.testTag(TestIds.…)`, and the root sets
 * `testTagsAsResourceId`, so that UI Automator finds the same ids on the emulator (design D4.11).
 * `slowed-notice` is the website's only. A unit test compares this list with the vocabulary
 * (`node tools/spec/vocabulary.mjs --json`).
 */
object TestIds {
    // Map screen (VIEW-1)
    const val MAP_SCREEN = "map-screen"
    const val MAP = "map"
    const val OVERLAY_LAYER = "overlay-layer"
    const val CROSSHAIR = "crosshair"
    const val SUN_LINE = "sun-line"
    const val SUN_SYMBOL = "sun-symbol"
    const val POSITION_DOT = "position-dot"
    const val POSITION_ACCURACY = "position-accuracy"
    const val COORDINATES_LABEL = "coordinates-label"
    const val COORDINATES_TEXT = "coordinates-text"
    const val SETTINGS_BUTTON = "settings-button"
    const val LOCATION_BUTTON = "location-button"
    const val ATTRIBUTION_BUTTON = "attribution-button"
    const val OVERLAY_TOGGLE = "overlay-toggle"
    const val OVERLAY_OPTION_OFF = "overlay-option-off"
    const val OVERLAY_OPTION_SUN_SHADE = "overlay-option-sun-shade"
    const val OVERLAY_STATUS_CARD = "overlay-status-card"
    const val OVERLAY_NOTICE = "overlay-notice"
    const val OVERLAY_LEGEND = "overlay-legend"
    const val LEGEND_SHADE = "legend-shade"
    const val LEGEND_SHADE_SWATCH = "legend-shade-swatch"
    const val LEGEND_UNKNOWN = "legend-unknown"
    const val LEGEND_UNKNOWN_SWATCH = "legend-unknown-swatch"
    const val OFFLINE_NOTICE = "offline-notice"
    const val FIRST_RUN_HINT = "first-run-hint"
    const val FIRST_RUN_HINT_TEXT = "first-run-hint-text"
    const val FIRST_RUN_HINT_GOT_IT = "first-run-hint-got-it"
    const val ATTRIBUTION = "attribution"
    const val ATTRIBUTION_MAP = "attribution-map"
    const val ATTRIBUTION_ELEVATION = "attribution-elevation"
    const val DEBUG_BOX = "debug-box"
    const val LOCATION_NOTICE = "location-notice"
    const val LOCATION_NOTICE_ACTION = "location-notice-action"
    const val SUN_PANEL = "sun-panel"
    const val DATE_BUTTON = "date-button"
    const val SELECTED_TIME = "selected-time"
    const val NOW_BUTTON = "now-button"
    const val SUN_STATE = "sun-state"
    const val SUNSHINE_HEADLINE = "sunshine-headline"
    const val TIME_TAPE = "time-tape"
    const val TIME_TAPE_STRIP = "time-tape-strip"
    const val TIME_TAPE_NEEDLE = "time-tape-needle"
    const val TAPE_PROGRESS = "tape-progress"
    const val DETAILS_TOGGLE = "details-toggle"
    const val DETAILS = "details"
    const val DETAILS_ALTITUDE = "details-altitude"
    const val DETAILS_DAY_LENGTH = "details-day-length"
    const val DETAILS_AZIMUTH = "details-azimuth"
    const val DETAILS_ELEVATION = "details-elevation"
    const val DETAILS_SUNRISE = "details-sunrise"
    const val DETAILS_SUNSET = "details-sunset"
    const val DETAILS_CIVIL_DAWN = "details-civil-dawn"
    const val DETAILS_CIVIL_DUSK = "details-civil-dusk"
    const val DETAILS_WHOLE_DAY = "details-whole-day"
    const val DETAILS_TIME_ZONE = "details-time-zone"
    const val DATE_DIALOG = "date-dialog"
    const val DATE_DIALOG_OK = "date-dialog-ok"
    const val DATE_DIALOG_CANCEL = "date-dialog-cancel"
    const val TIME_DIALOG = "time-dialog"
    const val TIME_DIALOG_OK = "time-dialog-ok"
    const val TIME_DIALOG_CANCEL = "time-dialog-cancel"

    // Settings page (CFG-1)
    const val SETTINGS_PAGE = "settings-page"
    const val SETTINGS_BACK = "settings-back"
    const val SETTINGS_TITLE = "settings-title"
    const val SETTINGS_OFFLINE_MAPS = "settings-offline-maps"
    const val SETTINGS_SECTION_DISPLAY = "settings-section-display"
    const val SETTINGS_SECTION_MAP = "settings-section-map"
    const val SETTINGS_SECTION_CALCULATION = "settings-section-calculation"
    const val SETTINGS_SECTION_STORAGE = "settings-section-storage"
    const val SETTINGS_SECTION_DEBUG = "settings-section-debug"
    const val SETTINGS_SECTION_ABOUT = "settings-section-about"
    const val SETTING_COORDINATES = "setting-coordinates"
    const val SETTING_KEEP_SCREEN_ON = "setting-keep-screen-on"
    const val SETTING_START_AT = "setting-start-at"
    const val SETTING_START_AT_NOTE = "setting-start-at-note"
    const val SETTING_OVERLAY_OPACITY = "setting-overlay-opacity"
    const val SETTING_OVERLAY_OPACITY_VALUE = "setting-overlay-opacity-value"
    const val SETTING_SHADE_RESOLUTION = "setting-shade-resolution"
    const val SETTING_CUSTOM_RESOLUTION = "setting-custom-resolution"
    const val SETTING_BROWSED_LIMIT = "setting-browsed-limit"
    const val CLEAR_BROWSED_BUTTON = "clear-browsed-button"
    const val CLEAR_BROWSED_MESSAGE = "clear-browsed-message"
    const val SETTING_REUSE_SEARCHES = "setting-reuse-searches"
    const val CLEAR_SAVED_BUTTON = "clear-saved-button"
    const val CLEAR_SAVED_MESSAGE = "clear-saved-message"
    const val DEBUG_SWITCH_TIMINGS = "debug-switch-timings"
    const val DEBUG_SWITCH_TILES = "debug-switch-tiles"
    const val DEBUG_SWITCH_DAY_STATE = "debug-switch-day-state"
    const val DEBUG_SWITCH_AGREEMENT = "debug-switch-agreement"
    const val ABOUT_VERSION = "about-version"
    const val ABOUT_LICENCE = "about-licence"
    const val ABOUT_MAP_ATTRIBUTION = "about-map-attribution"
    const val ABOUT_ELEVATION_ATTRIBUTION = "about-elevation-attribution"
    const val ABOUT_SEARCH_ATTRIBUTION = "about-search-attribution"
    const val ABOUT_ICONS = "about-icons"
    const val ABOUT_FONT = "about-font"
    const val ABOUT_OPEN_SOURCE_LICENCES = "about-open-source-licences"
    const val CHOICE_DIALOG = "choice-dialog"
    const val CHOICE_DIALOG_CANCEL = "choice-dialog-cancel"

    // Custom resolution page (OVL-9)
    const val CUSTOM_RESOLUTION_PAGE = "custom-resolution-page"
    const val CUSTOM_RESOLUTION_BACK = "custom-resolution-back"
    const val CUSTOM_RESOLUTION_TITLE = "custom-resolution-title"
    const val CUSTOM_SUN_SHADE_CELL = "custom-sun-shade-cell"
    const val CUSTOM_SUN_SHADE_CELL_VALUE = "custom-sun-shade-cell-value"
    const val CUSTOM_SUN_SHADE_STEP = "custom-sun-shade-step"
    const val CUSTOM_SUN_SHADE_STEP_VALUE = "custom-sun-shade-step-value"

    // Offline maps page (REG-2)
    const val OFFLINE_PAGE = "offline-page"
    const val OFFLINE_BACK = "offline-back"
    const val OFFLINE_TITLE = "offline-title"
    const val DOWNLOAD_BUTTON = "download-button"
    const val DOWNLOAD_INFO = "download-info"
    const val REGIONS_HEADING = "regions-heading"
    const val NO_REGIONS = "no-regions"
    const val DELETE_DIALOG = "delete-dialog"
    const val DELETE_DIALOG_TEXT = "delete-dialog-text"
    const val DELETE_DIALOG_CONFIRM = "delete-dialog-confirm"
    const val DELETE_DIALOG_CANCEL = "delete-dialog-cancel"
    const val STORAGE_MAP = "storage-map"
    const val STORAGE_ELEVATION = "storage-elevation"

    // Search page (FIND-1)
    const val SEARCH_PAGE = "search-page"
    const val SEARCH_BACK = "search-back"
    const val SEARCH_FIELD = "search-field"
    const val SEARCH_CLEAR = "search-clear"
    const val SEARCH_NOTICE = "search-notice"
    const val SEARCH_NONE_FOUND = "search-none-found"
    const val SEARCH_RESULTS = "search-results"
    const val SEARCH_ATTRIBUTION = "search-attribution"
    const val SEARCH_RECENT_HEADING = "search-recent-heading"

    // The repeated elements and the options (10.1): their ids take a position or an option.

    /** The ids with a part that varies, as STEPS 10.2 writes them; each has its function below. */
    val PATTERNED: List<String> =
        listOf(
            "choice-option-<option>",
            "region-<n>",
            "region-<n>-name",
            "region-<n>-status",
            "region-<n>-delete",
            "search-result-<n>",
            "search-result-<n>-title",
            "search-result-<n>-line",
            "search-result-<n>-distance",
            "search-recent-<n>",
            "search-recent-<n>-title",
            "search-recent-<n>-line",
            "search-recent-<n>-distance"
        )

    /**
     * `choice-option-<option>`: the option's text in lower case, every run of characters other
     * than letters and digits written as one `-`, none at either end (10.1): `512 MiB` gives
     * `choice-option-512-mib`.
     */
    fun choiceOption(option: String): String {
        val words = option.lowercase(Locale.ROOT).replace(Regex("[^a-z0-9]+"), "-").trim('-')
        require(words.isNotEmpty()) { "an option without letters or digits has no id: \"$option\"" }
        return "choice-option-$words"
    }

    /** `region-<n>`: the n-th region of the list, counted from 1 at the top (REG-6). */
    fun region(n: Int): String = "region-${position(n)}"

    fun regionName(n: Int): String = "${region(n)}-name"

    fun regionStatus(n: Int): String = "${region(n)}-status"

    fun regionDelete(n: Int): String = "${region(n)}-delete"

    /** `search-result-<n>`: the n-th entry of the search's list, counted from 1 (FIND-4). */
    fun searchResult(n: Int): String = "search-result-${position(n)}"

    fun searchResultTitle(n: Int): String = "${searchResult(n)}-title"

    fun searchResultLine(n: Int): String = "${searchResult(n)}-line"

    fun searchResultDistance(n: Int): String = "${searchResult(n)}-distance"

    /** `search-recent-<n>`: the n-th recent entry of the search's list, counted from 1, the most recent first (FIND-8). */
    fun searchRecent(n: Int): String = "search-recent-${position(n)}"

    fun searchRecentTitle(n: Int): String = "${searchRecent(n)}-title"

    fun searchRecentLine(n: Int): String = "${searchRecent(n)}-line"

    fun searchRecentDistance(n: Int): String = "${searchRecent(n)}-distance"

    private fun position(n: Int): Int {
        require(n >= 1) { "positions count from 1, found $n" }
        return n
    }
}
