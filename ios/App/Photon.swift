import Foundation

/// Photon, the server that finds places (SRC-1).
@MainActor
final class Photon {
    #if TESTING
        /// The tests' own server, `app/tests/tile-server.ts`.
        private static let address = "http://127.0.0.1:8123"
    #else
        private static let address = "https://photon.komoot.io"
    #endif

    private let gate: Gate

    init(userAgent: String) {
        // NETW-4, NETW-6
        gate = Gate(userAgent: userAgent, limits: Limits(inProgress: 1, timeout: .seconds(10), mustBeComplete: true))
    }

    /// Sends a question, which is the part of the address after `?`. `answer` gets a text, or nothing for a failure (NETW-6),
    /// unless the request is dropped.
    func get(_ question: String, answer: @escaping (Data?) -> Void) -> Gate.Request {
        let request = Gate.Request(at: gate)
        request.send(URLRequest(url: URL(string: "\(Self.address)/api/?\(question)")!)) { said in
            answer(said.flatMap { $0.response.statusCode == 200 ? $0.body : nil })
        }
        return request
    }
}
