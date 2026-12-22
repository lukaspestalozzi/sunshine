import Foundation
import SunshineCore
import SunshineData
import SunshinePlatform
import SunshinePresentation
import SunshineState
import Testing

@testable import SunshineApp

/// VIEW-4: a return after the system ended the app is where the user was, on every page and in every
/// dialog; and a rotation or another window size loses nothing.
@MainActor
struct RestorationTests {
  private let fake = FakePlatform().withStatedHorizon()
  private static let phone = LayoutSize(width: 393, height: 852)
  /// Below map zoom 11 no overlay is computed, which without threads would wait for its tiles for ever.
  private static let interlaken = Camera(centre: LatLon(lat: 46.6863, lon: 7.8632), zoom: 10.5)

  private func start(_ how: Start, in window: LayoutSize = phone) -> AppGraph {
    let graph = AppGraph(platform: fake.platform)
    graph.start(how)
    graph.screen.windowChanged(window, insets: LayoutInsets(top: 59, bottom: 34))
    fake.settle()
    return graph
  }

  /// The system ends the app in the background and brings it back, with what it kept as the scene's
  /// activity holds it. The first frame of the new app has not been drawn yet.
  private func returned(from graph: AppGraph) throws -> (AppGraph, SavedState) {
    let data = try JSONEncoder().encode(graph.enteredBackground())
    shutDown(graph)
    let saved = try JSONDecoder().decode(SavedState.self, from: data)
    let next = AppGraph(platform: fake.platform)
    next.start(.return(saved))
    return (next, saved)
  }

  private func shutDown(_ graph: AppGraph) {
    graph.shutDown {}
    fake.settle()
  }

  private func show(_ graph: AppGraph) {
    graph.screen.windowChanged(Self.phone, insets: LayoutInsets(top: 59, bottom: 34))
    fake.settle()
  }

  /// The pages with the dialogs that open on them, each as the user reaches it.
  nonisolated static let places: [(pages: [Page], dialog: Dialog?)] = [
    ([], nil), ([], .date), ([], .clock), ([.search], nil), ([.settings], nil),
    ([.settings], .choice(.coordinates)), ([.settings], .choice(.startAt)), ([.settings], .licences),
    ([.settings, .customResolution], nil), ([.settings, .offlineMaps], nil),
    ([.settings, .offlineMaps], .deleteRegion(3)),
  ]

  @Test(arguments: RestorationTests.places.indices)
  func everyPageAndDialogComesBack(_ place: Int) throws {
    let (pages, dialog) = Self.places[place]
    let first = start(.launch)
    first.camera.set(Self.interlaken, animated: false)
    first.selection.pick(date: CivilDate(year: 2025, month: 6, day: 21))
    first.selection.pick(time: WallTime(hour: 9, minute: 30))
    first.selection.choose(.sunShade)
    for page in pages { first.router.open(page) }
    if let dialog { first.router.present(dialog) }
    fake.settle()
    let selected = first.selection.selected

    let (second, saved) = try returned(from: first)
    defer {
      shutDown(second)
      fake.cleanUp()
    }
    // Before anything is drawn, and nothing slides in.
    let page = pages.last ?? .map
    #expect(second.screen.page == page && second.screen.dialog == dialog)
    #expect(second.screen.pages.layers == [PageLayer(page: page, offset: 0, isCurrent: true)])
    #expect(second.screen.sheet.dialog == dialog && second.screen.sheet.share == (dialog == nil ? 0 : 1))
    #expect(second.camera.camera == Self.interlaken && !second.camera.isInMotion)
    show(second)
    #expect(second.selection.selected == selected && second.selection.overlay == .sunShade)
    #expect(second.selection.day.date == CivilDate(year: 2025, month: 6, day: 21))
    #expect(second.savedState() == saved)
    // The way back is the same.
    if dialog != nil { second.router.back() }
    for up in pages.dropLast().reversed() + [.map] {
      second.router.back()
      #expect(second.screen.page == (pages.isEmpty ? .map : up))
    }
  }

  @Test func theDialogsKeepWhatWasPickedBeforeTheirOk() throws {
    let date = CivilDate(year: 2025, month: 6, day: 21)
    let first = start(.launch)
    first.router.present(.date)
    first.screen.datePicker.pick(date)
    let selected = first.selection.selected
    let (second, _) = try returned(from: first)
    show(second)
    #expect(second.screen.datePicker.date == date && second.selection.selected == selected)
    second.screen.datePicker.ok.activate()
    #expect(second.selection.day.date == date)

    second.router.present(.clock)
    second.screen.clockPicker.pick(WallTime(hour: 9, minute: 30))
    let (third, _) = try returned(from: second)
    defer {
      shutDown(third)
      fake.cleanUp()
    }
    show(third)
    #expect(third.screen.clockPicker.time == WallTime(hour: 9, minute: 30))
    third.screen.clockPicker.cancel.activate()
    #expect(third.selection.day.date == date && third.selection.selected == second.selection.selected)
  }

  /// `Search` and `Offline maps` go on with the area on which they were opened (VIEW-3), also when the
  /// device was turned meanwhile.
  @Test func anOpenPageKeepsItsArea() throws {
    defer { fake.cleanUp() }
    for page in [Page.search, .settings, .offlineMaps, .customResolution] {
      let first = start(.launch)
      first.camera.set(Self.interlaken, animated: false)
      fake.settle()
      if page.up == .settings { first.router.open(.settings) }
      first.router.open(page)
      let area = first.camera.area
      #expect(area.widthPt == 393)
      let (second, _) = try returned(from: first)
      second.screen.windowChanged(LayoutSize(width: 852, height: 393), insets: LayoutInsets(left: 59, right: 59))
      fake.settle()
      #expect((page == .search ? second.search.area : second.regions.area) == area, "\(page)")
      shutDown(second)
    }
  }

  /// The rule's own losses, and what only a launch does (STATE-3, VIEW-13).
  @Test func theReturnIsNoLaunchAndLosesOnlyWhatTheRuleNames() throws {
    let first = start(.launch)
    first.settings.set(.hintDismissed, true)
    first.router.open(.search)
    first.search.type("eig")
    let (second, _) = try returned(from: first)
    show(second)
    let page = second.screen.search
    #expect(page.field.text.isEmpty && page.field.isFocused)
    #expect(!second.screen.map.chrome.topCard.attribution.card.isShown)
    second.router.back()
    fake.settle()
    #expect(!second.screen.map.chrome.topCard.attribution.card.isShown)

    second.router.open(.settings)
    second.router.open(.customResolution)
    let cell = second.screen.customResolution.cell
    let stored = cell.index
    cell.onMove?(stored + 2, true)
    let (third, _) = try returned(from: second)
    show(third)
    #expect(third.screen.customResolution.cell.index == stored)

    // A launch shows the attribution.
    shutDown(third)
    let fourth = start(.launch)
    #expect(fourth.screen.page == .map && fourth.screen.map.chrome.topCard.attribution.card.isShown)
    shutDown(fourth)
    fake.cleanUp()
  }

  /// The user leaves the app while the map still moves to a tapped point: the map returns where it was
  /// going, as the last view has it (VIEW-9).
  @Test func aMotionThatTheUserLeftEndsAtItsPlace() throws {
    defer { fake.cleanUp() }
    let first = start(.launch)
    first.camera.set(Self.interlaken, animated: false)
    fake.settle()
    let tapped = Camera(centre: LatLon(lat: 46.7, lon: 7.9), zoom: 10.5)
    first.camera.set(tapped, animated: true)
    fake.advance(100)
    #expect(first.camera.isInMotion && first.camera.camera != tapped)
    let (second, saved) = try returned(from: first)
    defer { shutDown(second) }
    #expect(saved.camera == tapped && second.camera.camera == tapped)
    #expect(second.settings.values.lastView == StoredView(centre: tapped.centre, zoom: tapped.zoom))
  }

  /// The list says that there is no region only when it knows (STATE-1, PRIN-2).
  @Test func theOfflineMapsPageDoesNotDenyARegionThatIsNotReadYet() throws {
    defer { fake.cleanUp() }
    let first = start(.launch)
    first.camera.set(Camera(centre: Self.interlaken.centre, zoom: 13), animated: false)
    first.screen.map.scene.viewChanged(widthPt: Self.phone.width, heightPt: Self.phone.height)
    fake.settle()
    first.router.open(.settings)
    first.router.open(.offlineMaps)
    fake.settle()
    #expect(first.screen.offlineMaps.noRegions.isShown)
    first.regions.addArea()
    fake.settle()
    let (second, _) = try returned(from: first)
    defer { shutDown(second) }
    #expect(second.regions.regions.isEmpty && !second.screen.offlineMaps.noRegions.isShown)
    show(second)
    #expect(second.regions.regions.count == 1 && !second.screen.offlineMaps.noRegions.isShown)
  }

  /// A rotation, and an iPad window of another size: only the layout and the visible area change.
  @Test func anotherWindowSizeLosesNothing() {
    let graph = start(.launch)
    defer {
      shutDown(graph)
      fake.cleanUp()
    }
    graph.camera.set(Self.interlaken, animated: false)
    graph.selection.choose(.sunShade)
    graph.router.open(.search)
    graph.search.type("eig")
    fake.settle()
    let (saved, frames) = (graph.savedState(), fake.hook.frames.count)
    for size in [(852.0, 393.0), (410, 1180), (1180, 820), (393, 852)] {
      graph.screen.windowChanged(LayoutSize(width: size.0, height: size.1), insets: LayoutInsets())
      fake.settle()
      #expect(graph.camera.widthPt == size.0 && graph.camera.camera == Self.interlaken)
      #expect(graph.savedState() == saved)
      #expect(graph.screen.search.field.text == "eig" && graph.screen.search.field.isFocused)
    }
    #expect(fake.hook.frames.dropFirst(frames).allSatisfy { $0.centre == Self.interlaken.centre && $0.zoom == 10.5 })
    graph.router.back()
    graph.router.present(.date)
    graph.screen.datePicker.pick(CivilDate(year: 2025, month: 6, day: 21))
    graph.screen.windowChanged(LayoutSize(width: 852, height: 393), insets: LayoutInsets())
    fake.settle()
    #expect(graph.screen.dialog == .date)
    #expect(graph.screen.datePicker.date == CivilDate(year: 2025, month: 6, day: 21))
  }

  /// What an older version of the app has saved has no pick; what does not decode is a launch.
  @Test func anOlderStateIsStillRead() throws {
    let saved = SavedState(
      page: .map, dialog: .date, camera: Self.interlaken, selected: Instant(ms: 0), overlay: .off, pageArea: nil)
    let data = try JSONEncoder().encode(saved)
    #expect(!String(decoding: data, as: UTF8.self).contains("picked"))
    #expect(try JSONDecoder().decode(SavedState.self, from: data) == saved)
    fake.cleanUp()
  }
}
