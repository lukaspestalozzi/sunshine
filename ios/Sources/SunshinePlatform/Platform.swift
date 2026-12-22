// The seam (design D5.1): every effect that a test must control goes through one value,
// `Platform`, which `App/main.swift` builds once and `AppGraph` holds. `SunshineApple` holds the
// real parts, `SunshineAgent` the simulated ones, `Testing.swift` a fake one for unit tests.
//
// What holds for every part: a callback runs on the main actor, never inside the call that asked
// for it, and never after its `Cancel` was cancelled on the main actor. A part that takes a
// listener (`onChange` and the like) keeps one: a later call replaces the one before.

/// Everything that the app has of the device and of the world outside it.
public struct Platform: Sendable {
  public var clock: any Clock
  public var tasks: any Tasks
  public var http: any HttpEngine
  public var connectivity: any ConnectivitySource
  public var storage: any Storage
  public var location: any LocationSystem
  public var background: any BackgroundWork
  public var system: any SystemServices
  /// What the app reports to a harness; nil in the delivered app.
  public var hook: (any Hook)?

  public init(
    clock: any Clock, tasks: any Tasks, http: any HttpEngine, connectivity: any ConnectivitySource,
    storage: any Storage, location: any LocationSystem, background: any BackgroundWork,
    system: any SystemServices, hook: (any Hook)? = nil
  ) {
    self.clock = clock
    self.tasks = tasks
    self.http = http
    self.connectivity = connectivity
    self.storage = storage
    self.location = location
    self.background = background
    self.system = system
    self.hook = hook
  }
}
