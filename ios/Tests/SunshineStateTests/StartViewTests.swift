import SunshineCore
import SunshineData
import SunshinePlatform
import Testing

@testable import SunshineState

/// The view of a launch and the last view (VIEW-9).
@MainActor
struct StartViewTests {
  private let fake = FakePlatform()
  private let interlaken = StoredView(centre: LatLon(lat: 46.6863, lon: 7.8632), zoom: 12)

  /// The services of a new process on the same storage.
  private func start() -> (view: StartView, camera: CameraState, settings: Settings) {
    let settings = Settings(platform: fake.platform)
    let camera = CameraState(platform: fake.platform)
    let location = LocationState(platform: fake.platform, settings: settings, camera: camera, router: Router())
    let view = StartView(platform: fake.platform, settings: settings, camera: camera, location: location)
    view.launch()
    return (view, camera, settings)
  }

  @Test func withoutALastViewItIsTheAlpsOverview() {
    let (_, camera, _) = start()
    #expect(camera.camera == .alpsOverview && camera.isAtRest && camera.isPlaced)
  }

  @Test(arguments: [(SunshineData.StartAt.lastView, true), (.myLocation, true), (.alpsOverview, false)])
  func theSettingChooses(_ startAt: SunshineData.StartAt, _ isLast: Bool) {
    let settings = Settings(platform: fake.platform)
    settings.set(.lastView, interlaken)
    settings.set(.startAt, startAt)
    let (_, camera, _) = start()
    #expect(camera.camera == (isLast ? Camera(centre: interlaken.centre, zoom: 12) : .alpsOverview))
    #expect(!camera.isInMotion)
  }

  @Test func myLocationMovesTheMapOnceAndNotAfterTheUser() {
    let settings = Settings(platform: fake.platform)
    settings.set(.lastView, interlaken)
    settings.set(.startAt, .myLocation)
    func position(_ lat: Double, _ lon: Double) -> Position {
      Position(place: LatLon(lat: lat, lon: lon), accuracy: 10, takenAt: fake.clock.now)
    }
    let (view, camera, _) = start()
    view.received(position(46.5935, 7.9091))
    #expect(camera.camera == Camera(centre: LatLon(lat: 46.5935, lon: 7.9091), zoom: 12) && !camera.isInMotion)
    view.received(position(46.6242, 8.0414))
    #expect(camera.camera.centre.lat == 46.5935)

    let (moved, still, _) = start()
    moved.cancelPendingMove()
    moved.received(position(46.5935, 7.9091))
    #expect(still.camera.centre == interlaken.centre)

    settings.set(.startAt, .lastView)
    let (last, other, _) = start()
    last.received(position(46.5935, 7.9091))
    #expect(other.camera.centre == interlaken.centre)
  }

  /// CFG-1: a change takes effect at once, and the map moves to the user for `My location` alone (POS-1).
  @Test func anotherChoiceBeforeTheFirstPositionEndsTheWaitForIt() {
    let settings = Settings(platform: fake.platform)
    settings.set(.lastView, interlaken)
    settings.set(.startAt, .myLocation)
    let (view, camera, now) = start()
    now.set(.startAt, .alpsOverview)
    view.received(Position(place: LatLon(lat: 46.5935, lon: 7.9091), accuracy: 10, takenAt: fake.clock.now))
    #expect(camera.camera.centre == interlaken.centre)
  }

  /// EARTH-2.
  @Test(arguments: [89.0, -89.0])
  func aStoredViewBeyondTheLimitOpensAtTheNearestLatitude(_ stored: Double) {
    let opened = stored > 0 ? Earth.latitudeLimit : -Earth.latitudeLimit
    let settings = Settings(platform: fake.platform)
    settings.set(.lastView, StoredView(centre: LatLon(lat: stored, lon: 10), zoom: 12))
    let (_, camera, _) = start()
    #expect(camera.camera == Camera(centre: LatLon(lat: opened, lon: 10), zoom: 12))
  }

  @Test func storesWhereTheMapIsOrGoes() {
    let (view, camera, settings) = start()
    camera.set(Camera(centre: interlaken.centre, zoom: 12.4), animated: false)
    view.store()
    #expect(settings.values.lastView == StoredView(centre: interlaken.centre, zoom: 12.4))
    camera.zoomIn()
    view.store()
    let next = start().camera
    #expect(next.camera == camera.destination && abs(next.camera.zoom - 13.4) < 1e-9)
  }
}
