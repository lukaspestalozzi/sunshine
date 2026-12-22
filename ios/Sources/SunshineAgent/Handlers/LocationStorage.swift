/// The agent's side of the steps 25 to 43, 177 to 183, 203 to 206, 248, 256 to 260, 263. Package 08 fills it.
enum LocationStorageHandlers {
  @MainActor
  static func handle(_ agent: Agent, _ r: SideRequest) async throws -> SideResponse? { nil }
}
