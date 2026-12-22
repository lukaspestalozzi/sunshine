// The decoded pictures of the map's tiles (design D10): made off the main thread by the map view's
// decoder, kept while the tiles are in view, and a few more for the way back.
import Foundation
import SunshineCore
import SunshinePlatform
import SunshineState

@MainActor final class TilePictures {
  private struct Picture {
    /// The file that is decoded or on its way.
    var file: Data
    var image: (any Sendable)?
    /// Whether there is a result of this file or of the one before it.
    var isReady = false
    var lastUsed: UInt64 = 0
  }

  /// nil: a tile's file is all that is needed.
  var decoder: (@Sendable (Data) -> (any Sendable)?)?
  /// A picture has come.
  var onReady: (@MainActor () -> Void)?

  private let app: AppState
  private var pictures: [TileKey: Picture] = [:]
  private var frame: UInt64 = 0

  /// How many pictures out of view stay: 256 KiB each.
  private static let spare = 64

  init(_ app: AppState) {
    self.app = app
  }

  func beginFrame() { frame += 1 }

  /// Drops the pictures out of view that were shown longest ago.
  func endFrame() {
    guard pictures.count > Self.spare else { return }
    let old = pictures.filter { $0.value.lastUsed != frame && $0.value.isReady }
      .sorted { $0.value.lastUsed > $1.value.lastUsed }
    for one in old.dropFirst(Self.spare) { pictures[one.key] = nil }
  }

  /// Whether a tile can be drawn; starts the decoding of a file that is new.
  func isReady(_ key: TileKey, _ file: Data) -> Bool {
    guard let decoder else { return true }
    if pictures[key]?.file != file {
      var picture = pictures[key] ?? Picture(file: file)
      picture.file = file
      pictures[key] = picture
      app.platform.tasks.io(
        "map picture", { decoder(file) }, then: { [weak self] in self?.decoded(key, file, $0) })
    }
    pictures[key]?.lastUsed = frame
    return pictures[key]?.isReady == true
  }

  func picture(of key: TileKey) -> (any Sendable)? { pictures[key]?.image }

  private func decoded(_ key: TileKey, _ file: Data, _ image: (any Sendable)?) {
    guard pictures[key]?.file == file else { return }
    pictures[key]?.image = image
    pictures[key]?.isReady = true
    onReady?()
  }
}
