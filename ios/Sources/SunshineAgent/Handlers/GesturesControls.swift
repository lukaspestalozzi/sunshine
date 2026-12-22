/// The agent's side of the steps 62 to 69, 74 to 99, 221. Package 10 fills it.
enum GesturesControlsHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? { nil }
}
