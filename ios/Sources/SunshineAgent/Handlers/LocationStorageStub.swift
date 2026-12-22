import SunshineCore
import SunshineData
import SunshinePlatform

/// Commands to the stub that the self-test of the storage steps needs beside `StubApp`'s own; each
/// writes its result to `#stub-log`:
///
///     read <settings|local> <key>   the value under a key of a store: its text or number, `unreadable`
///                                   for bytes, `nothing` without one
///     free                          the free storage in MiB
///     clear <places|tiles>          a removal through `checkpoint`: `cleared` or `not cleared`
///     use <kind> <z/x/y>            reads a kept tile through the app's tile store: its bytes, or `no tile`
enum LocationStorageStub {
  /// False: the command is the stub's own.
  @MainActor
  static func run(_ command: String, _ agent: Agent) async throws -> Bool {
    guard let app = agent.app as? StubApp else { return false }
    let words = command.split(separator: " ").map(String.init)
    let storage = agent.platform.storage
    let result: String
    switch words.first {
    case "read" where words.count == 3:
      result = written((words[1] == "local" ? storage.local : storage.settings).value(words[2]))
    case "free" where words.count == 1:
      result = storage.freeBytesForImportantUse.map { "\($0 >> 20) MiB free" } ?? "unknown"
    case "clear" where words == ["clear", "places"] || words == ["clear", "tiles"]:
      do {
        try storage.checkpoint(words[1] == "places" ? .removePlaces : .removeTiles)
        result = "cleared"
      } catch { result = "not cleared" }
    case "use" where words.count == 3:
      guard let kind = TileKind(rawValue: words[1]), let key = TileKey(words[2]) else {
        throw SideError(.refused, "no tile: \(command)")
      }
      let tile = await read(kind, key, agent.platform)
      result = tile.map { "\($0.body?.count ?? 0) bytes" } ?? "no tile"
    default: return false
    }
    try app.hostedCommand("text stub-log \(result)")
    return true
  }

  @MainActor
  private static func read(_ kind: TileKind, _ key: TileKey, _ platform: Platform) async -> KeptTile? {
    let databases = Databases(platform: platform)
    let store = TileStore(platform: platform, database: databases.tiles)
    let tile = await withCheckedContinuation { done in store.read(kind, key) { done.resume(returning: $0) } }
    store.shutDown()
    await withCheckedContinuation { done in databases.close { done.resume() } }
    return tile
  }

  private static func written(_ value: StoredValue?) -> String {
    switch value {
    case nil: "nothing"
    case .bool(let value): "\(value)"
    case .int(let value): "\(value)"
    case .double(let value): "\(value)"
    case .string(let value): value
    case .data: "unreadable"
    }
  }
}
