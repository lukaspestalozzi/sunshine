/// The agent's side of the steps 5 to 19, 163 to 176, 262. Package 06 fills it.
enum NetworkHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? { nil }
}
