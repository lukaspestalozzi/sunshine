package com.sunshine.app

import android.app.Activity
import android.app.AlertDialog
import android.app.DatePickerDialog
import android.app.TimePickerDialog
import android.content.Context
import android.content.res.Configuration
import android.view.ContextThemeWrapper
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.util.Locale

/**
 * The phone's own pickers for the date and the time (INFO-4). `answer` gets what `OK` has chosen, and null when a picker
 * was closed in any other way. Dates and times are written as in `app/src/platform/shell.ts`.
 */
class Pickers(private val activity: Activity, private val answer: (String?) -> Unit) {
    private var open: AlertDialog? = null
    private lateinit var make: () -> AlertDialog
    private var chosen: String? = null

    /** The selected date, and the first and the last that can be chosen. */
    fun openDate(dates: String) {
        val (selected, first, last) = dates.split(' ').map(LocalDate::parse)
        open {
            val dialog =
                DatePickerDialog(
                    english(), { _, year, month, day -> chosen = LocalDate.of(year, month + 1, day).toString() },
                    selected.year, selected.monthValue - 1, selected.dayOfMonth,
                )
            dialog.datePicker.minDate = first.millis
            dialog.datePicker.maxDate = last.millis
            // By itself, the picker writes its title in the phone's language.
            dialog.datePicker.dispatchConfigurationChanged(dialog.context.resources.configuration)
            dialog
        }
    }

    fun openTime(time: String) {
        val selected = LocalTime.parse(time)
        open {
            TimePickerDialog(
                english(), { _, hour, minute -> chosen = LocalTime.of(hour, minute).toString() },
                selected.hour, selected.minute, true,
            )
        }
    }

    /** A second tap on the button can arrive while the picker opens. */
    private fun open(make: () -> AlertDialog) {
        if (open != null) return
        this.make = make
        chosen = null
        show(make())
    }

    private fun show(dialog: AlertDialog) {
        open = dialog
        dialog.setOnDismissListener {
            open = null
            answer(chosen)
        }
        dialog.show()
    }

    /** A picker suits the window in which it was opened. In a new one, another takes its place and goes on as it was. */
    fun fitWindow() {
        val before = open?.takeIf { it.isShowing } ?: return
        val state = before.onSaveInstanceState()
        close()
        val now = make()
        now.onRestoreInstanceState(state)
        show(now)
    }

    /** Closes the picker without an answer. */
    fun close() {
        open?.setOnDismissListener(null)
        open?.dismiss()
        open = null
    }

    /** The phone's look with the app's language. The week begins as the phone has it. */
    private fun english(): Context {
        val configuration = Configuration()
        configuration.setLocale(Locale.Builder().setLanguage("en").setRegion(Locale.getDefault().country).build())
        return ContextThemeWrapper(activity, android.R.style.Theme_DeviceDefault_Light).apply { applyOverrideConfiguration(configuration) }
    }

    private val LocalDate.millis: Long
        get() = atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()
}
