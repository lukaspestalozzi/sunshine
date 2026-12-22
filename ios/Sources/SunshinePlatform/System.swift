/// Work that goes on while the app is in the background: APPLE-3's continued-processing task.
public protocol BackgroundWork: Sendable {
  /// Starts a task at the user's tap. `onStop`: the system ends it. nil: the platform refuses, and
  /// the work runs only while the app is in front.
  func begin(title: String, onStop: @escaping @MainActor () -> Void) -> (any BackgroundTask)?
}

/// A running task. After `onStop` or `end` its members do nothing.
public protocol BackgroundTask: Sendable {
  /// What the system shows of the work: its line of text and how much of it is done.
  func report(subtitle: String, done: Int64, total: Int64)
  /// The work has ended, by itself (`success`) or because the user stopped it.
  func end(success: Bool)
}

/// The device's settings that the app follows, and what it asks of the system.
public protocol SystemServices: Sendable {
  var reduceMotion: Bool { get }
  var screenReaderOn: Bool { get }
  /// One of the two above has changed.
  func onSettingsChange(_ f: @escaping @MainActor () -> Void)
  /// Keeps the screen on, or lets it turn off again (CFG-2).
  func keepScreenOn(_ on: Bool)
  /// Opens an address outside the app.
  func open(_ address: String)
  /// Opens the app's page in the Settings app (APPLE-2).
  func openAppSettings()
}
