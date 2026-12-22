import Foundation
import SunshineAgent
import SunshineCore

/// The steps of STEPS 6.6 but 51, 52 and 54, which are in `Base.swift`, and step 2. What the
/// simulator cannot do itself is in the table of design D6.6; what the model cannot do is `model:
/// false` in `ios/harness/steps/device-lifecycle.json`. Package 09.
extension Registry {
  mutating func deviceLifecycle() {
    define(2, "zone") { world, _, args in try await world.setZone(try args.text(0)) }
    deviceWindow()
    deviceSettings()
    lifecycle()
    selftestReadings()
  }

  private mutating func deviceWindow() {
    define(44, "n", "n", "insets") { world, _, args in
      guard !args.has(2) else { throw StepError("only the web states insets: an app has its system's (step 44)") }
      try await world.setWindow(width: try args.number(0), height: try args.number(1))
      try await world.settleSecond()
    }
    define(45) { world, _, args in
      guard let orientation = Orientation(rawValue: args.word(0)) else {
        throw StepError("no orientation: \(args.word(0))")
      }
      try await world.rotate(to: orientation)
      try await world.settleSecond()
    }
    define(210, "n") { world, device, args in
      guard world.launches.isEmpty else { throw StepError("the display's density is stated before the launch") }
      let (scale, stated) = (try await device.system.displayScale(), try args.number(0))
      guard scale == stated else {
        throw StepError("the display has \(scale) pixels per pt: a scenario states only its simulator's (step 210)")
      }
    }
    define(251, "n", "n") { world, _, args in
      try await world.resizeOnIPad(aboutWidth: try args.number(0), height: try args.number(1))
      try await world.settleSecond()
    }
  }

  private mutating func deviceSettings() {
    define(46, "n") { _, device, args in
      let size = DynamicType.nearest(to: try args.number(0))
      let given = try await device.system.setTextSize(percent: try args.number(0))
      guard abs(given - size.percent) < 0.1 else {
        throw StepError("the device has a text of \(given) %, not \(size.category) with \(size.percent) %")
      }
    }
    define(48, "setting") { world, device, args in
      guard let setting = DeviceSetting(rawValue: try args.raw(0)) else {
        throw StepError("no setting: \(try args.raw(0))")
      }
      let isOn = args.word(0) == "on"
      try await device.system.set(setting, on: isOn)
      // The seam keeps these two for every later process of the app as well.
      switch setting {
      case .reduceMotion: try await world.tell(SystemCommand.reduceMotion(isOn))
      case .screenReader: try await world.tell(SystemCommand.screenReader(isOn))
      case .darkMode, .twelveHourClock: break
      }
    }
    define(49, "text") { _, device, args in try await device.system.setLanguage(try args.text(0)) }
  }

  private mutating func lifecycle() {
    define(55) { world, _, _ in try await world.leave() }
    define(56) { world, _, _ in try await world.comeBack() }
    define(57) { world, _, args in try await world.turnScreen(on: args.word(0) == "on") }
    define(58) { world, _, _ in try await world.processEnds() }
    define(59) { world, _, _ in try await world.end(.endedInBackground) }
    define(60) { world, _, _ in try await world.restartDevice() }
    define(61, "key") { world, _, args in
      let kind: TileKind = args.word(0) == "map" ? .map : .elevation
      try await world.endProcess(atTile: StoringTile(kind: kind, key: try args.key(0), losesPower: false))
    }
    define(209) { world, _, _ in try await world.updateApp() }
    define(219, "key") { world, _, args in
      let kind: TileKind = args.word(0) == "map" ? .map : .elevation
      try await world.endProcess(atTile: StoringTile(kind: kind, key: try args.key(0), losesPower: true))
    }
    define(255) { world, _, _ in try await world.stopBackgroundDownload() }
  }

  /// The self-test's own steps: what UIKit says of the settings that no stub can show, such as `text
  /// size AccessibilityL` or `reduced motion`, and the device of its appearance, which UIKit keeps from an
  /// app that declares the light one alone (round 9). The model has neither.
  private mutating func selftestReadings() {
    defineOwn(9046, "UIKit gives the app {text}") { _, device, args in
      guard case .texts(let texts) = try await device.side.read(.other(name: "harness-device", values: [])),
        let json = texts.first, let reading = try? JSONDecoder().decode(DeviceReading.self, from: Data(json.utf8))
      else { throw StepError("the harness app gave no reading of the device") }
      let given = [
        "text size \(reading.textSize)", reading.reduceMotion ? "reduced motion" : "full motion",
      ]
      let expected = try args.text(0)
      guard given.contains(expected) else { throw StepError("it gives \(given.joined(separator: ", "))") }
    }
    defineOwn(9048, "the device's appearance is {text}") { _, device, args in
      let found = try await device.system.isDark() ? "dark" : "light"
      guard try found == args.text(0) else { throw StepError("it is \(found)") }
    }
  }
}
