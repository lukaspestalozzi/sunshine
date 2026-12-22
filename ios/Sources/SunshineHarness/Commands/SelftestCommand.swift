/// `sunshine-test selftest`: the harness's self-test against the stub (design D6.7). Package 02 builds it.
public enum SelftestCommand {
  /// Runs with the options after the command's name and gives the exit code of the program.
  public static func run(_ options: [String]) async -> Int32 {
    print("sunshine-test selftest: not built yet")
    return 2
  }
}
