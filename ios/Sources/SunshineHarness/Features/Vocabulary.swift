import Foundation

/// The steps of STEPS section 6, from `node tools/spec/vocabulary.mjs --json`.
public struct Vocabulary: Sendable {
  public struct Step: Sendable {
    public var number: Int
    public var pattern: String
    /// The names of its parameters, in order.
    public var parameters: [String]
    public var isOnIOS: Bool
    /// Whether the definition itself advances S or adds σ (STEPS 5.3); for messages only.
    public var clock: String
    public var hasTable: Bool
  }

  public var steps: [Step]

  private struct File: Decodable {
    struct Step: Decodable {
      var number: Int
      var pattern: String
      var on: [String]
      var s: String
      var parameters: [String]
      var dataTable: DataTable?
    }
    /// Any value but null: the document describes the table's columns there.
    struct DataTable: Decodable { init(from decoder: any Decoder) throws {} }
    var steps: [Step]
  }

  public init(json: Data) throws {
    steps = try JSONDecoder().decode(File.self, from: json).steps.map {
      Step(
        number: $0.number, pattern: $0.pattern, parameters: $0.parameters, isOnIOS: $0.on.contains("ios"),
        clock: $0.s, hasTable: $0.pattern.hasSuffix(":"))
    }
  }

  public init(steps: [Step]) { self.steps = steps }
}
