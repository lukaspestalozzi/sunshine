// The app's two databases (design D4.2): each is opened once, here, and shared by the services that
// keep their tables in it.
import SunshinePlatform

@MainActor public final class Databases {
  /// Kept tiles, regions and their claims; nil when it cannot be opened: the app then works without
  /// keeping anything (REG-1, STATE-4). A damaged file has been made anew: the regions went with their
  /// tiles, so the list claims none that is lost.
  public let tiles: SQLiteDatabase?
  /// Saved places, answers and recent entries.
  public let places: SQLiteDatabase?

  private let tasks: any Tasks

  public init(platform: Platform) {
    tasks = platform.tasks
    tiles = try? platform.storage.database("tiles.sqlite")
    places = try? platform.storage.database("places.sqlite")
  }

  /// Closes both after every job that was asked for before, and calls `done` when no file is open.
  public func close(_ done: @escaping @MainActor () -> Void) {
    let open = [tiles, places].compactMap { $0 }
    guard !open.isEmpty else { return tasks.main("databases closed", done) }
    var left = open.count
    for database in open {
      tasks.io(
        "close \(database.name)", database, { $0.close() },
        then: {
          left -= 1
          if left == 0 { done() }
        })
    }
  }
}
