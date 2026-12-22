// The altitude of the crosshair (INFO-1): at every location that the crosshair passes, from the one
// to four elevation tiles of zoom 12 around it. It takes microseconds with the tiles at hand, so it is
// computed on the main thread, which never waits for a tile: the store gives them when they are there.
import SunshineCore
import SunshineData
import SunshinePlatform

/// A value on its way: `…`, the value, or `unknown` (STATE-1).
public enum Loadable<T: Sendable>: Sendable {
  case loading
  case known(T)
  case unknown

  public var value: T? {
    if case .known(let value) = self { return value }
    return nil
  }
}

extension Loadable: Equatable where T: Equatable {}

@MainActor public final class PointAltitude: Service {
  public private(set) var altitude = Loadable<Double>.unknown

  private let elevation: ElevationStore
  private let changes = Observers<Void>()

  private var place: LatLon?
  /// Where the camera rested last.
  private var restedAt: LatLon?
  /// The tiles around the crosshair, and those of them that are there or have failed.
  private var keys: [TileKey] = []
  private var held: [TileKey: TileHeights] = [:]

  /// `compute` is not needed: no thread waits for the tiles, and the rest takes microseconds.
  public init(platform: Platform, compute: Compute, elevation: ElevationStore) {
    self.elevation = elevation
  }

  /// The crosshair is at a location: called at every frame of a movement. With the tiles in memory
  /// the altitude is there before this returns.
  public func moved(to p: LatLon) {
    guard p != place else { return }
    place = p
    let wanted = altitudeTiles(at: p)
    if wanted != keys {
      keys = wanted
      held = held.filter { wanted.contains($0.key) }
      read()
    }
    show()
  }

  /// The camera is at rest: at another location the need is a new one, and a tile that failed is asked
  /// for again (NETW-8).
  public func rested(at p: LatLon) {
    moved(to: p)
    guard p != restedAt else { return }
    if restedAt != nil { tryAgain() }
    restedAt = p
  }

  /// Tries an unknown altitude again.
  public func networkReturned() { tryAgain() }

  public func observe(_ f: @escaping @MainActor () -> Void) { changes.add { f() } }

  public func shutDown() {
    elevation.needChanged(.altitude)
    changes.removeAll()
  }

  private func tryAgain() {
    elevation.needChanged(.altitude)
    held = held.filter { if case .unavailable = $0.value { false } else { true } }
    read()
    show()
  }

  /// Asks for the tiles that are missing.
  private func read() {
    let missing = keys.filter { held[$0] == nil }
    guard !missing.isEmpty else { return }
    elevation.read(missing, for: .altitude) { [weak self] heights in
      guard let self else { return }
      for (key, heights) in zip(missing, heights) where keys.contains(key) { held[key] = heights }
      show()
    }
  }

  private func show() {
    guard let place else { return }
    let next: Loadable<Double> =
      if keys.contains(where: { held[$0] == nil }) {
        .loading
      } else {
        SunshineCore.altitude(at: place, HeldTiles(held)).map { .known($0) } ?? .unknown
      }
    guard next != altitude else { return }
    altitude = next
    changes.tell()
  }
}

/// Tiles that were read already.
final class HeldTiles: TerrainReader {
  private let tiles: [TileKey: TileHeights]

  init(_ tiles: [TileKey: TileHeights]) { self.tiles = tiles }

  func heights(_ key: TileKey) -> TileHeights { tiles[key] ?? .unavailable }
  func want(_ keys: [TileKey]) {}
}
