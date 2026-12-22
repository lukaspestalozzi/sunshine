// The date dialog over the system's calendar (INFO-4, decision I3).
import SunshineCore
import SunshinePresentation
import SwiftUI

struct DateDialog: View {
  let model: DatePickerModel

  var body: some View {
    PickerDialog(root: model.root, title: model.title, cancel: model.cancel, ok: model.ok) {
      DatePicker("", selection: date, in: day(model.first)...day(model.last), displayedComponents: .date)
        .datePickerStyle(.graphical)
    }
  }

  private var date: Binding<Date> {
    Binding(
      get: { day(model.date) },
      set: { picked in
        let parts = PickerCalendar.calendar.dateComponents([.year, .month, .day], from: picked)
        guard let year = parts.year, let month = parts.month, let day = parts.day else { return }
        model.pick(CivilDate(year: year, month: month, day: day))
      })
  }

  /// Noon of a date in the picker's calendar.
  private func day(_ date: CivilDate) -> Date {
    PickerCalendar.date(date, WallTime(hour: 12, minute: 0))
  }
}

/// A dialog around one of the system's pickers: its title, the picker, `Cancel` and `OK` (APPLE-3).
struct PickerDialog<Content: View>: View {
  let root: Element
  let title: Element
  let cancel: Element
  let ok: Element
  @ViewBuilder let picker: () -> Content

  var body: some View {
    ElementGroup(root) {
      VStack(alignment: .leading, spacing: CGFloat(Metrics.gap)) {
        ElementText(title, .title)
        picker()
          .labelsHidden()
          .tint(Color(Palette.ink))
          .environment(\.locale, PickerCalendar.locale)
          .environment(\.calendar, PickerCalendar.calendar)
          .environment(\.timeZone, PickerCalendar.calendar.timeZone)
          .frame(maxWidth: .infinity)
        HStack(spacing: CGFloat(Metrics.gap)) {
          Spacer(minLength: 0)
          ElementButton(cancel, .edged)
          ElementButton(ok, .sun)
        }
      }
      .padding(CGFloat(Metrics.padding))
    }
  }
}

/// How the system's pickers read a date and a time: as they are written, in UTC, so that no clock change
/// of the device's zone gets into them; with English names, the week from Monday and 24 hours whatever
/// the device's settings (INFO-4, decisions I3 and I17).
@MainActor enum PickerCalendar {
  static var locale: Locale { Locale(identifier: "en_GB") }

  static var calendar: Calendar {
    var calendar = Calendar(identifier: .gregorian)
    calendar.locale = locale
    calendar.firstWeekday = 2
    if let utc = TimeZone(secondsFromGMT: 0) { calendar.timeZone = utc }
    return calendar
  }

  static func date(_ date: CivilDate, _ time: WallTime) -> Date {
    let parts = DateComponents(
      year: date.year, month: date.month, day: date.day, hour: time.hour, minute: time.minute)
    // The Gregorian calendar has every date that the app gives.
    return calendar.date(from: parts) ?? Date(timeIntervalSinceReferenceDate: 0)
  }
}
