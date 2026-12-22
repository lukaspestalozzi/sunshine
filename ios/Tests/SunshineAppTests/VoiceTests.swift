import SunshineApp
import SunshineCore
import SunshinePlatform
import SunshinePresentation
import SunshineState
import Testing

/// VoiceOver over a whole app (LOOK-5, VIEW-2): its escape, where its focus goes when a page or a dialog
/// comes or goes, and the status messages that come at the same time.
@MainActor
struct VoiceTests {
  @MainActor private final class Heard {
    var changes: [TestID?] = []
    var messages: [Speech] = []
  }

  private let fake = FakePlatform().withStatedHorizon()
  private let graph: AppGraph
  private let heard = Heard()
  private var screen: ScreenModel { graph.screen }

  init() {
    fake.system.change(screenReaderOn: true)
    graph = AppGraph(platform: fake.platform)
    graph.start(.launch)
    screen.windowChanged(LayoutSize(width: 393, height: 852), insets: LayoutInsets(top: 59, bottom: 34))
    fake.settle()
    screen.voice.onChange = { [heard] in
      heard.changes.append($0)
      heard.messages += $1
    }
  }

  @Test func escapesAsTheBackArrowAndAsCancel() {
    #expect(!screen.escape() && screen.page == .map)
    graph.router.open(.settings)
    graph.router.open(.offlineMaps)
    #expect(screen.escape() && screen.page == .settings)
    let before = graph.settings.values
    graph.router.present(.choice(.coordinates))
    #expect(screen.escape() && screen.dialog == nil && screen.page == .settings)
    #expect(graph.settings.values == before)
    #expect(screen.escape() && screen.page == .map)
    #expect(!screen.escape())
    fake.cleanUp()
  }

  @Test func movesTheFocusIntoAPageAndBackToWhatOpenedIt() {
    graph.router.open(.settings)
    // Only when the page stands in its place.
    #expect(heard.changes.isEmpty)
    fake.settle()
    #expect(heard.changes == [nil])
    graph.router.open(.offlineMaps)
    fake.settle()
    graph.router.back()
    fake.settle()
    graph.router.back()
    fake.settle()
    #expect(heard.changes == [nil, nil, .settingsOfflineMaps, .settingsButton])
    graph.router.open(.search)
    fake.settle()
    graph.router.back()
    fake.settle()
    #expect(heard.changes.suffix(2) == [.searchField, .coordinatesLabel])
    fake.cleanUp()
  }

  @Test func movesTheFocusIntoADialogAndBackToWhatOpenedIt() {
    for (dialog, opener) in [(Dialog.date, TestID.dateButton), (.clock, .selectedTime)] {
      graph.router.present(dialog)
      fake.settle()
      screen.escape()
      fake.settle()
      #expect(heard.changes.suffix(2) == [nil, opener])
    }
    graph.router.open(.settings)
    fake.settle()
    for (dialog, opener) in [(Dialog.choice(.startAt), TestID.settingStartAt), (.licences, .aboutOpenSourceLicences)] {
      graph.router.present(dialog)
      fake.settle()
      screen.dismissDialog()
      fake.settle()
      #expect(heard.changes.suffix(2) == [nil, opener])
    }
    // A region that is no longer there.
    graph.router.present(.deleteRegion(7))
    fake.settle()
    graph.router.dismissDialog()
    fake.settle()
    #expect(heard.changes.suffix(2) == [nil, nil])
    fake.cleanUp()
  }

  @Test func tellsOnceOfADialogThatClosesWithItsPage() {
    graph.router.present(.date)
    fake.settle()
    graph.router.open(.search)
    fake.settle()
    #expect(heard.changes == [nil, .searchField])
    fake.cleanUp()
  }

  @Test func changesWithReducedMotionToo() {
    fake.system.change(reduceMotion: true)
    graph.router.open(.settings)
    fake.settle()
    graph.router.back()
    fake.settle()
    #expect(heard.changes == [nil, .settingsButton])
    fake.cleanUp()
  }

  @Test func saysNothingOfAReturnAndWithoutVoiceOver() {
    graph.router.restore(page: .settings, dialog: .choice(.coordinates))
    fake.settle()
    fake.system.change(screenReaderOn: false)
    graph.router.back()
    graph.router.back()
    fake.settle()
    #expect(heard.changes.isEmpty)
    #expect(screen.voice.say(["a"]) == [Speech(text: "a", isUrgent: false)])
    fake.cleanUp()
  }

  @Test func keepsAMessageThatComesWithAChangeOfTheScreen() {
    #expect(screen.voice.say(["a"]) == [Speech(text: "a", isUrgent: false)])
    fake.connectivity.set(online: false)
    fake.settle()
    graph.router.open(.search)
    let texts = screen.announcements.map(\.text)
    #expect(texts == ["Offline · showing saved places"])
    // The first of them has gone before VoiceOver hears of the page.
    #expect(screen.voice.say(["Searching…"] + texts).isEmpty)
    #expect(heard.messages.isEmpty)
    fake.settle()
    #expect(heard.changes == [.searchField])
    #expect(heard.messages == [Speech(text: "Offline · showing saved places", isUrgent: true)])
    // VoiceOver may still be about to speak of the page.
    #expect(screen.voice.say(["b"]) == [Speech(text: "b", isUrgent: true)])
    fake.advance(2000)
    #expect(screen.voice.say(["b"]) == [Speech(text: "b", isUrgent: false)])
    fake.cleanUp()
  }
}
