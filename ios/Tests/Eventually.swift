import XCTest

/// Waits up to 60 s.
@MainActor
func eventually(_ what: String, until condition: () async throws -> Bool) async throws {
    for _ in 0..<300 {
        if try await condition() { return }
        try await Task.sleep(for: .milliseconds(200))
    }
    XCTFail("Still waiting for: \(what)")
}
