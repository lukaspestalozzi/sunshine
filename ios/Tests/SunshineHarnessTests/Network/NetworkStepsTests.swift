import Foundation
import SunshineAgent
import SunshineCore
import Testing

@testable import SunshineHarness

/// The definitions of STEPS 6.2 and 6.13 with the texts that the iOS scenarios write.
@MainActor
@Suite("The network steps", .timeLimit(.minutes(2)))
struct NetworkStepsTests {
  /// One step of each text and table that the scenarios have, for the steps with these numbers.
  private func written(_ numbers: Set<Int>, _ book: StepBook) throws -> [StepBook.Call] {
    var seen: Set<String> = []
    return try Repository.features().flatMap(\.scenarios).flatMap(\.steps)
      .filter { seen.insert("\($0.text) \($0.table)").inserted }
      .compactMap { try? book.call($0) }.filter { numbers.contains($0.number) }
  }

  @Test("every rule that a scenario states is taken")
  func rules() async throws {
    let rig = try Rig()
    let calls = try written(Set(5...19), rig.runner.book)
    #expect(calls.count > 100)
    for call in calls {
      let world = try rig.world()
      let body = try #require(call.body)
      do {
        try await body(world, rig.device, call.arguments)
      } catch { Issue.record("step \(call.number) \(call.arguments.reading.parameters): \(error)") }
    }
  }

  /// Without a request every check must read its text; what it then says is that something is missing.
  @Test("every check that a scenario writes is understood, and none passes for want of a request")
  func checks() async throws {
    let rig = try Rig()
    let calls = try written(Set(163...172).union([174, 175, 176, 262]), rig.runner.book)
    #expect(calls.count > 100)
    let missing = [
      "no such request has been sent", "nothing to check", "there is no gap", "no request has that address",
      "that an instant names was not sent", "found 0",
    ]
    for call in calls {
      let world = try rig.world()
      let body = try #require(call.body)
      let arguments = "step \(call.number) \(call.arguments.reading.parameters)"
      do {
        try await body(world, rig.device, call.arguments)
        // `no`, `at most` and `no request …` hold for an empty log.
        let isUpperBound = try call.number == 163 && call.arguments.count(0).holds(0)
        let isNegative = call.number == 170 && call.arguments.word(0) == "no"
        #expect(isUpperBound || isNegative || [174, 175, 176].contains(call.number), "\(arguments) passed")
      } catch let error as StepError {
        #expect(missing.contains { error.description.contains($0) }, "\(arguments): \(error)")
      } catch let error as SideError where error.kind == .notOnThisDevice || error.kind == .noHandler {
        // `<version>` is read from the installed app, which another package's part of the model gives.
        #expect(call.number == 170, "\(arguments): \(error)")
      }
    }
  }

  @Test("each launch has its own windows, and the log lives on over them")
  func launches() async throws {
    let rig = try Rig()
    let result = await rig.runner.run(
      try Rig.scenario(
        """
        Given the app is launched
        When the stub does `request https://photon.komoot.io/api/?q=eig`
        And the app is closed
        And the app is launched
        And the stub does `request https://photon.komoot.io/api/?q=eige`
        Then exactly 2 requests to `photon.komoot.io` have been sent
        And at most 1 requests to `photon.komoot.io` were sent in any 1 h window
        """))
    #expect(result.outcome == .passed)
  }

  @Test("a terrain's gap has no pixel to change, which fails the scenario")
  func gap() async throws {
    struct Gap: TerrainSource {
      func tile(_ key: TileKey) throws -> (status: Int, body: Data) { (500, Data()) }
    }
    let rig = try Rig()
    let world = try rig.world()
    world.servers.terrain = Gap()
    try world.network.add(.defect(.pixel(1)), for: RequestFilter(what: .server(.elevation)))
    try await world.launch()
    try await rig.device.side.stub("request https://tiles.mapterhorn.com/12/2137/1445.webp")
    await #expect(throws: StepError.self) { try await world.settle() }
    #expect(world.violations.first?.contains("no tile") == true)
  }
}
