import Foundation
import SunshineAgent
import SunshineCore

/// What a step does or checks: it throws a `StepError` with the reason when it fails. The runner
/// waits for idle after every step (STEPS 5.2), so a definition does not have to.
public typealias StepBody =
  @MainActor @Sendable (_ world: World, _ device: any Device, _ args: Arguments) async throws -> Void

/// The step definitions by their number in STEPS section 6 (design D6.8). Every area has its file and
/// registers itself in `Registry.all`:
///
///     extension Registry {
///       mutating func network() {
///         define(13, "server") { world, device, args in try await … args.server(0) … }
///       }
///     }
///
/// The names after the number are the pattern's parameters, as `vocabulary.json` has them; the
/// program ends at the start when they differ, when a step has two definitions, or none.
public struct Registry: Sendable {
  struct Definition: Sendable {
    var number: Int
    var parameters: [String]
    var body: StepBody
  }

  private(set) var definitions: [Definition] = []
  /// Steps that only the self-test has: `the stub does {text}`.
  private(set) var ownSteps: [Vocabulary.Step] = []

  public init() {}

  /// Every definition of the driver.
  public static func all() -> Registry {
    var steps = Registry()
    steps.base()
    steps.network()
    steps.terrain()
    steps.locationStorage()
    steps.deviceLifecycle()
    steps.gesturesControls()
    steps.elementsA11y()
    steps.layoutPixels()
    steps.mapTiming()
    steps.cases()
    return steps
  }

  public mutating func define(_ number: Int, _ parameters: String..., body: @escaping StepBody) {
    definitions.append(Definition(number: number, parameters: parameters, body: body))
  }

  /// A step for the self-test alone, with a number from 9000.
  mutating func defineOwn(_ number: Int, _ pattern: String, body: @escaping StepBody) {
    let parameters = (try? Pattern(pattern))?.parameters ?? []
    ownSteps.append(
      .init(number: number, pattern: pattern, parameters: parameters, isOnIOS: true, clock: "0", hasTable: false))
    definitions.append(Definition(number: number, parameters: parameters, body: body))
  }

  var numbers: Set<Int> { Set(definitions.map(\.number)) }
}

/// The definitions joined with the vocabulary: what a step's text calls.
public struct StepBook: Sendable {
  struct Entry: Sendable {
    var step: Vocabulary.Step
    var pattern: Pattern
    var body: StepBody?
  }

  /// A step's text with what it calls. `body` is nil when the step has no definition yet.
  struct Call: Sendable {
    var number: Int
    var pattern: String
    var arguments: Arguments
    var body: StepBody?
  }

  /// Everything that is wrong with the definitions; the program does not start with one of them.
  public struct Mismatch: Error, CustomStringConvertible {
    public var findings: [String]
    public var description: String { findings.joined(separator: "\n") }
  }

  let entries: [Entry]
  /// The iOS steps that have no definition, by number.
  public let missing: [Vocabulary.Step]

  public init(vocabulary: Vocabulary, registry: Registry, allowMissing: Bool) throws {
    var findings: [String] = []
    let byNumber = Dictionary(grouping: registry.definitions, by: \.number)
    let steps = vocabulary.steps.filter(\.isOnIOS) + registry.ownSteps
    let known = Dictionary(uniqueKeysWithValues: steps.map { ($0.number, $0) })
    for (number, definitions) in byNumber.sorted(by: { $0.key < $1.key }) {
      if definitions.count > 1 { findings.append("step \(number) has \(definitions.count) definitions") }
      guard let step = known[number] else {
        findings.append("step \(number) is no step on iOS (STEPS section 6)")
        continue
      }
      for definition in definitions where definition.parameters != step.parameters {
        findings.append("step \(number) takes \(step.parameters), its definition \(definition.parameters)")
      }
    }
    missing = steps.filter { byNumber[$0.number] == nil }.sorted { $0.number < $1.number }
    if !allowMissing { findings += missing.map { "step \($0.number) has no definition: \($0.pattern)" } }
    guard findings.isEmpty else { throw Mismatch(findings: findings) }
    entries = try steps.map { step in
      Entry(step: step, pattern: try Pattern(step.pattern), body: byNumber[step.number]?.first?.body)
    }
  }

  /// What a step of a scenario calls. Throws when no pattern, or more than one, reads the text.
  func call(_ step: Scenario.Step) throws -> Call {
    var calls: [Call] = []
    for entry in entries where entry.step.hasTable == !step.table.isEmpty {
      let readings = entry.pattern.readings(of: step.text)
      guard readings.count <= 1 else {
        throw StepError("the text has \(readings.count) readings as step \(entry.step.number)")
      }
      if let reading = readings.first {
        calls.append(
          Call(
            number: entry.step.number, pattern: entry.step.pattern,
            arguments: Arguments(reading: reading, table: step.table), body: entry.body))
      }
    }
    guard calls.count <= 1 else { throw StepError("the text matches the steps \(calls.map(\.number))") }
    guard let call = calls.first else { throw StepError("the text matches no step on iOS of STEPS section 6") }
    return call
  }
}
