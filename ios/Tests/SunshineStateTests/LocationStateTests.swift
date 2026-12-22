import SunshineCore
import SunshineData
import SunshinePlatform
import Testing

@testable import SunshineState

/// The location button, the permission, the notices and the position (POS-1 to POS-5, APPLE-2).
@MainActor
struct LocationStateTests {
  private let fake = FakePlatform()
  private let router = Router()
  private let camera: CameraState
  private let location: LocationState
  private let interlaken = LatLon(lat: 46.6863, lon: 7.8632)
  private let grindelwald = LatLon(lat: 46.6242, lon: 8.0414)

  init() {
    camera = CameraState(platform: fake.platform)
    camera.set(Camera(centre: interlaken, zoom: 12), animated: false)
    location = LocationState(
      platform: fake.platform, settings: Settings(platform: fake.platform), camera: camera, router: router)
  }

  private func start(_ access: LocationAccess = .whenInUse(precise: true), servicesEnabled: Bool = true) {
    fake.location.change(access: access, servicesEnabled: servicesEnabled)
    location.start()
  }

  private func report(_ place: LatLon, agoMs: Int64 = 0) {
    fake.location.report(Position(place: place, accuracy: 10, takenAt: fake.clock.now - agoMs))
  }

  // MARK: The button (POS-1)

  @Test func aTapWaitsAndASecondTapStopsWaiting() {
    start()
    #expect(location.button == .idle)
    location.tapButton()
    #expect(location.button == .waiting && location.notice == nil)
    location.tapButton()
    #expect(location.button == .idle)
  }

  @Test func aPositionMakesItReadyAndOnlyATapMovesTheMap() {
    start()
    location.tapButton()
    report(grindelwald)
    #expect(location.button == .ready && camera.camera.centre == interlaken)
    location.tapButton()
    fake.advance(300)
    #expect(camera.camera == Camera(centre: grindelwald, zoom: 12) && location.button == .ready)
  }

  @Test func aPositionIsFreshFor30Seconds() {
    start()
    report(interlaken)
    fake.advance(29_999)
    #expect(location.isFresh && location.button == .ready)
    fake.advance(1)
    #expect(!location.isFresh && location.button == .idle && location.position?.place == interlaken)
    // The old position is no place to go to.
    location.tapButton()
    #expect(location.button == .waiting && !camera.isInMotion)
    // It says nothing about a button that waits already.
    report(interlaken)
    location.tapButton()
    fake.advance(20_000)
    report(grindelwald)
    fake.advance(20_000)
    #expect(location.isFresh)
  }

  // MARK: The permission (POS-2, APPLE-2)

  @Test func onlyATapOrTheSettingAsks() {
    start(.notDetermined)
    router.open(.settings)
    router.back()
    location.enteredBackground()
    location.enteredForeground()
    #expect(fake.location.questions == 0 && !fake.location.isRunning && location.isAccessMissing)
    location.tapButton()
    #expect(fake.location.questions == 1 && location.button == .idle && location.notice == nil)
    location.startAtChosen()
    #expect(fake.location.questions == 2)
  }

  @Test(arguments: [true, false])
  func theAnswerGoesOnWithTheTap(_ isPrecise: Bool) {
    start(.notDetermined)
    location.tapButton()
    fake.location.change(access: .whenInUse(precise: isPrecise))
    #expect(location.button == .waiting && fake.location.isRunning && !location.isAccessMissing)
    #expect(location.notice == (isPrecise ? nil : .approximateOnly))
    // A later change is no answer.
    fake.location.change(access: .whenInUse(precise: true))
    #expect(location.button == .waiting)
  }

  @Test func theSettingsQuestionLeavesTheButtonAlone() {
    start(.notDetermined)
    router.open(.settings)
    location.startAtChosen()
    fake.location.change(access: .whenInUse(precise: false))
    #expect(location.button == .idle && location.notice == nil && !location.isAccessMissing)
    #expect(!fake.location.isRunning)
    location.startAtChosen()
    #expect(fake.location.questions == 1)
    router.back()
    #expect(fake.location.isRunning)
  }

  @Test func aRefusalInTheQuestionShowsItsNoticeAtTheNextTap() {
    start(.notDetermined)
    location.tapButton()
    fake.location.change(access: .denied)
    #expect(location.button == .idle && location.notice == nil && location.isAccessMissing)
    location.tapButton()
    #expect(location.notice == .accessOff && location.button == .idle && fake.location.questions == 1)
    location.tapNoticeAction()
    #expect(fake.system.appSettingsOpened == 1 && location.notice == nil)
  }

  @Test(arguments: [LocationAccess.whenInUse(precise: true), .denied, .notDetermined])
  func theSwitchedOffLocationIsSaidFirst(_ access: LocationAccess) {
    // iOS reports every access as refused while the switch is off.
    start(access, servicesEnabled: false)
    #expect(location.notice == nil && location.isAccessMissing && !fake.location.isRunning)
    location.tapButton()
    #expect(location.notice == .locationOff && location.button == .idle && fake.location.questions == 0)
    location.startAtChosen()
    #expect(fake.location.questions == 0)
  }

  @Test func eachTapWithApproximateAccessSaysSo() {
    start(.whenInUse(precise: false))
    location.tapButton()
    #expect(location.notice == .approximateOnly && location.button == .waiting)
    location.dismissNotice()
    location.tapButton()
    #expect(location.notice == .approximateOnly && location.button == .idle)
  }

  @Test(arguments: [LocationAccess.denied, .notDetermined])
  func aWithdrawnAccessTakesTheDotAwayWithoutANotice(_ access: LocationAccess) {
    start()
    report(interlaken)
    location.enteredBackground()
    fake.location.change(access: access)
    location.enteredForeground()
    #expect(location.position == nil && location.button == .idle && location.notice == nil)
    #expect(!fake.location.isRunning && !fake.clock.waiting.contains("age of the position"))
  }

  // MARK: The notices (POS-3)

  @Test func aNoticeStays8SecondsAndANewOneReplacesIt() {
    start(.denied)
    location.tapButton()
    fake.advance(7999)
    #expect(location.notice == .accessOff)
    fake.location.change(access: .whenInUse(precise: true), servicesEnabled: false)
    location.tapButton()
    #expect(location.notice == .locationOff)
    fake.advance(7999)
    #expect(location.notice == .locationOff)
    fake.advance(1)
    #expect(location.notice == nil && !fake.clock.waiting.contains("location notice"))
  }

  /// The user has given what the notice asks for, in the Settings app, and returns before its 8 s end.
  @Test(arguments: [
    (LocationNotice.accessOff, LocationAccess.whenInUse(precise: false)), (.locationOff, .denied),
    (.approximateOnly, .whenInUse(precise: true)),
  ])
  func aNoticeGoesWhenTheUserHasActedOnIt(_ notice: LocationNotice, _ next: LocationAccess) {
    let access: LocationAccess = notice == .approximateOnly ? .whenInUse(precise: false) : .denied
    start(access, servicesEnabled: notice != .locationOff)
    location.tapButton()
    #expect(location.notice == notice)
    location.enteredBackground()
    fake.advance(1000)
    location.enteredForeground()
    fake.location.change()
    #expect(location.notice == notice, "nothing has changed")
    fake.location.change(access: next, servicesEnabled: true)
    #expect(location.notice == nil)
    fake.advance(10_000)
    #expect(location.notice == nil)
  }

  @Test func withAScreenReaderItStaysUntilTheUserActs() {
    start(.denied)
    fake.system.change(screenReaderOn: true)
    location.tapButton()
    fake.advance(60_000)
    #expect(location.notice == .accessOff)
    location.dismissNotice()
    #expect(location.notice == nil && !fake.clock.waiting.contains("location notice"))
  }

  // MARK: The position and its updates (POS-4, POS-5)

  @Test func positionsComeOnlyWhileTheMapIsVisible() {
    start()
    #expect(fake.location.isRunning && fake.location.requests == [true])
    router.present(.date)
    #expect(fake.location.isRunning)
    for page in [Page.settings, .search, .customResolution, .offlineMaps] {
      router.open(page)
      #expect(!fake.location.isRunning)
      router.open(.map)
      #expect(fake.location.isRunning)
    }
    location.enteredBackground()
    #expect(!fake.location.isRunning)
    location.enteredForeground()
    #expect(fake.location.isRunning)
    location.shutDown()
    #expect(!fake.location.isRunning && fake.clock.waiting.isEmpty)
  }

  @Test func atMostOnePositionIsTakenPerSecond() {
    start()
    var heard: [LatLon] = []
    location.onPosition { heard.append($0.place) }
    report(interlaken)
    fake.advance(999)
    report(grindelwald)
    #expect(location.position?.place == interlaken)
    fake.advance(1)
    report(grindelwald)
    #expect(heard == [interlaken, grindelwald])
    #expect(fake.hook.positions.map(\.position.place) == heard)
  }

  @Test func thePositionIsOldAfterTheBackground() {
    start()
    report(interlaken)
    location.enteredBackground()
    location.enteredForeground()
    #expect(location.position?.place == interlaken && !location.isFresh && location.button == .idle)
    // First comes what iOS knew already, then a new position in the same instant.
    report(interlaken)
    #expect(!location.isFresh)
    report(interlaken)
    #expect(location.isFresh && location.button == .ready)
  }

  @Test func theLastKnownPositionIsNotTaken() {
    start()
    report(grindelwald, agoMs: 5000)
    #expect(location.position == nil && location.button == .idle)
    router.open(.settings)
    fake.advance(1000)
    router.back()
    report(grindelwald, agoMs: 1)
    #expect(location.position == nil && fake.hook.positions.isEmpty)
    // Nothing was known: the first position is new.
    report(interlaken)
    #expect(location.position?.place == interlaken)
  }

  @Test func withApproximateAccessTheFirstPositionMayBeSomeMinutesOld() {
    start(.whenInUse(precise: false))
    report(grindelwald, agoMs: 20 * 60_000 + 1)
    #expect(location.position == nil)
    report(grindelwald, agoMs: 10 * 60_000)
    #expect(location.position?.place == grindelwald && location.isFresh)
    // The same position again after a return is no new one.
    location.enteredBackground()
    location.enteredForeground()
    report(grindelwald, agoMs: 10 * 60_000)
    #expect(!location.isFresh)
    report(interlaken, agoMs: 60_000)
    #expect(location.position?.place == interlaken && location.isFresh)
  }
}
