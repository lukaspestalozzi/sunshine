import Foundation
import SunshineAgent
import SunshineCore

// The driver's only way to the app (design D6.1, D6.2). A step definition is written against
// `Device` and the world and never asks which device it runs on. What a device cannot do throws
// `SideError(.notOnThisDevice, reason)`, which makes the scenario `not run`, never passed (QA-3).
//
// Every member that a step of STEPS section 6 needs is here, with the steps that use it, so that
// the packages of the steps (06 to 13) and of the simulator (42) change no signature. Lengths are
// in pt of the window; S never moves by a member of this file.

public protocol Device: Sendable {
  var kind: DeviceKind { get }
  /// The agent in the app's process: the seam's world, the readings through the hook, the works.
  var side: any Side { get }
  /// Fingers, text and keys.
  var touch: any Touch { get }
  /// What the screen shows.
  var screen: any Screen { get }
  /// The device around the app: its window, settings, dialogs, the installed app.
  var system: any DeviceSystem { get }
  /// The app's process.
  var process: any AppProcess { get }
  /// What the device has spent its time on since the last call, for the report's times; empty where
  /// nothing is worth it.
  func spent() -> String
}

extension Device {
  public func spent() -> String { "" }
}

public enum DeviceKind: Hashable, Sendable, CustomStringConvertible {
  case model
  /// Such as `iOS 27.0` and `iPhone 17`.
  case simulator(runtime: String, type: String)

  public var isModel: Bool { self == .model }
  public var description: String {
    switch self {
    case .model: "model"
    case .simulator(let runtime, let type): "\(type), \(runtime)"
    }
  }
}

// MARK: Touch (6.7 to 6.9)

public protocol Touch: Sendable {
  /// Taps at a point: `count` 2 is a double tap (67), `fingers` 2 a two-finger tap. 68, 78, 79, 82,
  /// 88, 94 to 97.
  func tap(_ p: ScreenPoint, count: Int, fingers: Int) async throws
  /// Moves fingers along timed paths, one path per finger, and lifts them at the paths' ends. A path
  /// whose last two points are the same place, at least 100 ms apart, ends without a fling. 62 to
  /// 66, 69, 74, 75, 77, 80, 81, 83, 89, 98, 99, 250.
  func path(_ fingers: [[TimedPoint]]) async throws
  /// A pinch by the scale about a point (66).
  func pinch(about p: ScreenPoint, scale: Double) async throws
  /// Two fingers turn about a point (69).
  func rotate(about p: ScreenPoint, degrees: Double) async throws
  /// Two fingers move up or down together (69).
  func tilt(about p: ScreenPoint, by dy: Double) async throws
  /// Types into the focused field, one character at a time (84, 94).
  func type(_ text: String) async throws
  /// Replaces the focused field's whole text in one change (85).
  func replaceText(with text: String) async throws
  /// Where the thumb of the slider with these bounds stands at its first stop, at its last one and now;
  /// nil: the device does not know it (89).
  func track(ofSliderIn frame: ScreenRect) async throws -> SliderTrack?
  /// How many pt of a drag a list keeps to itself before it scrolls (98, 99).
  var listSlop: Double { get }
  /// Presses a key on the focused element (86).
  func key(_ k: Key) async throws
  /// Sets the open date dialog's date with its own controls, without confirming (92, 95).
  func pick(date: CivilDate) async throws
  /// Sets the open clock dialog's hour and minute, without confirming (93, 96).
  func pick(time: WallTime) async throws
}

extension Touch {
  public func track(ofSliderIn frame: ScreenRect) async throws -> SliderTrack? { nil }
  public var listSlop: Double { 0 }
}

/// The middle of a slider's thumb across the window, in pt, and the height at which it stands.
public struct SliderTrack: Sendable, Hashable {
  public var first, last, now, y: Double
  public init(first: Double, last: Double, now: Double, y: Double) {
    (self.first, self.last, self.now, self.y) = (first, last, now, y)
  }
}

/// The keys of step 86, by the names of STEPS.
public enum Key: String, Sendable, CaseIterable {
  case tab = "Tab"
  case shiftTab = "Shift+Tab"
  case enter = "Enter"
  case space = "Space"
  case escape = "Escape"
  case backspace = "Backspace"
  case arrowLeft = "ArrowLeft"
  case arrowRight = "ArrowRight"
  case arrowUp = "ArrowUp"
  case arrowDown = "ArrowDown"
  case plus = "+"
  case equals = "="
  case minus = "-"
}

// MARK: Screen (6.10, 6.11, 6.15)

public protocol Screen: Sendable {
  /// Every element of the current screen, dialogs, the keyboard and the system's alerts included, in
  /// reading order; the first one is the window. 79 to 139 and 185 to 188 read it.
  func snapshot() async throws -> [ElementSnapshot]
  /// The window as it is now (44, 45, 101, 128 to 131, 251).
  func window() async throws -> WindowMetrics
  /// A PNG of the screen for the report and the gallery; no step judges it.
  func screenshot() async throws -> Data
}

/// One element as an assistive technology sees it. The harness finds elements in the list with
/// `Snapshot` (`World/Snapshot.swift`).
public struct ElementSnapshot: Sendable, Hashable {
  /// The test id without `#`; empty when it has none.
  public var id = ""
  /// The role by STEPS 3.3 without its article: `button`, `switch`, `slider`, `adjustable control`,
  /// `link`, `heading`, `text field`, `group of single choices`; or `text`, `image`, `group`, `page`,
  /// `dialog`, `option`, `window`, `keyboard`, `alert` (187, 118 to 120).
  public var role = ""
  /// The visible bounds, shadows aside (124 to 134, 226 to 229).
  public var frame = ScreenRect(x: 0, y: 0, width: 0, height: 0)
  /// The area that reacts to a touch, when it is larger than the bounds (127, 129, 130, 229).
  public var touchFrame: ScreenRect?
  /// Its own visible text without its children's; a field's placeholder while it is empty (3.4).
  public var text = ""
  /// The parts of the own text that stand on lines of their own (104).
  public var lines: [String] = []
  /// The accessible name and value (185, 186).
  public var name = ""
  public var value = ""
  /// The names of its accessibility actions (188).
  public var actions: [String] = []
  public var isEnabled = true
  public var isSelected = false
  /// A switch's state; nil for everything else (88, 108).
  public var isOn: Bool?
  /// On the current screen and not hidden, also where it is scrolled out of view (100).
  public var isShown = true
  /// Not covered by another element at its centre (101); a device that cannot tell says true.
  public var isUncovered = true
  public var hasFocus = false
  /// The text inside it that is a link, with its bounds (79 with a second target).
  public var links: [Link] = []
  /// Where it scrolls (98, 99, 133, 134, 250); nil when it does not.
  public var scroll: Scroll?
  /// A slider's stops by their value texts, where the device knows them (89).
  public var stops: [String] = []
  /// The indices of its children in the snapshot, in reading order.
  public var children: [Int] = []

  public init() {}

  public struct Link: Sendable, Hashable {
    public var text: String
    public var frame: ScreenRect
    public init(text: String, frame: ScreenRect) {
      self.text = text
      self.frame = frame
    }
  }

  public struct Scroll: Sendable, Hashable {
    public var offset: Double
    public var contentHeight: Double
    public var visibleHeight: Double
    /// Where the list shows its rows, where the device knows it: the element that scrolls may be larger.
    public var area: ScreenRect?
    public init(offset: Double, contentHeight: Double, visibleHeight: Double, area: ScreenRect? = nil) {
      self.area = area
      self.offset = offset
      self.contentHeight = contentHeight
      self.visibleHeight = visibleHeight
    }
  }
}

// MARK: The device around the app (6.4 to 6.6, 6.14)

public protocol DeviceSystem: Sendable {
  /// Makes the device ready for the next scenario: what the last one changed of the device goes back
  /// to STEPS 4.1, and the window is the one of the scenario's tag (D6.5 point 6). Throws
  /// `notOnThisDevice` for a window that this device does not have.
  func prepare(window: WindowMetrics) async throws
  /// After a run's last scenario: gives the device back as `prepare` does, for the next run on it, which does
  /// not know what this one changed.
  func putBack() async throws

  /// Steps 44 and 251. `aboutThatSize`: the nearest one that the iPad gives.
  func setWindow(width: Double, height: Double, aboutThatSize: Bool) async throws
  /// Step 45.
  func rotate(to o: Orientation) async throws
  /// Step 46. Gives the text size that the device has now, in percent: the nearest one it offers.
  func setTextSize(percent: Double) async throws -> Double
  /// Step 48. Reduce motion and the screen reader also reach the seam, through this member.
  func set(_ setting: DeviceSetting, on: Bool) async throws
  /// What the device itself says after step 48; the app's own appearance is always light (LOOK-1).
  func isDark() async throws -> Bool
  /// Step 49, such as `German (Switzerland)`. Read at the process's start.
  func setLanguage(_ name: String) async throws
  /// Step 210 compares it.
  func displayScale() async throws -> Double

  /// Step 26 before the launch and after it, and what step 29's answer amounts to. nil access is
  /// `not decided`.
  func setLocationAccess(_ access: LocationAccessState) async throws
  /// Steps 31, 118, 256: the system's location question, when it is open.
  func locationDialog() async throws -> LocationDialog?
  /// Step 29.
  func answerLocationDialog(_ answer: LocationDialogAnswer) async throws

  /// Step 55, and 57 `off`: the app leaves the front; returns when its state is kept.
  func leaveApp() async throws
  /// Step 56, and 57 `on`: the user comes back to the app. Where the process has ended, it starts
  /// again and the system gives it the state that it kept.
  func returnToApp() async throws
  /// Step 162.
  func appIsInFront() async throws -> Bool

  /// Step 42: the app is removed and installed again; it is not running.
  func clearData() async throws
  /// Step 43.
  func clearCache() async throws
  /// Step 209: a newer build of the app is installed over this one; it is not running.
  func installUpdate() async throws
  /// Step 60: the device restarts; the app is not running.
  func restart() async throws

  /// Step 119.
  func keyboardIsShown() async throws -> Bool
  /// Steps 31 and 182: the titles of the system's open questions but the one for the location. The app
  /// declares no other use that iOS asks about, so such a question would be the one for notifications.
  func otherAlerts() async throws -> [String]
  /// Step 182: the texts of the notifications that the app shows.
  func notifications() async throws -> [String]
  /// Steps 183, 204, 263.
  func installedApp() async throws -> InstalledApp
  /// Step 259: whether a backup of the device would hold a file with such data.
  func backupHolds(_ data: KeptData) async throws -> Bool
}

extension DeviceSystem {
  /// A device that ends with its run leaves nothing behind.
  public func putBack() async throws {}
}

public enum Orientation: String, Sendable, CaseIterable { case portrait, landscape }

/// STEPS 3.3's `{setting}`.
public enum DeviceSetting: String, Sendable, CaseIterable {
  case reduceMotion = "reduce-motion setting"
  case screenReader = "screen reader"
  case darkMode = "dark mode"
  case twelveHourClock = "12-hour clock"
}

/// STEPS 3.3's `{access}` on iOS.
public enum LocationAccessState: String, Sendable, CaseIterable {
  case notDecided = "not decided"
  case precise
  case approximate
  case preciseForThisSessionOnly = "precise for this session only"
  case refusedForGood = "refused for good"
}

/// STEPS 3.3's `{answer}` on iOS.
public enum LocationDialogAnswer: String, Sendable, CaseIterable {
  case precise = "allows precise access"
  case approximate = "allows approximate access"
  case once = "allows access once"
  case refuses = "refuses for good"
}

public struct LocationDialog: Sendable, Hashable {
  /// The purpose text of APPLE-2, as the dialog shows it.
  public var text: String
  public var offersPreciseAndApproximate: Bool
  public init(text: String, offersPreciseAndApproximate: Bool) {
    self.text = text
    self.offersPreciseAndApproximate = offersPreciseAndApproximate
  }
}

public struct InstalledApp: Sendable, Hashable {
  public var bundleIdentifier: String
  public var name: String
  public var version: String
  /// Such as `26.0`.
  public var lowestSystem: String
  /// The keys of its `Info.plist`.
  public var declaredKeys: [String]
  public init(bundleIdentifier: String, name: String, version: String, lowestSystem: String, declaredKeys: [String]) {
    self.bundleIdentifier = bundleIdentifier
    self.name = name
    self.version = version
    self.lowestSystem = lowestSystem
    self.declaredKeys = declaredKeys
  }
}

/// STEPS 3.3's `{kept}`.
public enum KeptData: String, Sendable, CaseIterable {
  case savedPlaces = "the saved places"
  case storedTiles = "the stored tiles"
  case offlineRegions = "the offline regions"
  case settings = "the settings"
}

// MARK: The process (6.6)

public protocol AppProcess: Sendable {
  /// Whether a process of the app is there. Between scenarios it is: the app is not launched in it.
  var isRunning: Bool { get async }
  /// Starts the process if it has ended, up to the agent's first message; the app itself is launched
  /// by `Side.launch`. The driver then gives it the world with `Side.resume`.
  func start() async throws
  /// Ends the process, or only the app in it where the kind allows that.
  func end(_ how: EndKind) async throws
  /// Why the process that has started did not get back the state that the system had taken of the app
  /// before; nil where it has it, or where nothing says that the system must have kept it.
  func missingState() async throws -> String?
  /// Whether the system still has the process, also where its link is gone; nil where nobody can say.
  var isAlive: Bool? { get async }
}

extension AppProcess {
  func missingState() async throws -> String? { nil }
  var isAlive: Bool? { get async { await isRunning } }
}

public enum EndKind: String, Sendable, CaseIterable {
  /// Step 54: the user closes the app; the system forgets its state.
  case closedByUser
  /// Step 58: the system ends the process, without telling the app; it keeps what it holds.
  case killed
  /// Step 59: the app has left the front and its state is kept; then the process ends.
  case endedInBackground
  /// Step 61: the process ends in the middle of a write that waits for it.
  case whileStoring
  /// Step 219: as `whileStoring`, and what is not on the medium is lost; then the device restarts.
  case powerLoss
  /// The harness's own: the last scenario left something behind, or a step reached its limit.
  case discarded
}
