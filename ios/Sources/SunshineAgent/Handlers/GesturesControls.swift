import SunshineApp
import SunshineCore
import SunshineState

/// The agent's side of the steps 62 to 69, 74 to 99, 221: where the map draws a position, which place
/// a point of it shows (STEPS 3.5), and the time tape's scale and day. The positions are the app's own
/// projection at its own camera. Package 10.
enum GesturesControlsHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? {
    guard case .read(let query) = r, let graph = (agent.app as? GraphApp)?.graph else { return nil }
    let camera = graph.camera
    switch query {
    case .point(let place):
      let (x, y) = offset(of: place, camera.camera)
      return .answer(.point(ScreenPoint(x: camera.widthPt / 2 + x, y: camera.heightPt / 2 + y)))
    case .position(let p):
      let centre = worldPt(camera.camera.centre, mapZoom: camera.camera.zoom)
      let place = latLon(
        worldPtX: centre.x + p.x - camera.widthPt / 2, y: centre.y + p.y - camera.heightPt / 2,
        mapZoom: camera.camera.zoom)
      return .answer(.position(clampToMap(place)))
    case .other("tape", _):
      let day = graph.selection.day
      return .answer(
        .texts([
          "\(graph.tape.geometry.ptPerHour)", "\(Int64(graph.selection.stepMinutes) * 60_000)", "\(day.start.ms)",
          "\(day.end.ms)",
        ]))
    default: return nil
    }
  }

  /// From the map's centre to a position, in pt, the shorter way around the world.
  private static func offset(of place: LatLon, _ camera: Camera) -> (x: Double, y: Double) {
    let centre = worldPt(camera.centre, mapZoom: camera.zoom)
    let p = worldPt(place, mapZoom: camera.zoom)
    let world = worldPt(LatLon(lat: 0, lon: 180), mapZoom: camera.zoom).x
    let x = p.x - centre.x
    return (x - (x / world).rounded() * world, p.y - centre.y)
  }
}
