// What a return after the system ended the app restores (VIEW-4). Package 33 completes it: what the
// open page and dialog need beside it.
import SunshineCore
import SunshineEngine

public struct SavedState: Codable, Sendable, Equatable {
  public var page: Page
  public var dialog: Dialog?
  public var camera: Camera
  public var selected: Instant
  public var overlay: OverlayChoice
  /// The area that the open page works on: the map's when `Search` or `Settings` was opened.
  public var pageArea: OverlayArea?

  public init(
    page: Page, dialog: Dialog?, camera: Camera, selected: Instant, overlay: OverlayChoice, pageArea: OverlayArea?
  ) {
    self.page = page
    self.dialog = dialog
    self.camera = camera
    self.selected = selected
    self.overlay = overlay
    self.pageArea = pageArea
  }
}
