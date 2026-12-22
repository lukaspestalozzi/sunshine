// The page `Settings` with About (CFG-1, CFG-3): its entries in the order of the spec.
import SunshinePresentation
import SwiftUI

struct SettingsPage: View {
  let model: SettingsPageModel

  var body: some View {
    ElementPage(model.root) {
      SettingsList(back: model.back, title: model.title) {
        ElementRow(model.offlineMaps)
        display
        map
        calculation
        storage
        debug
        about
      }
    }
  }

  @ViewBuilder private var display: some View {
    SectionHeading(model.display)
    ElementRow(model.coordinates)
    ElementToggle(model.keepScreenOn)
  }

  @ViewBuilder private var map: some View {
    SectionHeading(model.map)
    ElementRow(model.startAt)
    SettingsLine(model.startAtNote)
    SliderRow(model.opacity, value: model.opacityValue)
  }

  @ViewBuilder private var calculation: some View {
    SectionHeading(model.calculation)
    ElementRow(model.shadeResolution)
    ElementRow(model.customResolution)
  }

  @ViewBuilder private var storage: some View {
    SectionHeading(model.storage)
    ElementRow(model.browsedLimit)
    SettingsButton(model.clearBrowsed)
    SettingsLine(model.clearBrowsedMessage)
    ElementRow(model.reuseSearches)
    SettingsButton(model.clearSaved)
    SettingsLine(model.clearSavedMessage)
  }

  @ViewBuilder private var debug: some View {
    SectionHeading(model.debug)
    ElementToggle(model.timings)
    ElementToggle(model.tiles)
    ElementToggle(model.dayState)
    ElementToggle(model.agreement)
  }

  @ViewBuilder private var about: some View {
    SectionHeading(model.about)
    SettingsLine(model.version, in: .plain)
    LinkRow(model.licence)
    LinkRow(model.mapAttribution)
    LinkRow(model.elevationAttribution)
    LinkRow(model.searchAttribution)
    SettingsLine(model.icons, in: .plain)
    SettingsLine(model.font, in: .plain)
    SettingsButton(model.licences)
  }
}
