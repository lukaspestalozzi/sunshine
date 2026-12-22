import SwiftUI
import CoreLocation
import BackgroundTasks

@MainActor @Observable final class Model: NSObject, CLLocationManagerDelegate {
  static let shared = Model()
  var access = "none"
  var position = "none"
  var task = "none"
  @ObservationIgnored let manager = CLLocationManager()
  override init() { super.init(); manager.delegate = self }
  nonisolated func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
    let s = "\(m.authorizationStatus.rawValue)/\(m.accuracyAuthorization.rawValue)"
    Task { @MainActor in self.access = s; if s.hasPrefix("4") || s.hasPrefix("3") { self.manager.startUpdatingLocation() } }
  }
  nonisolated func locationManager(_ m: CLLocationManager, didUpdateLocations l: [CLLocation]) {
    let p = l.last!; let s = String(format: "%.4f %.4f acc %.0f", p.coordinate.latitude, p.coordinate.longitude, p.horizontalAccuracy)
    Task { @MainActor in self.position = s }
  }
  nonisolated func locationManager(_ m: CLLocationManager, didFailWithError e: Error) {}
  func registerTask() {
    let ok = BGTaskScheduler.shared.register(forTaskWithIdentifier: "com.sunshine.probe.region", using: .main) { t in
      MainActor.assumeIsolated {
        guard let t = t as? BGContinuedProcessingTask else { self.task = "wrong type"; return }
        self.task = "running"; t.progress.totalUnitCount = 1000
        t.expirationHandler = { Task { @MainActor in self.task = "expired" } }
        Task { @MainActor in for i in 0..<1000 { t.progress.completedUnitCount = Int64(i); self.count = i; try? await Task.sleep(for: .milliseconds(200)) } }
      }
    }
    task = "registered \(ok)"
  }
  var count = 0
  func submit() {
    let r = BGContinuedProcessingTaskRequest(identifier: "com.sunshine.probe.region", title: "Region", subtitle: "Downloading")
    r.strategy = .fail
    do { try BGTaskScheduler.shared.submit(r); if task.hasPrefix("reg") { task = "submitted" } } catch { task = "error \(error)" }
  }
}

@main struct ProbeApp: App {
  init() { Model.shared.registerTask() }
  var body: some Scene { WindowGroup { ContentView() } }
}

struct ContentView: View {
  @SceneStorage("n") var n = 0
  @State var m = Model.shared
  var body: some View {
    GeometryReader { g in
      VStack(spacing: 8) {
        Text("n=\(n)").accessibilityIdentifier("n")
        Button("Add") { n += 1 }.accessibilityIdentifier("add")
        Button("Ask") { m.manager.requestWhenInUseAuthorization() }.accessibilityIdentifier("ask")
        Button("Submit") { m.submit() }.accessibilityIdentifier("submit")
        Text(m.access).accessibilityIdentifier("access")
        Text(m.position).accessibilityIdentifier("position")
        Text("\(m.task) | \(m.count)").accessibilityIdentifier("task")
        Text("\(Int(g.size.width))x\(Int(g.size.height))").accessibilityIdentifier("size")
        Text("heading \(CLLocationManager.headingAvailable() ? "yes" : "no")").accessibilityIdentifier("heading")
        Text("Body").font(.body)
      }.frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }
}
