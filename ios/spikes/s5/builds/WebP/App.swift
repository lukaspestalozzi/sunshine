import Loop
import SwiftUI

/// An app with the package that holds libwebp, for the time of its build.
@main struct WebPApp: App {
  var body: some Scene {
    WindowGroup { Text("libwebp \(webPVersion())") }
  }
}
