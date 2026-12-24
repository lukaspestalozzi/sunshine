import Foundation
import SunshineAgent
import SunshineCore
import SunshinePlatform

// What steps 235, 238 and 242 need to know of the steps before them: how the dot looked at the end of
// the last step 27, with which frame the map screen came back, and which records are of which launch.
// The runner calls it around every step; it reads only what a later step of the scenario needs. Step 111
// needs the screens from before the step in which the app opened an address.
// Package 13. Trust-critical (QA-8).
@MainActor
struct MapWatch {
  /// The steps of the scenario.
  private let numbers: Set<Int>
  private var wasOnMap = true
  private var frames = 0
  private var launches = 0
  private var screens: [String] = []
  private var opened = 0

  init(_ numbers: [Int]) { self.numbers = Set(numbers) }

  mutating func before(_ world: World) async throws {
    if numbers.contains(111), world.life == .inFront {
      screens = try await Snapshot(of: world).screens
      opened = world.openedAddresses.count
    }
    guard numbers.contains(238) else { return }
    wasOnMap = await world.mapIsShown()
    frames = try await world.records().frames.count
  }

  mutating func after(_ number: Int, _ world: World) async throws {
    if world.launches.count != launches {
      launches = world.launches.count
      world.launchedAfterComputations.append(world.earlierRecords.computations.count)
      // A return of the app is a launch or changes no page.
      world.mapReturnedAtFrame = nil
    } else if numbers.contains(238), !wasOnMap, await world.mapIsShown() {
      world.mapReturnedAtFrame = frames
    }
    if numbers.contains(111), world.openedAddresses.count > opened {
      world.lastOpening = Opening(screens: screens, addresses: Array(world.openedAddresses[opened...]))
      opened = world.openedAddresses.count
    }
    if number == 27, numbers.contains(235), let area = try? await world.aroundDot() {
      world.dotAtLastPosition = try await world.pixels(in: area).pixels
    }
  }
}

/// The last step in which the app opened something outside itself (111).
struct Opening: Sendable, Equatable {
  /// What was open before it.
  var screens: [String]
  var addresses: [String]
}

extension Snapshot {
  /// The page or the map screen that is shown, and the open dialogs.
  var screens: [String] {
    elements.indices.filter { i in
      let id = elements[i].id
      return isShown(i) && ["-screen", "-page", "-dialog"].contains { id.hasSuffix($0) }
    }
    .map { elements[$0].id }.sorted()
  }
}

extension World {
  var lastOpening: Opening? {
    get { extras["opening"] as? Opening }
    set { extras["opening"] = newValue }
  }
  /// How many computations had been reported before each launch.
  var launchedAfterComputations: [Int] {
    get { extras["map-launches"] as? [Int] ?? [] }
    set { extras["map-launches"] = newValue }
  }
  /// How many frames had been drawn before the step with which the map screen came back from a page.
  var mapReturnedAtFrame: Int? {
    get { extras["map-returned"] as? Int }
    set { extras["map-returned"] = newValue }
  }
  var dotAtLastPosition: Pixels? {
    get { extras["map-dot"] as? Pixels }
    set { extras["map-dot"] = newValue }
  }

  func mapIsShown() async -> Bool {
    guard life == .inFront, let snapshot = try? await Snapshot(of: self) else { return false }
    return (try? snapshot.find(.id("map-screen"))) != nil
  }

  /// The square of 48 pt around the position dot's centre (235).
  func aroundDot() async throws -> ScreenRect {
    let centre = try await Layout(of: self).bounds(.id("position-dot")).centre
    return ScreenRect(x: centre.x - 48, y: centre.y - 48, width: 96, height: 96)
  }

  /// Step 238: the frames that count, those of the last launch or since the last return from a page.
  func framesSince(_ cause: String) async throws -> ArraySlice<FrameReport> {
    let all = try await records().frames
    var first = earlierRecords.frames.count
    if cause == "return" {
      guard let returned = mapReturnedAtFrame else { throw StepError("the map screen has not returned from a page") }
      first = returned
    }
    return all.dropFirst(first)
  }

  /// Step 242: the records of each launch.
  func computationsByLaunch() async throws -> [ArraySlice<ComputationEvent>] {
    let all = try await records().computations
    let starts = [0] + launchedAfterComputations.filter { $0 > 0 && $0 < all.count } + [all.count]
    return zip(starts, starts.dropFirst()).map { all[$0..<$1] }
  }

  /// The first step that starts again after a computation of it has ended; one that was abandoned before
  /// its end does not count.
  static func computedTwice(_ events: some Sequence<ComputationEvent>) -> OverlayStep? {
    var ended: Set<OverlayStep> = []
    for event in events {
      guard case .overlay(let step) = event.kind else { continue }
      switch event.phase {
      case .started: if ended.contains(step) { return step }
      case .ended: ended.insert(step)
      case .abandoned: break
      }
    }
    return nil
  }
}
