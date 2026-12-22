import SunshineAgent

/// The agent of the running process, by the messages of the link without its socket (D6.2).
struct ModelSide: Side {
  private let direct: DirectSide
  init(process: ModelProcess) { direct = DirectSide { process.agent } }
  func send(_ r: SideRequest) async throws -> SideResponse { try await direct.send(r) }
}
