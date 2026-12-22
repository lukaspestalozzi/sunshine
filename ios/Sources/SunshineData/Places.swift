// Saved places, answers and recent entries in `places.sqlite` (FIND-5, FIND-8). Stub: package 16
// writes the body.
import SunshineCore
import SunshinePlatform

@MainActor public final class Places: Service {
  private let platform: Platform
  private let database: SQLiteDatabase?

  /// `database`: `Databases.places`.
  public init(platform: Platform, database: SQLiteDatabase?) {
    self.platform = platform
    self.database = database
  }

  /// Saves an answer to a text at a bias, both as NETW-7 sends them, and each of its places.
  public func save(answer places: [Place], to text: String, bias: LatLon, receivedAt: Instant) {}

  /// The saved answer to a text at a bias that is younger than `maxAgeMs`; nil when there is none.
  public func answer(
    to text: String, bias: LatLon, maxAgeMs: Int64, _ done: @escaping @MainActor ([Place]?) -> Void
  ) {
    platform.tasks.main("a saved answer") { done(nil) }
  }

  /// The saved places that match the typed words, the nearest to `near` first.
  public func matching(_ words: String, near: LatLon, _ done: @escaping @MainActor ([Place]) -> Void) {
    platform.tasks.main("saved places") { done([]) }
  }

  /// The recent entries, the most recent first.
  public func recent(_ done: @escaping @MainActor ([RecentEntry]) -> Void) {
    platform.tasks.main("recent entries") { done([]) }
  }

  /// Records a recent entry (FIND-8).
  public func record(_ entry: RecentEntry) {}

  /// Removes places, answers and recent entries. `done`: whether all are gone.
  public func clear(_ done: @escaping @MainActor (Bool) -> Void) {
    platform.tasks.main("clear the saved places") { done(true) }
  }
}
