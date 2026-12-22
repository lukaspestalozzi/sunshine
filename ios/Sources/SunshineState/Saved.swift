// What a return after the system ended the app restores (VIEW-4). What is stored in any case (STATE-4)
// is not here, nor what the rule says is lost: the text of the search field, unsaved custom values and
// a wait for a position.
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
  /// What the open date or clock dialog shows as picked, before its `OK`.
  public var pickedDate: CivilDate?
  public var pickedTime: WallTime?

  public init(
    page: Page, dialog: Dialog?, camera: Camera, selected: Instant, overlay: OverlayChoice, pageArea: OverlayArea?,
    pickedDate: CivilDate? = nil, pickedTime: WallTime? = nil
  ) {
    self.page = page
    self.dialog = dialog
    self.camera = camera
    self.selected = selected
    self.overlay = overlay
    self.pageArea = pageArea
    self.pickedDate = pickedDate
    self.pickedTime = pickedTime
  }
}
