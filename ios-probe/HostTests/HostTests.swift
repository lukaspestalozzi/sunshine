import XCTest
import UIKit
import SwiftUI
@testable import Probe

@MainActor final class HostTests: XCTestCase {
  // In the app's process: how fast can a fresh root be shown, laid out and read, 100 times.
  func testInProcessRoots() throws {
    let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene)
    print("PROBE host window \(scene.effectiveGeometry.coordinateSpace.bounds.size)")
    let t = Date()
    for _ in 0..<100 {
      let w = UIWindow(windowScene: scene); w.rootViewController = UIHostingController(rootView: ContentView())
      w.makeKeyAndVisible(); w.layoutIfNeeded()
      RunLoop.main.run(until: Date().addingTimeInterval(0.02)); w.isHidden = true
    }
    print("PROBE host 100 roots s \(Date().timeIntervalSince(t))")
  }
}
