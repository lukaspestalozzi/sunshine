// The page `Offline maps` (REG-2, REG-3, REG-6, KEEP-4): the button with its line, the regions, and the
// storage used.
import SunshinePresentation
import SwiftUI

struct OfflineMapsPage: View {
  let model: OfflineMapsPageModel

  var body: some View {
    ElementPage(model.root) {
      SettingsList(back: model.back, title: model.title) {
        ElementButton(model.download, .sun)
          .padding(.horizontal, CGFloat(Metrics.padding))
          .padding(.top, CGFloat(Metrics.padding))
          .padding(.bottom, CGFloat(Metrics.smallPadding))
        SettingsLine(model.info)
        SectionHeading(model.regionsHeading)
        if model.noRegions.isShown {
          SettingsLine(model.noRegions)
        }
        regions
        VStack(alignment: .leading, spacing: 0) {
          SettingsLine(model.mapStorage)
          SettingsLine(model.elevationStorage)
        }
        .padding(.top, CGFloat(2 * Metrics.padding))
      }
    }
  }

  private var regions: some View {
    ElementGroup(model.regions) {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(model.regions.rows) { row in
          RegionRowView(row: row)
        }
      }
    }
  }
}

/// A region: its name over its status line, and its delete button at the right.
private struct RegionRowView: View {
  let row: RegionRow

  var body: some View {
    ElementGroup(row) {
      HStack(spacing: CGFloat(Metrics.gap)) {
        VStack(alignment: .leading, spacing: CGFloat(Metrics.lineGap)) {
          ElementText(row.title)
          ElementText(row.status, .small, in: .secondary)
        }
        Spacer(minLength: 0)
        ElementButton(row.delete, .destructive)
      }
      .padding(.leading, CGFloat(Metrics.padding))
      .padding(.trailing, CGFloat(Metrics.smallPadding))
      .padding(.vertical, CGFloat(Metrics.smallPadding))
    }
  }
}
