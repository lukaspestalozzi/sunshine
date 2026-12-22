import Foundation

/// Steps 199 to 201 for the self-test: a run of the scenarios leaves the case scenarios to the
/// command `cases` (STEPS 2.5).
extension Registry {
  mutating func cases() {
    let key = "cases"
    define(199, "text") { world, _, args in
      let own = URL(fileURLWithPath: "\(DriverFiles.harness)/selftest/cases")
      var steps = CaseSteps(try CaseRunner(root: URL(fileURLWithPath: "."), more: [own]))
      try steps.theCase(try args.text(0))
      world.extras[key] = steps
    }
    define(200) { world, _, _ in
      guard var steps = world.extras[key] as? CaseSteps else { throw StepError("no step named a case") }
      try steps.runs()
      world.extras[key] = steps
    }
    define(201) { world, _, _ in
      guard let steps = world.extras[key] as? CaseSteps else { throw StepError("no step named a case") }
      try steps.isAsExpected()
    }
  }
}
