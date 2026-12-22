/// Answers a message, or gives nil when the message is not its own. A handler may reach the app
/// under test as `agent.app`, the seam as `agent.platform`, and every module of the app: it is code
/// of the test build in the app's process.
public typealias SideHandler = @MainActor (Agent, SideRequest) async throws -> SideResponse?

/// The registry of the areas' handlers (design D6.2), each in its file under `Handlers/`. The first
/// one that answers a message has it; what none answers goes to the agent itself, which knows the
/// simulated platform, and there fails with `noHandler`.
public enum SideHandlers {
  public static let all: [SideHandler] = [
    NetworkHandlers.handle, TerrainHandlers.handle, LocationStorageHandlers.handle, DeviceLifecycleHandlers.handle,
    GesturesControlsHandlers.handle, ElementsA11yHandlers.handle, LayoutPixelsHandlers.handle, MapTimingHandlers.handle,
  ]
}
