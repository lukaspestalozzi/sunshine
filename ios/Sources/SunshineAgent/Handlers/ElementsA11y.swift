/// The agent's side of the steps 100 to 123, 185 to 188, 222, 264. Package 11 fills it.
enum ElementsA11yHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? { nil }
}
