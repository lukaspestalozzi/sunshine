import Foundation
import SunshineAgent
import SunshineCore
import SunshinePlatform

// What the map and panel checks of STEPS 6.12 read: the camera, the states of 10.3 and the strip.
// Package 13. Trust-critical (QA-8).

/// A step of the time tape's strip. The app writes the state `steps` of `#time-tape-strip` as one entry
/// per step, separated by commas: the step's start in whole milliseconds since 1970, a space, and its
/// state as 10.3 names it, such as `1766271600000 night,1766271900000 not computed`.
struct StripStep: Hashable, Sendable {
  var start: Instant
  var state: String

  static let states = ["sun", "shade", "night", "unknown", "not computed"]

  static func read(_ written: String) throws -> [StripStep] {
    let steps = try written.split(separator: ",").map { entry in
      let parts = entry.split(separator: " ", maxSplits: 1).map(String.init)
      guard parts.count == 2, let ms = Int64(parts[0]), states.contains(parts[1]) else {
        throw StepError("no step of the strip: `\(entry)`")
      }
      return StripStep(start: Instant(ms: ms), state: parts[1])
    }
    guard zip(steps, steps.dropFirst()).allSatisfy({ $0.start < $1.start }) else {
      throw StepError("the strip's steps are not in order")
    }
    return steps
  }
}

/// The strip of the selected day.
struct Strip {
  var steps: [StripStep]
  /// The end of the last step.
  var end: Instant

  /// The place of the step that holds an instant.
  func holding(_ t: Instant) throws -> Int {
    guard let i = steps.lastIndex(where: { $0.start <= t }), t < end else {
      throw StepError("the strip has no step at that time")
    }
    return i
  }
}

extension World {
  func camera() async throws -> CameraReading {
    guard case .camera(let camera) = try await device.side.read(.camera) else {
      throw StepError("the map does not say where its camera is")
    }
    return camera
  }

  /// A readable state of 10.3 of an element that is shown.
  func state(_ name: String, of id: String) async throws -> String {
    guard case .states(let states) = try await device.side.read(.states(id: id)), let state = states[name] else {
      throw StepError("#\(id) has no state `\(name)`")
    }
    return state
  }
  func number(_ name: String, of id: String) async throws -> Double {
    let state = try await state(name, of: id)
    guard let number = Double(state) else { throw StepError("the state `\(name)` of #\(id) is no number: \(state)") }
    return number
  }

  func needleTime() async throws -> Instant {
    let written = try await state("needle-time", of: "time-tape")
    guard let ms = Int64(written) else { throw StepError("the needle's time is no instant: \(written)") }
    return Instant(ms: ms)
  }

  func strip() async throws -> Strip {
    let steps = try StripStep.read(try await state("steps", of: "time-tape-strip"))
    guard let last = steps.last else { throw StepError("the strip has no step") }
    // The last step ends with the day; one that is as long as the others does so too (CLOCK-4).
    let length = steps.count > 1 ? steps[1].start - steps[0].start : 0
    return Strip(steps: steps, end: last.start + length)
  }

  /// The position dot, which must be shown.
  func positionDot() async throws -> PositionDotReading {
    guard case .positionDot(let dot?) = try await device.side.read(.positionDot) else {
      throw StepError("no position dot is shown")
    }
    return dot
  }

  /// `HH:MM`, with seconds where there are some, for messages.
  func clockTime(_ t: Instant) -> String {
    let seconds = Zones.wallClock(t, in: appZone).1
    let time = String(format: "%02d:%02d", seconds / 3600, seconds / 60 % 60)
    return seconds % 60 == 0 ? time : time + String(format: ":%02d", seconds % 60)
  }
}

extension LatLon {
  /// Whether both coordinates are so near; the longitude the shorter way around the world.
  func isNear(_ o: LatLon, _ by: Double) -> Bool {
    abs(lat - o.lat) <= by + 1e-9 && abs((lon - o.lon).remainder(dividingBy: 360)) <= by + 1e-9
  }

  /// For messages: more digits than a step's tolerance needs.
  var written: String { String(format: "%.5f° N, %.5f° E", lat, lon) }
}

extension CameraReading {
  /// Where this camera is not that one, by the tolerances of steps 141 to 143 and 238; nil: nowhere.
  func difference(from o: CameraReading) -> String? {
    if !centre.isNear(o.centre, 0.0001) { return "its centre is \(centre.written)" }
    if abs(zoom - o.zoom) > 0.01 { return "its zoom is \(String(format: "%.3f", zoom))" }
    return notFlat
  }

  /// Why the map is not north-up and flat (VIEW-6); nil: it is.
  var notFlat: String? {
    bearing == 0 && tilt == 0 ? nil : "it is turned by \(Layout.short(bearing))° and tilted by \(Layout.short(tilt))°"
  }
}

extension FrameReport {
  var camera: CameraReading { CameraReading(centre: centre, zoom: zoom, bearing: bearing, tilt: tilt) }

  /// Why what this frame draws is not what its camera shows: a layer is still on its way, or a tile does not
  /// lie where the camera puts it, by the ±0.5 pt of STEPS 3.8 for the part that is drawn. nil: it is.
  var astray: String? {
    if let motion = motions.first { return "the map glides (\(motion))" }
    // The stub's frames are of no map with a size.
    guard widthPt > 0, heightPt > 0 else { return nil }
    let world = 512 * exp2(zoom)
    let middle = worldPt(centre, mapZoom: zoom)
    for tile in tiles {
      let size = 512 * exp2(zoom - Double(tile.key.z))
      // The map goes round to the east and west.
      let x = (tile.x - (Double(tile.key.x) * size - middle.x + widthPt / 2)).remainder(dividingBy: world)
      let y = tile.y - (Double(tile.key.y) * size - middle.y + heightPt / 2)
      let wrong = [x, y, tile.width - size, tile.height - size].map { abs($0) * tile.share }.max() ?? 0
      guard wrong <= edgeTolerance + 1e-6 else {
        return "the tile \(tile.key) lies \(Layout.short(wrong)) pt beside its place"
      }
    }
    return nil
  }
}
