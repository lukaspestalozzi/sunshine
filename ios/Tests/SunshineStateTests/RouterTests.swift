import Foundation
import SunshineCore
import SunshineState
import Testing

/// The pages, the dialogs and the way back (VIEW-1, VIEW-2), and what a return puts back (VIEW-4).
@MainActor
struct RouterTests {
  @Test func beginsOnTheMapWithoutADialog() {
    let router = Router()
    #expect(router.page == .map)
    #expect(router.dialog == nil)
  }

  @Test(arguments: [
    (Page.settings, Page.map, 1), (.search, .map, 1), (.offlineMaps, .settings, 2), (.customResolution, .settings, 2),
  ])
  func goesUpOneLevel(from page: Page, to up: Page, depth: Int) {
    let router = Router()
    router.open(page)
    #expect(router.page == page)
    #expect(page.depth == depth)
    router.back()
    #expect(router.page == up)
  }

  @Test func staysOnTheMap() {
    let router = Router()
    var told = 0
    router.onPage { _ in told += 1 }
    router.back()
    #expect(router.page == .map)
    #expect(Page.map.up == nil)
    #expect(told == 0)
  }

  @Test func closesADialogBeforeThePage() {
    let router = Router()
    router.open(.settings)
    router.present(.choice(.coordinates))
    router.back()
    #expect(router.dialog == nil)
    #expect(router.page == .settings)
    router.back()
    #expect(router.page == .map)
  }

  @Test func closesTheDialogOfAPageThatIsLeft() {
    let router = Router()
    router.present(.date)
    router.open(.search)
    #expect(router.dialog == nil)
  }

  @Test func tellsEveryChangeOnce() {
    let router = Router()
    var pages: [Page] = []
    var dialogs: [Dialog?] = []
    router.onPage { pages.append($0) }
    router.onDialog { dialogs.append($0) }
    router.open(.settings)
    router.open(.settings)
    router.present(.licences)
    router.present(.licences)
    router.dismissDialog()
    router.dismissDialog()
    router.back()
    #expect(pages == [.settings, .map])
    #expect(dialogs == [.licences, nil])
  }

  @Test func saysWhileItRestores() {
    let router = Router()
    var restoring: [Bool] = []
    router.onPage { [weak router] _ in restoring.append(router?.isRestoring ?? false) }
    router.onDialog { [weak router] _ in restoring.append(router?.isRestoring ?? false) }
    router.restore(page: .settings, dialog: .choice(.startAt))
    #expect(router.page == .settings)
    #expect(router.dialog == .choice(.startAt))
    #expect(!router.isRestoring)
    router.back()
    #expect(restoring == [true, true, false])
  }

  @Test func keepsWhereTheUserWas() throws {
    let area = OverlayArea(centre: LatLon(lat: 46.6863, lon: 7.8632), mapZoom: 12, widthPt: 393, heightPt: 852)
    let state = SavedState(
      page: .settings, dialog: .choice(.shadeResolution),
      camera: Camera(centre: LatLon(lat: 46.5935, lon: 7.9091), zoom: 13.5), selected: Instant(ms: 1_766_309_400_000),
      overlay: .sunShade, pageArea: area)
    #expect(try JSONDecoder().decode(SavedState.self, from: JSONEncoder().encode(state)) == state)
  }

  /// A state that this version cannot read is no return: the app then launches (VIEW-5).
  @Test func doesNotReadAStateItDoesNotKnow() {
    let unknown = Data(#"{"page":"about","selected":0}"#.utf8)
    #expect(throws: DecodingError.self) { try JSONDecoder().decode(SavedState.self, from: unknown) }
  }
}
