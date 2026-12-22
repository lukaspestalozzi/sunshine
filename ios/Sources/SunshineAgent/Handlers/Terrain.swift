/// The agent's side of the steps 20 to 24, 202. Package 07 fills it.
enum TerrainHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? { nil }
}
