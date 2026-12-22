// The page `Search` (FIND-1, FIND-3, FIND-4, FIND-8). Stub: package 25 writes the body.
import Observation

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

  public init(_ app: AppState) {
    self.app = app
    back = app.backButton(.searchBack)
    attribution = app.linkLine(.searchAttribution, .search)
    root = Element(.searchPage, .page)
    root.children = [back, field, clear, notice, noneFound, recentHeading, results, attribution]
    for hidden in [clear, notice, noneFound, recentHeading, attribution] { hidden.isShown = false }
    notice.isAnnounced = true
    noneFound.isAnnounced = true
    field.onChange = { [app, weak field, clear] in
      field?.text = $0
      clear.isShown = !$0.isEmpty
      app.search.type($0)
    }
    clear.onActivate = { [weak field] in field?.onChange?("") }
  }
}
