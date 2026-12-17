package sunshine.app

import sunshine.app.data.AppService
import sunshine.app.data.Connectivity
import sunshine.app.data.ElevationStore
import sunshine.app.data.MapTiles
import sunshine.app.data.Photon
import sunshine.app.data.Places
import sunshine.app.data.Regions
import sunshine.app.data.Scheduler
import sunshine.app.data.Settings
import sunshine.app.data.TileKind
import sunshine.app.data.TileStore
import sunshine.app.engine.Agreement
import sunshine.app.engine.Compute
import sunshine.app.engine.OverlayEngine
import sunshine.app.engine.Overrides
import sunshine.app.engine.Point
import sunshine.app.engine.PointAltitude
import sunshine.app.engine.RegionDownloader
import sunshine.app.engine.Stats
import sunshine.app.engine.Works
import sunshine.app.platform.Platform
import sunshine.app.state.CameraState
import sunshine.app.state.KeepScreenOn
import sunshine.app.state.LocationState
import sunshine.app.state.RegionsState
import sunshine.app.state.Router
import sunshine.app.state.SearchState
import sunshine.app.state.Selection

/**
 * The app's services and the order in which they are built (design D3, D4.5): everything that lives
 * as long as the process. Each service is built from the platform and from services built before
 * it, passed by constructor; nothing looks a service up. A graph shares nothing with another graph
 * of the same platform, so that dropping it and building a new one is the end of the app's memory
 * (D3's first rule, spike S4).
 *
 * The order is D4.5's with five moves, which the layers of D3 ask for: [overrides] first, since
 * the engine reads it; [regions] right after [tiles], whose index, when it is built again, takes
 * the claims of the regions' done tiles back from it (REG-7), so that nothing built in between can
 * open that index first; [location] before [camera], which moves once to the first fresh position
 * for `Start at` `My location` (VIEW-9); [camera] before [router], which notes the map view when a
 * page opens (VIEW-3); and [downloader] before [regionsState], which shows its regions. The engine
 * reads the camera and the selected time through `CameraInput` and `SelectionInput`, which the state
 * layer implements, since D3 puts engine below state.
 */
class AppGraph(val platform: Platform) {
    /** Stated horizons and a stated sun (STEPS 4.6 items 5 and 7); empty in use. */
    val overrides: Overrides = Overrides()

    val settings: Settings = Settings(platform)
    val connectivity: Connectivity = Connectivity(platform)
    val scheduler: Scheduler = Scheduler(platform, connectivity)
    val tiles: TileStore = TileStore(platform) { regions.doneTiles() }
    val regions: Regions = Regions(platform, tiles)
    val elevation: ElevationStore = ElevationStore(platform, scheduler, tiles, connectivity)
    val mapTiles: MapTiles = MapTiles(platform, scheduler, tiles, connectivity)
    val photon: Photon = Photon(platform, scheduler)
    val places: Places = Places(platform)
    val compute: Compute = Compute(platform)
    val stats: Stats = Stats(platform)
    val location: LocationState = LocationState(platform)
    val camera: CameraState = CameraState(platform, settings, location)
    val router: Router = Router(camera)
    val selection: Selection = Selection(platform, camera)
    val altitude: PointAltitude = PointAltitude(platform, camera, elevation, compute, stats)
    val point: Point = Point(platform, camera, selection, settings, elevation, compute, stats, overrides)
    val overlay: OverlayEngine = OverlayEngine(platform, camera, selection, settings, connectivity, elevation, compute, stats)
    val agreement: Agreement = Agreement(platform, overlay, point, settings, elevation, compute, stats)
    val search: SearchState = SearchState(platform, photon, places, settings, connectivity, router, camera)
    val downloader: RegionDownloader =
        RegionDownloader(platform, regions, tiles, scheduler, connectivity) { kind, key, body ->
            if (kind == TileKind.MAP) mapTiles.readable(body) else elevation.readable(key, body)
        }
    val regionsState: RegionsState = RegionsState(platform, downloader, tiles, settings, router)
    val keepScreenOn: KeepScreenOn = KeepScreenOn(platform, settings, router)
    val works: Works = Works(platform, elevation, compute, point, overlay, overrides)

    init {
        // The strip follows the overlay where the overlay decides it (INFO-6): the overlay's states
        // of the same steps as the tape's.
        point.followOverlay { _, starts -> overlay.strip.value?.takeIf { it.starts.contentEquals(starts) }?.states }
    }

    /** Every service, in the order in which it was built. */
    val services: List<AppService> =
        listOf(
            settings, connectivity, scheduler, tiles, regions, elevation, mapTiles, photon, places, compute, stats,
            location, camera, router, selection, altitude, point, overlay, agreement, search, downloader,
            regionsState, keepScreenOn, works
        )

    private var closed = false

    /** The app came to the front: each service in the order built. */
    fun onForeground() {
        if (!closed) services.forEach { it.onForeground() }
    }

    /** The app went to the background: each service in the reverse order. */
    fun onBackground() {
        if (!closed) services.asReversed().forEach { it.onBackground() }
    }

    /** The graph is dropped: each service closes, in the reverse order; once. */
    fun close() {
        if (closed) return
        closed = true
        services.asReversed().forEach { it.close() }
    }
}
