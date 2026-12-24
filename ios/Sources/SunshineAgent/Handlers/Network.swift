/// The agent's side of the steps 5 to 19, 163 to 176 and 262: nothing beyond the messages that the
/// agent answers itself (`deliver`, `setConnectivity`, and the requests among the idle report's
/// events). The servers, their rules and the request log are the driver's (STEPS 4.2).
enum NetworkHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? { nil }
}
