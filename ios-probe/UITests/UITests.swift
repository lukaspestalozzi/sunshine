import XCTest

@MainActor final class UITests: XCTestCase {
  let app = XCUIApplication()
  let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  override func setUp() { continueAfterFailure = true }
  func log(_ s: String) { print("PROBE \(s)") }
  func text(_ id: String) -> String { app.staticTexts[id].waitForExistence(timeout: 5) ? app.staticTexts[id].label : "(missing)" }
  // The Mac's own simctl, through a server on the runner: the simulator shares its network.
  @discardableResult func host(_ cmd: String) -> String {
    var r = URLRequest(url: URL(string: "http://127.0.0.1:8099/")!); r.httpMethod = "POST"; r.httpBody = cmd.data(using: .utf8); r.timeoutInterval = 60
    let e = expectation(description: "host"); nonisolated(unsafe) var out = "no answer"
    URLSession.shared.dataTask(with: r) { d, _, err in out = d.map { String(decoding: $0, as: UTF8.self) } ?? "\(err!)"; e.fulfill() }.resume()
    wait(for: [e], timeout: 70); return out
  }
  func time(_ name: String, _ n: Int = 1, _ f: () -> Void) { let t = Date(); f(); log("time \(name) ms/each \(Int(Date().timeIntervalSince(t) * 1000) / n)") }

  func test1Speed() {
    time("launch+read+tap+read", 10) { for _ in 0..<10 { app.launch(); _ = text("n"); app.buttons["add"].tap(); _ = text("n") } }
    time("read", 20) { for _ in 0..<20 { _ = app.staticTexts["n"].label } }
    time("tap", 10) { for _ in 0..<10 { app.buttons["add"].tap() } }
    time("snapshot tree", 10) { for _ in 0..<10 { _ = try? app.snapshot() } }
    time("screenshot", 10) { for _ in 0..<10 { _ = app.screenshot() } }
    time("host round trip", 5) { for _ in 0..<5 { host("true") } }
    log("size \(text("size")) heading \(text("heading"))")
  }
  func test2Restoration() {
    app.launch(); app.buttons["add"].tap(); app.buttons["add"].tap(); log("restore before \(text("n"))")
    XCUIDevice.shared.press(.home); sleep(2); app.terminate(); sleep(1); app.activate()
    log("restore: home, terminate(), activate: \(text("n"))")
    app.buttons["add"].tap(); log("before \(text("n"))"); XCUIDevice.shared.press(.home); sleep(2)
    log(host("xcrun simctl terminate booted com.sunshine.probe")); sleep(1); app.activate()
    log("restore: home, simctl terminate, activate: \(text("n"))")
    app.buttons["add"].tap(); log("before \(text("n"))"); XCUIDevice.shared.press(.home); sleep(2)
    log(host("pkill -9 -f Probe.app/Probe; echo $?")); sleep(1); app.activate()
    log("restore: home, SIGKILL, activate: \(text("n"))")
    app.buttons["add"].tap(); log("before \(text("n"))"); app.terminate(); app.activate()
    log("restore: terminate in front, activate: \(text("n"))")
    // The user's close in the app switcher.
    app.buttons["add"].tap(); log("before \(text("n"))"); XCUIDevice.shared.press(.home); sleep(2)
    let b = board.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.995))
    b.press(forDuration: 0.05, thenDragTo: board.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6)), withVelocity: .slow, thenHoldForDuration: 1.5)
    sleep(2); add(XCTAttachment(screenshot: XCUIScreen.main.screenshot()))
    let card = board.descendants(matching: .any).matching(NSPredicate(format: "identifier CONTAINS 'com.sunshine.probe'")).firstMatch
    log("switcher card exists \(card.exists)")
    if card.exists { card.swipeUp(velocity: .fast); sleep(2) }
    log("after swipe state \(app.state.rawValue)"); app.activate(); log("restore: closed in switcher: \(text("n"))")
  }
  func test3Location() {
    host("xcrun simctl privacy booted reset location com.sunshine.probe"); host("xcrun simctl location booted set 46.6863,7.8632")
    app.launch(); app.buttons["ask"].tap(); sleep(2)
    let a = board.alerts.firstMatch; log("dialog \(a.waitForExistence(timeout: 5)) label \(a.label)")
    if a.exists { log("texts \(a.staticTexts.allElementsBoundByIndex.map(\.label)) buttons \(a.buttons.allElementsBoundByIndex.map(\.label))") }
    add(XCTAttachment(screenshot: XCUIScreen.main.screenshot()))
    let precise = a.buttons.matching(NSPredicate(format: "label CONTAINS 'Precise'")).firstMatch
    if precise.exists { precise.tap(); sleep(1); log("precise now \(a.buttons.allElementsBoundByIndex.map(\.label))") }
    if a.buttons["Allow While Using App"].exists { a.buttons["Allow While Using App"].tap() }
    sleep(4); log("approximate: access \(text("access")) position \(text("position"))")
    time("simctl location set") { host("xcrun simctl location booted set 46.5000,8.0000") }
    sleep(3); log("moved: \(text("position"))")
    for v in ["revoke", "grant", "reset"] { log(v + host("xcrun simctl privacy booted \(v) location com.sunshine.probe; echo rc $?")); sleep(2); log("\(v): state \(app.state.rawValue)"); app.activate(); log("\(v): access \(text("access")) \(text("position"))") }
  }
  func test4ContinuedTask() {
    app.launch(); app.buttons["submit"].tap(); sleep(3); log("task \(text("task"))")
    XCUIDevice.shared.press(.home); sleep(15); add(XCTAttachment(screenshot: XCUIScreen.main.screenshot())); app.activate(); log("task after 15 s in background \(text("task"))")
  }
  func test5DeviceSettings() {
    app.launch()
    let h0 = app.staticTexts["Body"].frame.height
    log(host("xcrun simctl ui booted content_size accessibility-extra-extra-extra-large; echo rc $?")); sleep(1)
    log("dynamic type live: \(h0) -> \(app.staticTexts["Body"].frame.height)"); host("xcrun simctl ui booted content_size large")
    time("rotate") { XCUIDevice.shared.orientation = .landscapeLeft; sleep(1) }; log("landscape \(text("size"))"); XCUIDevice.shared.orientation = .portrait; sleep(1)
  }
  func test6IPadWindow() {
    app.launch(); sleep(1); log("ipad full \(text("size"))")
    add(XCTAttachment(screenshot: XCUIScreen.main.screenshot()))
    let f = app.windows.firstMatch.frame; log("window \(f)")
    let c = board.coordinate(withNormalizedOffset: .zero)
    c.withOffset(CGVector(dx: f.maxX - 4, dy: f.maxY - 4)).press(forDuration: 0.3, thenDragTo: c.withOffset(CGVector(dx: 410, dy: 1100)))
    sleep(2); log("ipad after corner drag \(text("size"))"); add(XCTAttachment(screenshot: XCUIScreen.main.screenshot()))
  }
}
