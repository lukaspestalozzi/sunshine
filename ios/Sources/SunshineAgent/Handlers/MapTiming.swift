/// The agent's side of the steps 141 to 162, 194 to 198, 225, 235 to 242, 247, 261. Package 13 fills it.
enum MapTimingHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? { nil }
}
