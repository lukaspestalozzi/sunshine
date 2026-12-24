// The device's timers and time zone (design D5.7).
import SunshineApple
import SunshineCore
import SunshinePlatform
import XCTest

final class ClockTests: XCTestCase {
  @MainActor func testTimersFireInTheOrderInWhichTheyAreDue() {
    let clock = DeviceClock()
    var fired: [String] = []
    let last = expectation(description: "the last timer")
    let elapsed = clock.stopwatch()
    clock.after(120, "last") {
      fired.append("last")
      XCTAssertGreaterThanOrEqual(elapsed(), 120)
      last.fulfill()
    }
    clock.after(60, "first of two") { fired.append("first of two") }
    clock.after(60, "second of two") { fired.append("second of two") }
    let cancelled = clock.after(30, "cancelled") { fired.append("cancelled") }
    clock.after(-5, "at once") { fired.append("at once") }
    XCTAssertEqual(fired, [], "a timer fired inside the call")
    cancelled.cancel()
    wait(for: [last], timeout: 10)
    XCTAssertEqual(fired, ["at once", "first of two", "second of two", "last"])
  }

  /// NETW-9: a wait of a minute has passed when the device has slept for an hour.
  @MainActor func testATimerThatBecameDueInASleepFiresAtTheReturn() {
    let real = continuousStopwatch()
    let slept = Guarded(0.0)
    let clock = DeviceClock(elapsed: { real() + slept.with { $0 } })
    var fired: [String] = []
    let due = expectation(description: "the timers that are due")
    clock.after(60_000, "a pause") { fired.append("a pause") }
    clock.after(3_000_000, "a later one") {
      fired.append("a later one")
      due.fulfill()
    }
    let after = clock.after(7_200_000, "not yet") { fired.append("not yet") }
    slept.with { $0 = 3_600_000 }
    clock.refreshZone()
    XCTAssertEqual(fired, [], "a timer fired inside the call")
    wait(for: [due], timeout: 10)
    XCTAssertEqual(fired, ["a pause", "a later one"])
    after.cancel()
  }

  func testNowIsTheDevicesTime() {
    let before = Date().timeIntervalSince1970 * 1000
    let now = Double(DeviceClock().now.ms)
    XCTAssertLessThanOrEqual(abs(now - before), 5000)
  }

  /// A whole year in Zurich: summer time from 30 March 2025, 01:00 UTC, to 26 October 2025, 01:00 UTC.
  func testTheChangesOfSummerTime() throws {
    let zone = DeviceZone(try XCTUnwrap(TimeZone(identifier: "Europe/Zurich")))
    let start = Instant(ms: 1_735_686_000_000)
    let summer = Instant(ms: 1_743_296_400_000)
    let winter = Instant(ms: 1_761_440_400_000)
    let end = Instant(ms: 1_767_222_000_000)
    XCTAssertEqual(zone.id, "Europe/Zurich")
    XCTAssertEqual(zone.transitions(from: start, to: end), [summer, winter])
    XCTAssertEqual(zone.transitions(from: summer, to: winter), [summer], "the start counts, the end does not")
    XCTAssertEqual(zone.offsetSeconds(at: summer - 1), 3600)
    XCTAssertEqual(zone.offsetSeconds(at: summer), 7200)
  }

  /// Samoa left out 30 December 2011: a change of the zone that is no summer time.
  func testAChangeOfTheZoneItself() throws {
    let zone = DeviceZone(try XCTUnwrap(TimeZone(identifier: "Pacific/Apia")))
    let change = Instant(ms: 1_325_239_200_000)
    XCTAssertEqual(zone.transitions(from: change - 86_400_000, to: change + 86_400_000), [change])
    XCTAssertEqual(zone.offsetSeconds(at: change) - zone.offsetSeconds(at: change - 1), 86_400)
  }
}
