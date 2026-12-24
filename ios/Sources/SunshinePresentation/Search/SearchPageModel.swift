// The page `Search` (FIND-1, FIND-3, FIND-4, FIND-8): the field, and what `SearchState` finds for it.
import Observation
import SunshineCore
import SunshineState

/// An entry of the list: a result or a recent entry.
@MainActor @Observable public final class SearchRow: Element {
  @ObservationIgnored public let title: Element
  @ObservationIgnored public let line: Element
  @ObservationIgnored public let distance: Element

  /// The n-th result, from 1.
  public static func result(_ n: Int) -> SearchRow {
    SearchRow(.searchResult(n), .searchResultTitle(n), .searchResultLine(n), .searchResultDistance(n))
  }

  /// The n-th recent entry, from 1.
  public static func recent(_ n: Int) -> SearchRow {
    SearchRow(.searchRecent(n), .searchRecentTitle(n), .searchRecentLine(n), .searchRecentDistance(n))
  }

  private init(_ id: TestID, _ title: TestID, _ line: TestID, _ distance: TestID) {
    self.title = Element(title, .text)
    self.line = Element(line, .text)
    self.distance = Element(distance, .text)
    super.init(id, .button)
    children = [self.title, self.line, self.distance]
  }

  fileprivate func show(_ entry: SearchEntry) {
    title.text = entry.title
    line.text = entry.line
    // A place without a kind and an area has no second line.
    line.isShown = !entry.line.isEmpty
    distance.text = entry.distance.map { distanceText(metres: $0) } ?? ""
    distance.isShown = entry.distance != nil
  }
}

@MainActor @Observable public final class SearchPageModel {
  public let root: Element
  public let back: Element
  public let field = FieldElement(.searchField, placeholder: "Search places or coordinates")
  public let clear = Element(.searchClear, .button, name: "Clear", symbol: "close")
  public let notice = Element(.searchNotice, .text)
  public let noneFound = Element(.searchNoneFound, .text, text: "No places found")
  public let recentHeading = Element(.searchRecentHeading, .heading, text: "Recent")
  /// The results, or under the heading `Recent` the recent entries.
  public let results = ListElement<SearchRow>(.searchResults)
  public let attribution: LinkLineElement

  @ObservationIgnored private let app: AppState
  /// The rows shown so far: a row keeps its place while its entry changes.
  @ObservationIgnored private var found: [SearchRow] = []
  @ObservationIgnored private var recent: [SearchRow] = []

  public init(_ app: AppState) {
    self.app = app
    back = app.backButton(.searchBack)
    attribution = app.linkLine(.searchAttribution, .search)
    root = Element(.searchPage, .page)
    root.children = [back, field, clear, notice, noneFound, recentHeading, results, attribution]
    notice.isAnnounced = true
    noneFound.isAnnounced = true
    field.onChange = { [app] in app.search.type($0) }
    field.onFocus = { [weak field] in field?.isFocused = $0 }
    // The search runs by itself: its key takes the keyboard off the entries.
    field.onSubmit = { [weak field] in field?.isFocused = false }
    clear.onActivate = { [weak self] in
      self?.app.search.type("")
      self?.field.isFocused = true
    }
    app.search.onChange { [weak self] in self?.show() }
    app.router.onPage { [weak self] in
      // The keyboard comes with the page and leaves with it (FIND-1).
      let isOpen = $0 == .search
      if self?.field.isFocused != isOpen { self?.field.isFocused = isOpen }
    }
    show()
  }

  /// Shows what the search has now.
  private func show() {
    let search = app.search
    if field.text != search.text {
      field.text = search.text
      // What assistive technology reads of a field, as the system's own says it.
      field.value = search.text.isEmpty ? nil : search.text
    }
    clear.isShown = !search.text.isEmpty
    notice.text = search.notice.map(Self.text(of:)) ?? ""
    notice.isShown = search.notice != nil
    noneFound.isShown = search.noneFound
    let hasEntries = !search.entries.isEmpty
    recentHeading.isShown = search.showsRecent && hasEntries
    attribution.isShown = !search.showsRecent && hasEntries
    results.rows = search.showsRecent ? rows(&recent, SearchRow.recent) : rows(&found, SearchRow.result)
  }

  /// A row for each entry, from those that there are.
  private func rows(_ made: inout [SearchRow], _ make: (Int) -> SearchRow) -> [SearchRow] {
    let entries = app.search.entries
    while made.count < entries.count { made.append(make(made.count + 1)) }
    for (row, entry) in zip(made, entries) {
      row.show(entry)
      row.onActivate = { [weak self] in self?.choose(entry) }
    }
    return Array(made.prefix(entries.count))
  }

  /// After a recent text the user goes on typing (overview A24).
  private func choose(_ entry: SearchEntry) {
    if case .text = entry.kind { field.isFocused = true }
    app.search.choose(entry)
  }

  private static func text(of notice: SearchNotice) -> String {
    switch notice {
    case .offline: "Offline · showing saved places"
    case .searching: "Searching…"
    case .unavailable: "Search unavailable · showing saved places"
    }
  }
}
