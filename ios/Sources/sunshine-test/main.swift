// The one executable of every test program (design D2, D6.1):
//
//   sunshine-test <cases|scenarios|selftest|timing> [options]
//
// It only starts the command of `SunshineHarness` and returns its exit code; the options are the
// command's own. `node ios/scripts/run.mjs` builds and starts it.
import Foundation
import SunshineHarness

let arguments = Array(CommandLine.arguments.dropFirst())
let options = Array(arguments.dropFirst())
let code: Int32
switch arguments.first {
case "cases": code = await CasesCommand.run(options)
case "scenarios": code = await ScenariosCommand.run(options)
case "selftest": code = await SelftestCommand.run(options)
case "timing": code = await TimingCommand.run(options)
default:
  FileHandle.standardError.write(Data("usage: sunshine-test <cases|scenarios|selftest|timing> [options]\n".utf8))
  code = 2
}
exit(code)
