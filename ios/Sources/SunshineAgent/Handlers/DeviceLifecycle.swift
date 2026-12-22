/// The agent's side of the steps 2, 44 to 61, 209, 210, 219, 251, 255. Package 09 fills it.
enum DeviceLifecycleHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? { nil }
}
