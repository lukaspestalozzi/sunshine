/// `sunshine-test timing`: the timing scenarios (BUDGET-2, design D10). Package 13 builds it.
public enum TimingCommand {
  /// Runs with the options after the command's name and gives the exit code of the program.
  public static func run(_ options: [String]) async -> Int32 {
    print("sunshine-test timing: not built yet")
    return 2
  }
}
