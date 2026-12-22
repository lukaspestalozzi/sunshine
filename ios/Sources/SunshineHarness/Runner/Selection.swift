import Foundation

/// The options of `scenarios`, `selftest` and `timing` (design D6.8).
public struct RunOptions: Sendable {
  public enum Only: Sendable, Hashable {
    case rule(String)
    case scenario(String)
    case capability(String)
    case caseName(String)
  }
  public var only: Only?
  /// A report: its scenarios that did not pass.
  public var failedIn: String?
  /// A file with one scenario per line, `<capability>: <name>`: a part of the whole that one CI job
  /// runs (`ios/scripts/simulator.mjs`). A line with `#` in front says something else.
  public var scenariosFile: String?
  /// The name of the part in the report and of its file.
  public var part: String?
  /// Another folder of features than the app's scenarios: the gallery's.
  public var features: String?
  /// Where a picture of the screen at the end of each scenario goes.
  public var pictures: String?
  public var shard: (index: Int, of: Int)?
  public var seed: UInt64?
  public var allowMissing = false
  public var freshProcess = false
  public var list = false
  public var listMissing = false
  /// `selftest`: every step on iOS has a scenario that passes and one that fails.
  public var complete = false
  public var device = "model"
  /// After so long no further scenario begins, so that a job ends within its limit and with its report.
  /// Those that did not begin are missing in it, and the run fails.
  public var minutes: Double?

  public init(_ arguments: [String]) throws {
    var rest = arguments[...]
    func value(_ name: String) throws -> String {
      guard let value = rest.popFirst() else { throw StepError("\(name) needs a value") }
      return value
    }
    while let option = rest.popFirst() {
      switch option {
      case "--only":
        let written = try value(option)
        let parts = written.split(separator: "=", maxSplits: 1).map(String.init)
        guard parts.count == 2 else { throw StepError("--only \(written): rule=, scenario=, capability= or case=") }
        switch parts[0] {
        case "rule": only = .rule(parts[1])
        case "scenario": only = .scenario(parts[1])
        case "capability": only = .capability(parts[1])
        case "case": only = .caseName(parts[1])
        default: throw StepError("--only \(written): rule=, scenario=, capability= or case=")
        }
      case "--failed-in": failedIn = try value(option)
      case "--scenarios": scenariosFile = try value(option)
      case "--part": part = try value(option)
      case "--features": features = try value(option)
      case "--pictures": pictures = try value(option)
      case "--shard":
        let parts = try value(option).split(separator: "/").compactMap { Int($0) }
        guard parts.count == 2, parts[0] >= 1, parts[0] <= parts[1] else {
          throw StepError("--shard i/n with 1 <= i <= n")
        }
        shard = (parts[0], parts[1])
      case "--seed":
        let written = try value(option)
        guard let n = UInt64(written) else { throw StepError("--seed \(written): a whole number") }
        seed = n
      case "--device":
        device = try value(option)
        guard ["model", "simulator"].contains(device) else { throw StepError("--device model or simulator") }
      case "--minutes":
        let written = try value(option)
        guard let n = Double(written), n >= 0 else { throw StepError("--minutes \(written): a number") }
        minutes = n
      case "--allow-missing": allowMissing = true
      case "--fresh-process": freshProcess = true
      case "--list": list = true
      case "--list-missing": listMissing = true
      case "--complete": complete = true
      default: throw StepError("unknown option \(option)")
      }
    }
  }

  /// Whether this run is a part of the whole, not a choice of scenarios (DX-2).
  var isWhole: Bool { only == nil && failedIn == nil }
}

/// The end of a run's time (`--minutes`).
struct Deadline {
  private let end: ContinuousClock.Instant?
  private(set) var missed = 0

  init(minutes: Double?) { end = minutes.map { .now + .seconds($0 * 60) } }

  /// Whether another scenario may begin; one that may not counts as missed.
  mutating func allowsAnother() -> Bool {
    guard let end, ContinuousClock.now >= end else { return true }
    missed += 1
    return false
  }

  var summary: String { "\(missed) scenarios did NOT begin: the time of this run is over (--minutes)" }
}

/// Which scenarios run, and in which order.
enum Selection {
  /// Case scenarios are the case runner's and timing scenarios the timing run's (DX-4); neither is
  /// ever in here, also when it is chosen by name.
  /// The timing run asks for its own with `timing`.
  static func scenarios(
    of features: [Feature], _ options: RunOptions, weights: Weights, timing: Bool = false
  ) throws -> [Scenario] {
    var all = features.flatMap(\.scenarios).filter { !$0.isCase && $0.isTiming == timing }
    switch options.only {
    case .rule(let rule): all = all.filter { $0.rules.contains(rule) }
    case .scenario(let name): all = all.filter { $0.name == name || $0.id == name }
    case .capability(let name): all = all.filter { $0.capability == name }
    case .caseName(let name): throw StepError("--only case=\(name): the command cases runs cases")
    case nil: break
    }
    if let file = options.scenariosFile {
      let lines = String(decoding: try DriverFiles.data(file), as: UTF8.self).split(separator: "\n").map(String.init)
      let wanted = Set(lines.filter { !$0.hasPrefix("#") })
      let unknown = wanted.subtracting(features.flatMap(\.scenarios).map(\.id))
      guard unknown.isEmpty else { throw StepError("\(file) names no scenario: \(unknown.sorted())") }
      all = all.filter { wanted.contains($0.id) }
    }
    if let file = options.failedIn {
      let failed = try ReportFile.notPassed(in: file)
      all = all.filter { failed.contains($0.id) }
    }
    if let shard = options.shard { all = weights.shard(all, shard.index, of: shard.of) }
    return all
  }

  /// Shuffled by the seed (D6.5 point 4): the same scenarios and seed give the same order.
  static func shuffled(_ scenarios: [Scenario], seed: UInt64) -> [Scenario] {
    var order = scenarios.sorted { $0.id < $1.id }
    var random = SplitMix64(state: seed)
    for i in order.indices.dropFirst().reversed() {
      order.swapAt(i, Int(random.next() % UInt64(i + 1)))
    }
    return order
  }
}

/// A small generator with a documented sequence, so that a seed means the same on every machine.
struct SplitMix64 {
  var state: UInt64
  mutating func next() -> UInt64 {
    state &+= 0x9e37_79b9_7f4a_7c15
    var z = state
    z = (z ^ (z >> 30)) &* 0xbf58_476d_1ce4_e5b9
    z = (z ^ (z >> 27)) &* 0x94d0_49bb_1331_11eb
    return z ^ (z >> 31)
  }
}

/// How long each scenario took, from `ios/harness/weights.json`, which `ios/scripts/weights.mjs`
/// writes from a run's report.
struct Weights: Decodable, Sendable {
  /// Milliseconds of a scenario that the file does not know.
  var standard: Double
  var scenarios: [String: Double]

  /// The i-th of n shards: the longest scenario first, each to the shard with the least so far. The
  /// scenarios' order does not matter, so the shards of one commit fit together.
  func shard(_ all: [Scenario], _ index: Int, of count: Int) -> [Scenario] {
    let weighed = all.map { ($0, scenarios[$0.id] ?? standard) }
      .sorted { $0.1 != $1.1 ? $0.1 > $1.1 : $0.0.id < $1.0.id }
    var loads = [Double](repeating: 0, count: count)
    var mine: [Scenario] = []
    for (scenario, weight) in weighed {
      let least = loads.indices.min { loads[$0] < loads[$1] }!
      loads[least] += weight
      if least == index - 1 { mine.append(scenario) }
    }
    return mine
  }
}
