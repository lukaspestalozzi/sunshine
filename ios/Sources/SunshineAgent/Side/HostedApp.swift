import Foundation
import SunshineCore
import SunshinePlatform

// What the agent runs: Sunshine itself or the stub of the self-test, behind the same protocols, so
// that everything of the harness works on both. The protocols follow `Element` and `AppGraph`
// (design D4.5, D4.6) member by member; `Element` conforms with a few computed properties.

/// An element of the screen, as `SunshinePresentation.Element` gives it.
@MainActor public protocol HostedElement: AnyObject {
  /// The test id without `#`; empty when it has none.
  var hostedID: String { get }
  /// `Element.Role`'s raw value: text, button, toggle, slider, adjustable, link, heading, field,
  /// choiceGroup, option, image, group, page, dialog.
  var hostedRole: String { get }
  var hostedIsShown: Bool { get }
  var hostedText: String { get }
  var hostedLines: [String] { get }
  var hostedName: String? { get }
  var hostedValue: String? { get }
  var hostedIsEnabled: Bool { get }
  var hostedIsSelected: Bool? { get }
  var hostedIsOn: Bool? { get }
  var hostedHasFocus: Bool { get }
  var hostedSymbol: String? { get }
  var hostedStates: [String: String] { get }
  var hostedActions: [String] { get }
  /// The texts of the links in its line.
  var hostedLinks: [String] { get }
  /// A slider's stops.
  var hostedStops: [String] { get }
  var hostedChildren: [any HostedElement] { get }

  /// A tap; `Element.onActivate`.
  func hostedActivate()
  /// A named accessibility action; `Element.onAction`.
  func hostedPerform(_ action: String)
  func hostedOpenLink(_ text: String)
  /// The field's text after a change; `FieldElement.onChange`.
  func hostedChangeText(_ text: String)
  func hostedMoveSlider(to stop: Int, letGo: Bool)
}

extension HostedElement {
  public var hostedLines: [String] { hostedText.isEmpty ? [] : [hostedText] }
  public var hostedHasFocus: Bool { false }
  public var hostedLinks: [String] { [] }
  public var hostedStops: [String] { [] }
  public func hostedOpenLink(_ text: String) {}
  public func hostedChangeText(_ text: String) {}
  public func hostedMoveSlider(to stop: Int, letGo: Bool) {}
}

/// The app while it runs, as `AppGraph` gives it.
@MainActor public protocol HostedApp: AnyObject {
  /// The current screen, as `ScreenModel.roots`: the page and, over it, the open dialog.
  var hostedRoots: [any HostedElement] { get }
  /// `.launch`, or the state that `enteredBackground` gave. A state that the app cannot read is an error
  /// here: the delivered app begins with a launch then, which would hide the fault from the tests.
  func hostedStart(restoring saved: Data?) throws
  func hostedEnteredBackground() -> Data
  func hostedEnteredForeground()
  /// What `hostedEnteredBackground` would give, without telling the app that it leaves the front: the
  /// system may ask while the app goes on.
  func hostedSavedState() -> Data
  /// Ends every timer, job, request and database, and then calls `done`.
  func hostedShutDown(_ done: @escaping @MainActor () -> Void)
  func hostedResize(_ window: WindowMetrics)
  /// Where the app's own layout puts an element; nil when only the screen knows (D6.4).
  func hostedFrame(of element: any HostedElement) -> ScreenRect?
  /// Fingers on the element with that test id, `map` or `time-tape`: the door of D5.5. Two paths are
  /// two fingers (steps 66 and 69). The points are in pt of the window; `view`: where the element's own
  /// view stands in it, nil when it fills the window.
  func hostedTouch(_ id: String, _ fingers: [[TimedPoint]], in view: ScreenRect?)
  /// The platform's back: iOS's swipe from the left edge (step 81).
  func hostedBack()
  /// A tap beside the open dialog (step 82).
  func hostedTapOutsideDialog()
  /// A swipe on a notice (step 83).
  func hostedDismiss(_ element: any HostedElement)
  /// A key on a hardware keyboard, by its name in STEPS step 86; false: nothing took it.
  func hostedKey(_ name: String) -> Bool
  /// A reading that this app answers itself; nil leaves it to the handlers of the areas.
  func hostedRead(_ q: SideQuery) -> SideAnswer?
  /// A command of the self-test; only the stub knows any.
  func hostedCommand(_ command: String) throws
}

extension HostedApp {
  public func hostedResize(_ window: WindowMetrics) {}
  public func hostedFrame(of element: any HostedElement) -> ScreenRect? { nil }
  public func hostedTouch(_ id: String, _ fingers: [[TimedPoint]], in view: ScreenRect?) {}
  public func hostedBack() {}
  public func hostedTapOutsideDialog() {}
  public func hostedDismiss(_ element: any HostedElement) {}
  public func hostedKey(_ name: String) -> Bool { false }
  public func hostedRead(_ q: SideQuery) -> SideAnswer? { nil }
  public func hostedCommand(_ command: String) throws {
    throw SideError(.refused, "only the stub takes commands: \(command)")
  }
}

/// How an app is made in this process: Sunshine or the stub.
public struct AppFactory: Sendable {
  public var name: String
  public var make: @MainActor (Platform, WindowMetrics) -> any HostedApp
  /// Writes data in the app's own format, before a launch; false: it does not know such data. The
  /// handlers of the areas are asked first.
  public var seed: @MainActor (Platform, StorageSeed) throws -> Bool

  public init(
    name: String, make: @escaping @MainActor (Platform, WindowMetrics) -> any HostedApp,
    seed: @escaping @MainActor (Platform, StorageSeed) throws -> Bool = { _, _ in false }
  ) {
    self.name = name
    self.make = make
    self.seed = seed
  }
}
