// The requests to Photon: one in progress (FIND-2, NETW-7).
import SunshineCore
import SunshinePlatform

@MainActor public final class Photon: Service {
  private let platform: Platform
  private let scheduler: Scheduler
  private var last: Cancel?

  public init(platform: Platform, scheduler: Scheduler) {
    self.platform = platform
    self.scheduler = scheduler
  }

  /// Searches for a text near `bias`; the request before is dropped, and its `done` never comes. An
  /// unreadable answer fails with `network`.
  public func search(
    _ text: String, bias: LatLon, _ done: @escaping @MainActor (Result<[Place], RequestFailure>) -> Void
  ) -> Cancel {
    last?.cancel()
    let query = photonQuery(text: text, bias: bias).map { "\($0.name)=\(Self.encoded($0.value))" }
    let request = scheduler.request("\(Source.search)api/?\(query.joined(separator: "&"))", .search) {
      done(Self.places($0))
    }
    last = request
    return request
  }

  public func shutDown() { last?.cancel() }

  private static func places(_ result: Result<Answer, RequestFailure>) -> Result<[Place], RequestFailure> {
    result.flatMap { answer in
      // For Photon every other status is a failure, 404 too (NETW-6).
      guard answer.status == 200 else { return .failure(.status(answer.status)) }
      guard let places = try? parsePhotonAnswer(answer.body) else { return .failure(.network) }
      return .success(places)
    }
  }

  /// A value in a query: every byte but the unreserved ones of RFC 3986 as `%XX`.
  static func encoded(_ text: String) -> String {
    let hex = Array("0123456789ABCDEF")
    return text.utf8.reduce(into: "") { result, byte in
      switch byte {
      case UInt8(ascii: "a")...UInt8(ascii: "z"), UInt8(ascii: "A")...UInt8(ascii: "Z"),
        UInt8(ascii: "0")...UInt8(ascii: "9"), UInt8(ascii: "-"), UInt8(ascii: "."), UInt8(ascii: "_"),
        UInt8(ascii: "~"):
        result.append(Character(UnicodeScalar(byte)))
      default:
        result.append("%")
        result.append(hex[Int(byte >> 4)])
        result.append(hex[Int(byte & 15)])
      }
    }
  }
}
