// The clock dialog over the system's wheels, hours from 0 to 23 (INFO-4, decision I3).
import SunshineCore
import SunshinePresentation
import SwiftUI

struct ClockDialog: View {
  let model: ClockPickerModel

  var body: some View {
    PickerDialog(root: model.root, title: model.title, cancel: model.cancel, ok: model.ok) {
      DatePicker("", selection: time, displayedComponents: .hourAndMinute)
        .datePickerStyle(.wheel)
    }
  }

  /// The time on a day without a meaning: the wheels show no date.
  private var time: Binding<Date> {
    Binding(
      get: { PickerCalendar.date(CivilDate(year: 2001, month: 1, day: 1), model.time) },
      set: { picked in
        let parts = PickerCalendar.calendar.dateComponents([.hour, .minute], from: picked)
        guard let hour = parts.hour, let minute = parts.minute else { return }
        model.pick(WallTime(hour: hour, minute: minute))
      })
  }
}
