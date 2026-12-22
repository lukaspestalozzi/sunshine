import SunshineAgent

/// The simulator (design D6.1 to D6.3). Package 05 builds it; until then every scenario on it is
/// `not run`.
enum SimulatorDevice {
  static func connect() throws -> any Device {
    throw SideError(.notOnThisDevice, "the simulator's device is not built yet (package 05)")
  }
}
