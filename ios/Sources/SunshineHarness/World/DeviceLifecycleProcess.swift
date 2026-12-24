import SunshineAgent
import SunshineCore

// What happens to the app's process and to the device around it (steps 55 to 61, 209, 219 and 255).
// Trust-critical (QA-8).

extension World {
  private static let screenKey = "device-lifecycle.screen-is-off"
  /// Whether the screen went off over the app, which then comes back with the screen.
  private var screenIsOffOverTheApp: Bool? {
    get { extras[Self.screenKey] as? Bool }
    set { extras[Self.screenKey] = newValue }
  }

  /// Step 57, modelled as steps 55 and 56 (design D6.6): the app sees the same events of its scene. An
  /// app that was not in front stays where it was.
  func turnScreen(on: Bool) async throws {
    guard on != (screenIsOffOverTheApp == nil) else {
      throw StepError("the screen is \(on ? "on" : "off") already")
    }
    if on {
      let wasInFront = screenIsOffOverTheApp == true
      screenIsOffOverTheApp = nil
      if wasInFront, life != .inFront { try await comeBack() }
    } else {
      let isInFront = life == .inFront
      if isInFront { try await leave() }
      screenIsOffOverTheApp = isInFront
    }
  }

  /// Step 58: the process ends without a word to the app. In the background that is step 59, and the
  /// system has the scene's state for the return. In front it has none (spike S4), and the scenario
  /// checks nothing that depends on it.
  func processEnds() async throws { try await end(life == .inBackground ? .endedInBackground : .killed) }

  /// Steps 61 and 219: the process ends in the app's next write of the tile.
  func endProcess(atTile tile: StoringTile) async throws { try await tell(StorageCommand.endProcess(at: tile)) }

  /// Step 60. What the next start restores is iOS's decision (G5).
  func restartDevice() async throws {
    if isRunning { try await end(.killed) }
    try await device.system.restart()
    screenIsOffOverTheApp = nil
  }

  /// Step 209. The start after an update is a launch (step 51).
  func updateApp() async throws {
    guard !isRunning else { throw StepError("the app is updated while it is closed, and it runs") }
    try await device.system.installUpdate()
    systemHoldsState = false
  }

  /// Step 255.
  func stopBackgroundDownload() async throws {
    guard life == .inBackground else { throw StepError("the app is not in the background") }
    try await tell(BackgroundCommand.stop)
  }
}
