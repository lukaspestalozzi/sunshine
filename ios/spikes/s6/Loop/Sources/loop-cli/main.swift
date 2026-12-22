import Foundation
import Loop

// loop-cli <folder of the pinned tiles> [<runs>]: the measurements, one JSON line each.
// loop-cli <folder of the pinned tiles> check: whether the loop computes what it should.
let folder = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "spec/testdata/mapterhorn"
let last = CommandLine.arguments.last ?? ""

if last == "check" {
  check()
} else {
  measure(folder: folder, runs: Int(last) ?? 10) { line in
    if let data = try? JSONSerialization.data(withJSONObject: line, options: [.sortedKeys]) {
      print(String(decoding: data, as: UTF8.self))
    }
  }
}

func check() {
  let tiles = Tiles(folder: folder)
  // The plausibility horizons of spec/testdata/SETS.md for Interlaken, every 10 degrees.
  let expected = [
    24.49, 21.1, 18.0, 14.54, 11.5, 5.36, 3.52, 3.07, 8.07, 10.61, 14.17, 14.98, 15.07, 16.58, 16.22,
    13.27, 9.3, 10.52, 13.36, 12.23, 11.13, 11.1, 8.65, 5.88, 4.45, 5.17, 2.25, 3.9, 9.02, 10.13,
    16.17, 22.0, 24.79, 26.92, 26.56, 26.63,
  ]
  let angles = horizon(tiles, interlaken, threads: 1)
  var worst = 0.0
  for (index, value) in expected.enumerated() where value >= 3 {
    worst = max(worst, abs(Double(angles[index * 40]) - value))
  }
  print("horizon at Interlaken: at most \(worst) degrees from the plausibility table; \(tiles.count) tiles")
  // The overlay's middle cell against the horizon, over the day.
  let midnight = 1_766_271_600.0
  var steps = 0
  var same = 0
  for step in 0..<288 {
    let now = sun(interlaken, midnight + Double(step) * 300)
    if now.edge <= 0 { continue }
    let cells = overlay(tiles, interlaken, azimuth: now.azimuth, edge: now.edge)
    let angle = Double(angles[Int((now.azimuth * 4).rounded()) % 1440])
    steps += 1
    if cells[212 * 200 + 100] == (now.edge > angle) { same += 1 }
  }
  print("overlay's middle cell agrees with the horizon at \(same) of \(steps) steps; \(tiles.count) tiles")
  print("libwebp \(webPVersion()), altitude \(altitude(tiles, interlaken)) m")
}
