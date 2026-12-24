import Foundation
import SunshineCore
import SunshinePlatform

/// The agent's side of the steps 20 to 24 and 202. The app gets the terrain as tiles and the stated
/// horizons and sun through the hook, for which the agent answers `overrides` itself. Here is what the
/// self-test needs to see them arrive: commands to the stub, beside those of `StubApp`.
///
///     height <lat> <lon> <zoom>       requests the elevation tile that holds the position and writes
///                                     the height at the nearest pixel, or the status, to `stub-height`
///     horizon <lat> <lon> <azimuth>   writes the horizon that is stated there to `stub-horizon`: `80°`,
///                                     `10° to 60°`, or `computed`
///     sun                             writes the stated sun to `stub-sun`: `150° at 20°`, or `computed`
enum TerrainHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? {
    guard case .stub(let command) = r, let stub = agent.app as? StubApp else { return nil }
    let words = command.split(separator: " ")
    let numbers = words.dropFirst().compactMap { Double($0) }
    let overrides = agent.platform.hook?.overrides
    switch (words.first ?? "", numbers.count) {
    case ("height", 3): readHeight(LatLon(lat: numbers[0], lon: numbers[1]), zoom: numbers[2], agent.platform, stub)
    case ("horizon", 3):
      let horizon = overrides?.horizon(at: LatLon(lat: numbers[0], lon: numbers[1]))
      try write(horizon.map { text($0, azimuth: numbers[2]) } ?? "computed", to: "stub-horizon", stub)
    case ("sun", 0):
      let sun = overrides?.sun.map { "\(short($0.azimuth))° at \(short($0.geometricElevation))°" }
      try write(sun ?? "computed", to: "stub-sun", stub)
    default: return nil
    }
    return .done
  }

  @MainActor
  private static func write(_ text: String, to id: String, _ stub: StubApp) throws {
    try stub.hostedCommand("text \(id) \(text)")
  }

  private static func text(_ horizon: StatedHorizon, azimuth: Double) -> String {
    let i = Int((azimuth * 4).rounded()) % horizon.lower.count
    let lower = "\(short(Double(horizon.lower[i])))°"
    guard let upper = horizon.upper?[i], upper != horizon.lower[i] else { return lower }
    return "\(lower) to \(short(Double(upper)))°"
  }

  @MainActor
  private static func readHeight(_ p: LatLon, zoom: Double, _ platform: Platform, _ stub: StubApp) {
    let side = 1 << Int(zoom)
    let pixel = demPixel(p, demZoom: Int(zoom))
    let (x, y) = (max(0, Int(pixel.x.rounded())), max(0, Int(pixel.y.rounded())))
    let key = TileKey(z: Int(zoom), x: min(x / ElevationTile.side, side - 1), y: min(y / ElevationTile.side, side - 1))
    let request = HttpRequest(url: "https://tiles.mapterhorn.com/\(key).webp", headers: ["User-Agent": "stub/1"])
    var status = 0
    _ = platform.http.start(request) { [weak stub] event in
      guard let stub else { return }
      switch event {
      case .headers(let code, _): status = code
      case .done(let body) where status == 200:
        let tile = try? decodeElevationTile(body, key: key)
        let height = tile?.height(column: x % ElevationTile.side, row: y % ElevationTile.side)
        try? write(height.map { "\(short(Double($0))) m" } ?? "no tile", to: "stub-height", stub)
      case .done: try? write("HTTP \(status)", to: "stub-height", stub)
      case .failed(let failure): try? write("failed: \(failure.rawValue)", to: "stub-height", stub)
      case .connected, .mayBeConnected, .progress: break
      }
    }
  }

  /// With at most three decimals, and none that says nothing.
  private static func short(_ n: Double) -> String {
    let rounded = (n * 1000).rounded() / 1000
    return rounded == rounded.rounded() ? "\(Int(rounded))" : "\(rounded)"
  }
}
