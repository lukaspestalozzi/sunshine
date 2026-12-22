import Foundation

public let interlaken = Place(46.6863, 7.8632)

/// One work of the spike with its bound of BUDGET-4 in ms.
struct Work {
  let what: String
  let bound: Double
  let run: () -> Double
}

/// Runs every work once cold and then `runs` times with its tiles in memory; `report` gets one
/// JSON object per work: the median, the extremes, their ratio and every run in ms.
public func measure(folder: String, runs: Int, report: ([String: Any]) -> Void) {
  let tiles = Tiles(folder: folder)
  let threads = max(1, ProcessInfo.processInfo.activeProcessorCount - 1)
  let works = [
    Work(what: "altitude", bound: 0.1) {
      // Too short for one reading: 10 000 places, and the time of one of them.
      var sum = 0.0
      for index in 0..<10_000 { sum += altitude(tiles, Place(46.6863 + Double(index % 100) * 1e-5, 7.8632)) }
      return sum
    },
    Work(what: "horizon", bound: 300) { Double(horizon(tiles, interlaken, threads: threads)[0]) },
    Work(what: "horizon on one thread", bound: 300) { Double(horizon(tiles, interlaken, threads: 1)[0]) },
    Work(what: "overlay day", bound: 110_000) { overlayDay(tiles, interlaken).reduce(0, +) },
  ]
  for work in works {
    let scale = work.what == "altitude" ? 10_000.0 : 1
    let coldStart = DispatchTime.now().uptimeNanoseconds
    var check = work.run()
    let cold = Double(DispatchTime.now().uptimeNanoseconds - coldStart) / 1e6 / scale
    var times: [Double] = []
    for _ in 0..<runs {
      let start = DispatchTime.now().uptimeNanoseconds
      check = work.run()
      times.append(Double(DispatchTime.now().uptimeNanoseconds - start) / 1e6 / scale)
    }
    let sorted = times.sorted()
    let middle = (sorted[(runs - 1) / 2] + sorted[runs / 2]) / 2
    report([
      "what": work.what, "runs": runs, "median_ms": rounded(middle), "min_ms": rounded(sorted[0]),
      "max_ms": rounded(sorted[runs - 1]), "spread": (sorted[runs - 1] / sorted[0] * 100).rounded() / 100,
      "cold_ms": rounded(cold), "bound_ms": work.bound, "threads": threads, "tiles": tiles.count,
      "check": rounded(check), "all_ms": times.map(rounded),
    ])
  }
}

private func rounded(_ value: Double) -> Double {
  value.isFinite ? (value * 100_000).rounded() / 100_000 : -1
}
