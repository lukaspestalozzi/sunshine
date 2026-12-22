import SunshineAgent

/// The model's part of steps 26 to 31, 42, 43, 182, 183, 256, 259 and 263. Package 08 fills what
/// D6.6 allows.
extension ModelSystem {
  func setLocationAccess(_ access: LocationAccessState) async throws { throw ModelDevice.cannot("the location access") }
  func locationDialog() async throws -> LocationDialog? { throw ModelDevice.cannot("the location dialog") }
  func answerLocationDialog(_ answer: LocationDialogAnswer) async throws {
    throw ModelDevice.cannot("the location dialog")
  }
  func clearData() async throws { throw ModelDevice.cannot("an installation of the app") }
  func clearCache() async throws { throw ModelDevice.cannot("the system's purge of caches") }
  func notifications() async throws -> [String] { throw ModelDevice.cannot("the app's notifications") }
  func installedApp() async throws -> InstalledApp { throw ModelDevice.cannot("the installed bundle") }
  func backupHolds(_ data: KeptData) async throws -> Bool { throw ModelDevice.cannot("the device's backup") }
}
