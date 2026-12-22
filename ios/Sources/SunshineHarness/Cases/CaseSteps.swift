/// Steps 199 to 201 of `openspec/STEPS.md` 6.17 as three calls, for the step definitions of the
/// scenario runner and the self-test. In a run of the scenarios the cases have their own runner: it
/// reports the case scenarios beside the cases (STEPS 2.5).
struct CaseSteps {
  struct Failure: Error, Equatable, CustomStringConvertible {
    var description: String
  }

  private let runner: CaseRunner
  private var name: String?
  private var result: CaseResult?

  init(_ runner: CaseRunner) {
    self.runner = runner
  }

  /// Step 199: `the case {text}`.
  mutating func theCase(_ name: String) throws {
    do { _ = try runner.read(name) } catch { throw Failure(description: "\(error)") }
    self.name = name
    result = nil
  }

  /// Step 200: `the case runs`.
  mutating func runs() throws {
    guard let name else { throw Failure(description: "no step named a case") }
    result = runner.run(name)
  }

  /// Step 201: `the result of the case is as expected`.
  func isAsExpected() throws {
    guard let result else { throw Failure(description: "no case has run") }
    if let failure = result.failure { throw Failure(description: failure) }
  }
}

extension CaseResult {
  /// Why the case failed, on one line; nil when it passed.
  var failure: String? {
    let values = values.map {
      "\($0.field): expected \($0.expected.shown), found \($0.actual.shown), tolerance \($0.tolerance.shown)"
    }
    return passed ? nil : ([message].compactMap { $0 } + values).joined(separator: "; ")
  }
}
