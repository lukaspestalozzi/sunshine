import Foundation
import SunshineCore
import SunshinePlatform
import Testing

/// The fake platform of the unit tests: it answers as a device does, never inside the call that
/// asked, and only when the test says so.
@MainActor
struct FakePlatformTests {
  @Test func jobsRunWhenTheTestSettles() {
    let fake = FakePlatform()
    var log: [String] = []
    _ = fake.platform.tasks.compute("day", .background, { _ in "day" }, then: { log.append($0) })
    let cancelled = fake.platform.tasks.compute("gone", .selected, { _ in "gone" }, then: { log.append($0) })
    let afterRead: @MainActor @Sendable (String) -> Void = { value in
      log.append(value)
      fake.platform.tasks.main("then") { log.append("then") }
    }
    fake.platform.tasks.io("read", { "read" }, then: afterRead)
    cancelled.cancel()
    #expect(log.isEmpty)
    #expect(fake.tasks?.busyLabels == ["day", "read"])
    fake.settle()
    #expect(log == ["read", "then", "day"])
    #expect(fake.tasks?.ran == ["read", "read: then", "then", "day", "day: then"])
    #expect(fake.tasks?.busyLabels == [])
  }

  @Test func aCancelledJobDoesNotAnswer() {
    let fake = FakePlatform()
    let cancel = fake.platform.tasks.compute("work", .selected, { _ in 1 }, then: { _ in Issue.record("answered") })
    #expect(fake.tasks?.runNext() == true)
    cancel.cancel()
    fake.settle()
  }

  @Test func timePassesThroughEveryInstantThatIsDue() {
    let fake = FakePlatform()
    let start = fake.clock.now
    var log: [Int64] = []
    let clock = fake.platform.clock
    clock.after(100, "a") {
      log.append(clock.now - start)
      clock.after(50, "b") { log.append(clock.now - start) }
      // Work that a timer starts is done before the time goes on.
      _ = fake.platform.tasks.compute("work", .selected, { _ in 0 }, then: { _ in log.append(clock.now - start) })
    }
    let cancelled = clock.after(120, "c") { Issue.record("cancelled") }
    cancelled.cancel()
    #expect(fake.clock.waiting == ["a"])
    fake.advance(149)
    #expect(log == [100, 100])
    fake.advance(1)
    #expect(log == [100, 100, 150])
    #expect(clock.now - start == 150)
  }

  @Test func motionsAndRedraws() {
    let fake = FakePlatform()
    var progress: [Double] = []
    var redraws = 0
    _ = fake.platform.clock.animate(300, "pan") { progress.append($0) }
    _ = fake.platform.clock.onFrame { redraws += 1 }
    fake.platform.clock.onFrame { Issue.record("cancelled") }.cancel()
    fake.settle()
    #expect(redraws == 1 && progress.isEmpty)
    fake.advance(300)
    #expect(progress.count == 18 && progress.last == 1)
  }

  @Test func theZoneChangesAtAReturn() {
    let fake = FakePlatform()
    fake.clock.setDeviceZone(FixedZone(id: "Asia/Tokyo", offset: 32400))
    #expect(fake.platform.clock.zone.id == "UTC")
    fake.platform.clock.refreshZone()
    #expect(fake.platform.clock.zone.id == "Asia/Tokyo")
  }

  @Test func theTestAnswersRequestsByHandOrByRule() {
    let fake = FakePlatform()
    var events: [HttpEvent] = []
    let request = HttpRequest(url: "https://tile.opentopomap.org/1/0/0.png", headers: ["User-Agent": "x"])
    _ = fake.platform.http.start(request) { events.append($0) }
    fake.settle()
    #expect(events.isEmpty && fake.http.open.map(\.request) == [request])
    fake.http.open[0].answer(200, headers: ["ETag": "a"], body: Data([1, 2]))
    #expect(events.isEmpty)
    fake.settle()
    #expect(events == [.connected, .headers(status: 200, ["ETag": "a"]), .progress(bytes: 2), .done(Data([1, 2]))])
    #expect(fake.http.open.isEmpty)
    fake.http.calls[0].send(.failed(.network))
    fake.settle()
    #expect(events.count == 4, "nothing comes after the end")

    events = []
    fake.http.answer { $0.url.hasSuffix(".webp") ? .answer(status: 404) : .failure(.network) }
    _ = fake.platform.http.start(HttpRequest(url: "a.webp")) { events.append($0) }
    _ = fake.platform.http.start(HttpRequest(url: "b")) { events.append($0) }
    #expect(events.isEmpty)
    fake.settle()
    #expect(events == [.connected, .headers(status: 404, [:]), .done(Data()), .failed(.network)])
  }

  @Test func aCancelledRequestGivesNoEvent() {
    let fake = FakePlatform()
    let cancel = fake.platform.http.start(HttpRequest(url: "a")) { _ in Issue.record("an event") }
    fake.http.open[0].send(.connected)
    cancel.cancel()
    #expect(fake.http.calls[0].isCancelled)
    fake.http.calls[0].answer()
    fake.settle()
  }

  @Test func offlineEveryRequestFails() {
    let fake = FakePlatform()
    var online: [Bool] = []
    var events: [HttpEvent] = []
    fake.platform.connectivity.onChange { online.append($0) }
    fake.connectivity.set(online: false)
    fake.connectivity.set(online: false)
    #expect(online == [false] && !fake.platform.connectivity.isOnline)
    _ = fake.platform.http.start(HttpRequest(url: "a")) { events.append($0) }
    fake.settle()
    #expect(events == [.failed(.offline)])
  }

  @Test func storesKeepValuesAndDatabasesSurviveAClose() throws {
    let fake = FakePlatform()
    defer { fake.cleanUp() }
    let settings = fake.platform.storage.settings
    settings.set("Start at", .string("Last view"))
    settings.set("keep", .bool(true))
    #expect(settings.value("Start at") == .string("Last view"))
    settings.set("Start at", nil)
    #expect(settings.keys == ["keep"] && fake.platform.storage.local.keys.isEmpty)
    let first = try fake.platform.storage.database("a.sqlite")
    try first.execute("CREATE TABLE t (n)")
    fake.storage.closeAll()
    try fake.platform.storage.database("a.sqlite").execute("INSERT INTO t VALUES (1)")
    fake.storage.setFreeBytes(1)
    #expect(fake.platform.storage.freeBytesForImportantUse == 1)
    fake.cleanUp()
    #expect(!FileManager.default.fileExists(atPath: fake.storage.folder))
  }

  @Test func theDeviceReportsPositionsOnlyWhileItIsAsked() {
    let fake = FakePlatform()
    let place = Position(place: LatLon(lat: 46.6863, lon: 7.8632), accuracy: 10, takenAt: fake.clock.now)
    var got: [Position] = []
    var changes = 0
    fake.platform.location.onAccessChange { changes += 1 }
    fake.platform.location.requestWhenInUse()
    fake.location.change(access: .whenInUse(precise: true))
    fake.platform.location.requestWhenInUse()
    #expect(changes == 1 && fake.location.questions == 1)
    fake.location.report(place)
    fake.platform.location.start(bestAccuracy: true) { got.append($0) }
    fake.location.report(place)
    fake.platform.location.stop()
    fake.location.report(place)
    #expect(got == [place] && fake.location.requests == [true] && !fake.location.isRunning)
  }

  @Test func theSystemStopsOrRefusesATask() throws {
    let fake = FakePlatform()
    var stops = 0
    let task = try #require(fake.platform.background.begin(title: "Alps") { stops += 1 })
    task.report(subtitle: "1 of 2", done: 1, total: 2)
    fake.background.tasks[0].stop()
    fake.background.tasks[0].stop()
    task.report(subtitle: "2 of 2", done: 2, total: 2)
    #expect(stops == 1 && fake.background.tasks[0].reports.count == 1 && fake.background.tasks[0].ended == false)
    fake.background.setRefuses(true)
    #expect(fake.platform.background.begin(title: "Alps", onStop: {}) == nil)
  }

  @Test func theSystemRecordsWhatTheAppAsks() {
    let fake = FakePlatform()
    var changes = 0
    fake.platform.system.onSettingsChange { changes += 1 }
    fake.system.change(reduceMotion: true)
    fake.platform.system.keepScreenOn(true)
    fake.platform.system.open("https://opentopomap.org")
    fake.platform.system.openAppSettings()
    #expect(changes == 1 && fake.platform.system.reduceMotion && !fake.platform.system.screenReaderOn)
    #expect(fake.system.keepsScreenOn && fake.system.opened == ["https://opentopomap.org"])
    #expect(fake.system.appSettingsOpened == 1)
  }

  @Test func theHookKeepsReportsAndGivesStatedValues() {
    let fake = FakePlatform()
    let here = LatLon(lat: 46, lon: 8)
    let hook = fake.platform.hook
    hook?.frame(FrameReport(at: fake.clock.now, centre: here, zoom: 12))
    hook?.computation(ComputationEvent(kind: .horizon, phase: .started, at: fake.clock.now))
    hook?.tileRead(.map, TileKey(z: 1, x: 0, y: 0), at: fake.clock.now)
    #expect(fake.hook.frames.count == 1 && fake.hook.computations.count == 1 && fake.hook.tileReads.count == 1)
    #expect(hook?.overrides.horizon(at: here) == nil && hook?.overrides.sun == nil)
    fake.hook.stateHorizon { $0 == here ? StatedHorizon(lower: [1]) : nil }
    fake.hook.stateSun(StatedSun(azimuth: 180, geometricElevation: 20))
    #expect(hook?.overrides.horizon(at: here) == StatedHorizon(lower: [1]))
    #expect(hook?.overrides.sun?.azimuth == 180)
  }

  @Test func withThreadsTheSameTestsCanBlock() async {
    let fake = FakePlatform(threads: ThreadTasks(cores: 3))
    let tile = Latch<Data>(fake.platform.tasks, "tile")
    var size: Int?
    _ = fake.platform.http.start(HttpRequest(url: "tile")) { if case .done(let body) = $0 { tile.open(body) } }
    _ = fake.platform.tasks.compute("decode", .selected, { _ in tile.wait().count }, then: { size = $0 })
    await fake.settled()
    #expect(size == nil)
    fake.http.open[0].answer(body: Data(count: 5))
    await fake.settled()
    #expect(size == 5)
  }

  @Test func theDefaultDecorationIsAChainOfFrames() {
    final class Bare: Clock {
      let inner = ManualClock(now: Instant(ms: 0))
      var now: Instant { inner.now }
      var zone: any ZoneRules { inner.zone }
      func refreshZone() {}
      func after(_ ms: Int64, _ label: String, _ fire: @escaping @MainActor () -> Void) -> Cancel {
        inner.after(ms, label, fire)
      }
      func animate(_ ms: Int64, _ label: String, _ frame: @escaping @MainActor (Double) -> Void) -> Cancel {
        inner.animate(ms, label, frame)
      }
      func onFrame(_ f: @escaping @MainActor () -> Void) -> Cancel { inner.onFrame(f) }
      func stopwatch() -> @Sendable () -> Double { inner.stopwatch() }
    }
    let clock = Bare()
    var pulses = 0
    let cancel = clock.decorate { pulses += 1 }
    for _ in 0..<3 { #expect(clock.inner.fireNext()) }
    #expect(pulses == 3)
    cancel.cancel()
    _ = clock.inner.fireNext()
    #expect(pulses == 3 && !clock.inner.fireNext())
  }

  @Test func theStopwatchRunsInRealMilliseconds() {
    let elapsed = FakePlatform().platform.clock.stopwatch()
    Thread.sleep(forTimeInterval: 0.02)
    let ms = elapsed()
    #expect(ms >= 19 && ms < 5000)
  }
}
