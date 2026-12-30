import XCTest

@testable import Sunshine

/// What the shell does when the page's process ends again and again, without a page.
@MainActor
final class PageEndsTests: XCTestCase {
    /// AD-11
    func testTheThirdEndWithinAMinuteIsOneTooMany() async {
        let start = ContinuousClock.now
        let cases: [([Double], [Bool])] = [
            ([0, 1, 2], [false, false, true]),
            ([0, 30, 60], [false, false, true]),
            ([0, 30, 61, 90, 91], [false, false, false, true, true]),
            ([0, 61, 122, 183], [false, false, false, false]),
        ]
        for (seconds, expected) in cases {
            var ends = PageEnds()
            XCTAssertEqual(seconds.map { ends.areTooMany(with: start + .seconds($0)) }, expected, "\(seconds)")
        }
    }

    /// STATE-4: every other setting stays, and what can't be read stays as it is.
    func testSwitchingTheOverlayOffChangesNothingElse() async throws {
        defer { Kept.settings.text = nil }
        Kept.settings.text = #"{"coordinates":"Swiss grid LV95","overlayOpacity":60,"overlay":true,"hintDismissed":true}"#
        Kept.switchOverlayOff()
        let text = try XCTUnwrap(Kept.settings.text)
        let settings = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? NSDictionary
        XCTAssertEqual(settings, ["coordinates": "Swiss grid LV95", "overlayOpacity": 60, "overlay": false, "hintDismissed": true])
        // The page takes only `false`, not 0.
        XCTAssertTrue(text.contains(#""overlay":false"#), text)
        for other in [nil, "nonsense", "[1]"] {
            Kept.settings.text = other
            Kept.switchOverlayOff()
            XCTAssertEqual(Kept.settings.text, other)
        }
    }
}
