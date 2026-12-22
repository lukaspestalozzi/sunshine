// What `AppGraph` does with every service of the app (design D4.6). A service that needs none of it
// keeps the empty bodies; so a later package that starts a timer or a request ends it in its own
// file, and `AppGraph` stays as it is.

/// A part of the app that lives as long as its `AppGraph`.
@MainActor public protocol Service: AnyObject {
  /// The app went to the background: only what may go on there goes on (POS-5, REG-5, OVL-7).
  func enteredBackground()
  /// The app is in front again. The zone has been read before (CLOCK-1).
  func enteredForeground()
  /// The system is short of memory: drop what can be had again (decision I15).
  func memoryWarning()
  /// The last call: cancels every timer, request and computation. Nothing calls back after it.
  func shutDown()
}

extension Service {
  public func enteredBackground() {}
  public func enteredForeground() {}
  public func memoryWarning() {}
  public func shutDown() {}
}

/// The listeners of a service, called in the order in which they were added. Unlike a part of the
/// seam, a service may have several.
@MainActor public final class Observers<Value> {
  private var listeners: [@MainActor (Value) -> Void] = []

  public init() {}

  public func add(_ f: @escaping @MainActor (Value) -> Void) { listeners.append(f) }
  public func tell(_ value: Value) { for f in listeners { f(value) } }
  public func removeAll() { listeners = [] }
}

extension Observers where Value == Void {
  public func tell() { tell(()) }
}
