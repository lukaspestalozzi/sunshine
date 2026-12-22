import Foundation
import SunshineAgent

/// The app's process on the model: an agent with its app. An end discards every object of it and
/// keeps the files; a start builds anew (D6.4, steps 54, 58, 59 and 61).
@MainActor
final class ModelProcess: AppProcess {
  private(set) var agent: Agent?
  private(set) var isInFront = false
  let factory: AppFactory
  let folder: String
  /// What the system keeps of the scene over the process's end.
  private var savedState: Data?
  /// What an ended process has left running; the runner reports it.
  private(set) var leftovers: [String] = []

  init(factory: AppFactory, folder: String) {
    self.factory = factory
    self.folder = folder
    agent = makeAgent()
  }

  private func makeAgent() -> Agent {
    Agent(factory: factory, backing: FileBacking(folder: folder), restored: savedState)
  }

  var isRunning: Bool { agent != nil }

  func start() async throws {
    guard agent == nil else { return }
    agent = makeAgent()
    savedState = nil
    isInFront = true
  }

  func end(_ how: EndKind) async throws {
    guard let agent else { return }
    if how == .powerLoss { throw ModelDevice.cannot("a power loss restarts the device") }
    let kept = agent.savedState
    self.agent = nil
    isInFront = false
    savedState = how == .closedByUser || how == .discarded ? nil : kept
    leftovers += await agent.endProcess()
  }

  /// A new scenario finds the running process in front, also where the last one had left it.
  func prepare() { isInFront = isRunning }

  func leave() throws {
    try agent?.leaveFront()
    isInFront = false
  }

  func comeBack() throws {
    try agent?.returnToFront()
    isInFront = true
  }

  /// The app of the running process; a member that needs it fails without one.
  func app() throws -> any HostedApp {
    guard let agent else { throw SideError(.refused, "the app is not running") }
    return try agent.running()
  }
}
