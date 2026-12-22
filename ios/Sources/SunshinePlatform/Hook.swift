import SunshineCore

/// What the app reports to a harness (STEPS 4.6 items 3 and 7 to 12), and the harness's stated
/// values that the engine takes in place of computed ones. The delivered app has none. The app
/// calls it on the main actor, at the moment the thing happens; it changes nothing by it.
public protocol Hook: Sendable {
  /// The map has drawn a frame.
  func frame(_ f: FrameReport)
  /// A computation has started or ended.
  func computation(_ e: ComputationEvent)
  /// The app has taken a position from its request and used it (step 206).
  func positionTaken(_ p: Position, at: Instant)
  /// A kept tile was read from the storage (step 248).
  func tileRead(_ kind: TileKind, _ key: TileKey, at: Instant)
  var overrides: any EngineOverrides { get }
}

/// One frame of the map: its instant, its camera and its layers (steps 238 to 240).
public struct FrameReport: Sendable, Hashable, Codable {
  public var at: Instant
  public var centre: LatLon
  public var zoom: Double
  /// Degrees; the app's map never turns or tilts, and a step holds it to that.
  public var bearing: Double
  public var tilt: Double
  /// Every map tile that the frame draws, stand-ins included.
  public var tiles: [DrawnTile]
  /// Every overlay image that the frame draws: never more than one (OVL-5).
  public var overlays: [DrawnOverlay]
  /// The map view's size, in whose middle the camera's centre lies; 0 × 0: the frame is of no real map.
  public var widthPt, heightPt: Double
  /// What of the map is still on its way to where it belongs, by the names of the animations that run on
  /// its layers: none, since a map that glides shows cameras that the app does not have (steps 238, 239).
  public var motions: [String]

  public init(
    at: Instant, centre: LatLon, zoom: Double, bearing: Double = 0, tilt: Double = 0,
    tiles: [DrawnTile] = [], overlays: [DrawnOverlay] = [], widthPt: Double = 0, heightPt: Double = 0,
    motions: [String] = []
  ) {
    self.at = at
    self.centre = centre
    self.zoom = zoom
    self.bearing = bearing
    self.tilt = tilt
    self.tiles = tiles
    self.overlays = overlays
    self.widthPt = widthPt
    self.heightPt = heightPt
    self.motions = motions
  }
}

/// A map tile in a frame, with the bounds that all of it has there, in pt of the map view.
public struct DrawnTile: Sendable, Hashable, Codable {
  public var key: TileKey
  public var x, y, width, height: Double
  /// The share of its width that is drawn: 1, or less where a part of it stands in for another tile. The
  /// bounds are reckoned from that part, whose edges lie on whole pixels.
  public var share: Double

  public init(key: TileKey, x: Double, y: Double, width: Double, height: Double, share: Double = 1) {
    self.share = share
    self.key = key
    self.x = x
    self.y = y
    self.width = width
    self.height = height
  }
}

/// An overlay image in a frame, with its bounds in pt of the map view.
public struct DrawnOverlay: Sendable, Hashable, Codable {
  public var x, y, width, height: Double
  /// 0 to 1.
  public var opacity: Double
  /// Whether the image is drawn with hard cell edges, as it must be.
  public var hardEdges: Bool

  public init(x: Double, y: Double, width: Double, height: Double, opacity: Double, hardEdges: Bool) {
    self.x = x
    self.y = y
    self.width = width
    self.height = height
    self.opacity = opacity
    self.hardEdges = hardEdges
  }
}

/// A computation of STEPS 3.3's `{computation}` that starts or ends (steps 241, 242).
public struct ComputationEvent: Sendable, Hashable, Codable {
  public enum Kind: Sendable, Hashable, Codable {
    /// The cells of one step of a `Sun & shade` day.
    case overlay(OverlayStep)
    /// The crosshair's horizon.
    case horizon
  }

  public enum Phase: String, Sendable, Codable {
    case started
    case ended
    /// Given up before its end: cancelled by a newer cause.
    case abandoned
  }

  public var kind: Kind
  public var phase: Phase
  public var at: Instant

  public init(kind: Kind, phase: Phase, at: Instant) {
    self.kind = kind
    self.phase = phase
    self.at = at
  }
}

/// One step of a `Sun & shade` day: the day is the visible area, the date and the resolution
/// (OVL-8).
public struct OverlayStep: Sendable, Hashable, Codable {
  public var centre: LatLon
  public var zoom: Double
  public var widthPt, heightPt: Double
  public var date: CivilDate
  /// The resolution: the size of a cell and the length of a step.
  public var cellPt: Double
  public var stepMinutes: Int
  /// The step's instant.
  public var step: Instant

  public init(
    centre: LatLon, zoom: Double, widthPt: Double, heightPt: Double, date: CivilDate,
    cellPt: Double, stepMinutes: Int, step: Instant
  ) {
    self.centre = centre
    self.zoom = zoom
    self.widthPt = widthPt
    self.heightPt = heightPt
    self.date = date
    self.cellPt = cellPt
    self.stepMinutes = stepMinutes
    self.step = step
  }
}

/// What a scenario states in place of a computed value (STEPS 4.3, steps 23, 24 and 202).
public protocol EngineOverrides: Sendable {
  /// The stated horizon of a location; nil: the app computes it. The altitude always comes from the
  /// terrain, and overlay cells never use it.
  func horizon(at p: LatLon) -> StatedHorizon?
  /// The stated sun of the selected location at the selected instant, wherever and whenever that is;
  /// nil: computed. Sun events, periods, the strip and the overlay never use it.
  var sun: StatedSun? { get }
}

/// A horizon on TERR-4's grid of 1440 azimuths: the angle in degrees at 0°, 0.25°, …
public struct StatedHorizon: Sendable, Hashable, Codable {
  public var lower: [Float]
  /// The upper bounds where the profile is incomplete; nil when it is complete.
  public var upper: [Float]?

  public init(lower: [Float], upper: [Float]? = nil) {
    self.lower = lower
    self.upper = upper
  }
}

/// A sun position in degrees, its elevation geometric (SKY-1).
public struct StatedSun: Sendable, Hashable, Codable {
  public var azimuth: Double
  public var geometricElevation: Double

  public init(azimuth: Double, geometricElevation: Double) {
    self.azimuth = azimuth
    self.geometricElevation = geometricElevation
  }
}
