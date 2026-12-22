/// The agent's side of the steps 124 to 146, 226 to 233, 250. Package 12 fills it.
enum LayoutPixelsHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? { nil }
}
