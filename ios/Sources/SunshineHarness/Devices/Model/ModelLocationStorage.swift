import SunshineAgent

/// The model's part of steps 26 to 31, 42, 43, 182, 183, 256, 259 and 263, as far as D6.6 allows: the
/// location's question is the seam's, and there is no installed app.
extension ModelSystem {
  /// The model has no privacy setting beside the seam's, which the world states.
  func setLocationAccess(_ access: LocationAccessState) async throws {}

  /// The question that the app has asked. It has no text, and offers nothing that the model could show.
  func locationDialog() async throws -> LocationDialog? {
    guard let agent = process.agent, case .answer(.location(let reading)) = await agent.answer(.read(.location)),
      reading.dialogIsOpen
    else { return nil }
    return LocationDialog(text: "", offersPreciseAndApproximate: false)
  }

  /// The world gives the seam the access that the answer means, which closes the question.
  func answerLocationDialog(_ answer: LocationDialogAnswer) async throws {
    guard try await locationDialog() != nil else {
      throw SideError(.refused, "the location permission dialog is not open")
    }
  }

  func clearData() async throws { throw ModelDevice.cannot("an installation of the app") }

  /// The purge takes the caches of the folder that the app's files lie in; the databases and the
  /// settings stay.
  func clearCache() async throws { FileBacking(folder: process.folder).clearCaches() }

  /// None: the seam gives the app no way to show one, and the boundary check forbids the system's.
  func notifications() async throws -> [String] { [] }
  /// The seam has no way to ask.
  func otherAlerts() async throws -> [String] { [] }

  func installedApp() async throws -> InstalledApp { throw ModelDevice.cannot("the installed bundle") }
  func backupHolds(_ data: KeptData) async throws -> Bool { throw ModelDevice.cannot("the device's backup") }
}

extension DeviceSystem {
  /// The open question with its text, which only the system's own dialog has (step 31).
  func locationDialogWithText() async throws -> LocationDialog? {
    let dialog = try await locationDialog()
    if dialog != nil, self is ModelSystem { throw ModelDevice.cannot("the text of the location dialog") }
    return dialog
  }
}
