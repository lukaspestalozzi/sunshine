package sunshine.emulator.device

import androidx.test.uiautomator.By
import androidx.test.uiautomator.StaleObjectException
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.UiObject2
import java.util.regex.Pattern
import sunshine.harness.device.Device
import sunshine.harness.run.AnswerWord
import sunshine.harness.run.StepFailed
import sunshine.harness.steps.DialogChoices
import sunshine.harness.steps.PermissionTexts

/**
 * The platform's permission dialogs on the emulator (design D6.2; STEPS.md 4.4, steps 29 to 31,
 * 256, 118): the permission controller's real dialog, read and answered by UI Automator. Each
 * element is found by its resource id first (the permission controller's ids, which are the same
 * from Android 10 to 17, whatever the package that holds them), by its text second
 * ([PermissionTexts], the texts of API 37 in English, which the JVM's model shows too).
 *
 * - The location dialog ([DialogKind.LOCATION]) and the notification dialog ([DialogKind.NOTIFICATIONS],
 *   Android 13 and newer) are told apart by their message.
 * - Precise or approximate access (Android 12 and newer): the radio buttons of the accuracy, then
 *   "While using the app"; in the dialog that upgrades approximate to precise access, "While using
 *   the app" for precise and "Keep approximate location" for approximate. Android 10 and 11 offer
 *   no precision: "Allow only while using the app" grants precise access.
 * - Refuses: "Don't allow" (the platform remembers the second refusal itself); refuses for good:
 *   "Don't allow" in the dialog that the platform shows after a refusal, else "Don't allow" and the
 *   platform's own flag of a remembered refusal (`FLAG_PERMISSION_USER_FIXED`, [EmuPositions]),
 *   since the platform remembers a refusal only at the second one. Closes: the back key.
 *
 * A dialog appears some time after the app asked: when a request is open ([LocationApp.Asks]),
 * [shown] waits for it up to [APPEAR_MS].
 */
class EmuDialog(private val device: LocationApp, private val positions: EmuPositions, private val kind: DialogKind) :
    Device.PermissionDialog,
    DialogChoices {
    private val ui: UiDevice get() = UiDevice.getInstance(device.instrumentation)

    override fun shown(): Boolean = message(wait = true)?.let { kindOf(it) == kind } ?: false

    override fun text(): String? = message(wait = false)?.takeIf { kindOf(it) == kind }

    override fun choosesPrecision(): Boolean = kind != DialogKind.LOCATION || precisions()

    override fun offersBothPrecisions(): Boolean = kind == DialogKind.LOCATION && find("permission_location_accuracy_radio_fine") != null &&
        find("permission_location_accuracy_radio_coarse") != null

    /**
     * Why no location dialog came for the app's last request: the access that the app held when it
     * asked, as the platform answers a request without a dialog where the access asked for is held.
     * A grant once (`Only this time`) is held while the app's process lives and ends only some time
     * after the process has gone (round 10: `OneTimePermissionUserManager` tracked the grant with
     * `timeout=60000 killedDelay=5000`, and after the app's close and launch the request was granted
     * without a dialog); on the emulator the app's process is the instrumentation's and lives to the
     * scenario's end, so the platform cannot end that grant within a scenario (design D9, gap 1).
     */
    override fun whyNotShown(): String? {
        if (kind != DialogKind.LOCATION) return null
        val ask = device.asks.lastLocationAsk() ?: return null
        val asked = ask.names.joinToString(", ") { it.substringAfterLast('.') }
        val before = ask.before ?: return "the app asked for $asked; its access before the request could not be read"
        val now = try {
            positions.locationGrants().joinToString("; ")
        } catch (e: Throwable) {
            "not readable ($e)"
        }
        val state = "its access before the request: ${before.joinToString("; ")}; now: $now"
        return when {
            before.any { it.once } ->
                "the app asked for $asked while it held a grant once, which the platform keeps while the app's process lives and ends " +
                    "only some time after the process has gone; on the emulator the app's process is the instrumentation's and lives to " +
                    "the scenario's end, so the platform answered without a dialog (design D9, gap 1; $state)"

            before.filter { it.permission in ask.names }.all { it.granted } ->
                "the app asked for $asked, which it held already, so the platform answered without a dialog ($state)"

            else -> "the platform answered the app's request for $asked without a dialog ($state)"
        }
    }

    override fun notOffered(answer: AnswerWord): String? {
        val text = message(wait = true)
        if (text == null || kindOf(text) != kind) return "the ${kind.word} permission dialog is not shown"
        if (kind == DialogKind.NOTIFICATIONS && (answer == AnswerWord.ALLOWS_APPROXIMATE)) {
            return "the notification permission dialog offers no choice of precision"
        }
        if (kind == DialogKind.LOCATION && answer == AnswerWord.ALLOWS_PRECISE && !upgrade(text) && precisions() &&
            find("permission_location_accuracy_radio_fine") == null
        ) {
            return "the location permission dialog offers no precise access: the app asked only for approximate access"
        }
        if (answer == AnswerWord.ALLOWS_ONCE && find("permission_allow_one_time_button") == null &&
            find("permission_no_upgrade_one_time_button") == null
        ) {
            return "the ${kind.word} permission dialog offers no access once (`${PermissionTexts.ONLY_THIS_TIME}`)"
        }
        return null
    }

    override fun choose(answer: AnswerWord) {
        // The dialog lays itself out again after a choice of precision (its picture changes), so a
        // button found a moment before may be stale (round 4: `StaleObjectException`): try again.
        notOffered(answer)?.let { throw StepFailed(it) }
        val text = message(wait = false) ?: throw StepFailed("the ${kind.word} permission dialog is not shown")
        var tries = 0
        var remember = false
        while (true) {
            try {
                remember = press(answer, text)
                break
            } catch (e: StaleObjectException) {
                if (++tries >= STALE_TRIES) throw StepFailed("the ${kind.word} permission dialog kept changing while it was answered")
                ui.waitForIdle()
            }
        }
        device.asks.answered()
        awaitGone(text)
        // After the dialog has gone: it records its own answer after the tap, which would undo the
        // remembered refusal (review 6: the platform wrote it 50 ms after the harness).
        if (remember) positions.rememberRefusal()
    }

    /**
     * Presses what gives [answer] in the dialog that shows [text]; true where the platform must then
     * be made to remember a refusal for good that the dialog offers no button for.
     */
    private fun press(answer: AnswerWord, text: String): Boolean {
        val upgrade = kind == DialogKind.LOCATION && upgrade(text)
        when (answer) {
            AnswerWord.ALLOWS_PRECISE -> {
                if (kind == DialogKind.LOCATION && !upgrade) {
                    find("permission_location_accuracy_radio_fine")?.click()
                    // The dialog lays itself out again for the chosen precision.
                    ui.waitForIdle()
                }
                tap(if (kind == DialogKind.NOTIFICATIONS) ALLOW_IDS else FOREGROUND_IDS, PermissionTexts.ALLOW)
            }

            AnswerWord.ALLOWS_APPROXIMATE -> {
                if (upgrade) {
                    tap(listOf("permission_no_upgrade_button"), null)
                } else {
                    find("permission_location_accuracy_radio_coarse")?.click()
                        ?: throw StepFailed("the location permission dialog offers no approximate access")
                    tap(FOREGROUND_IDS, PermissionTexts.WHILE_USING)
                }
            }

            AnswerWord.ALLOWS_ONCE -> {
                if (kind == DialogKind.LOCATION && !upgrade) find("permission_location_accuracy_radio_fine")?.click()
                tap(listOf("permission_allow_one_time_button", "permission_no_upgrade_one_time_button"), PermissionTexts.ONLY_THIS_TIME)
            }

            AnswerWord.REFUSES -> tap(if (upgrade) NO_UPGRADE_IDS else DENY_IDS, PermissionTexts.DONT_ALLOW)

            AnswerWord.REFUSES_FOR_GOOD -> {
                val remembered =
                    find(if (upgrade) "permission_no_upgrade_and_dont_ask_again_button" else "permission_deny_and_dont_ask_again_button")
                tap(if (upgrade) NO_UPGRADE_IDS else DENY_IDS, PermissionTexts.DONT_ALLOW)
                return remembered == null && kind == DialogKind.LOCATION && !upgrade
            }

            AnswerWord.CLOSES -> ui.pressBack()
        }
        return false
    }

    /** The dialog's message, or null when no permission dialog is shown; waits for one while a request is open and [wait]. */
    private fun message(wait: Boolean): String? {
        val until = System.nanoTime() + (if (wait && device.asks.requestOpen()) APPEAR_MS else 0L) * 1_000_000
        while (true) {
            val text = textOf("permission_message") ?: byText()
            if (text != null) return text
            if (System.nanoTime() - until > 0) return null
            Thread.sleep(POLL_MS)
        }
    }

    /** The message found by its text where no id gives it. */
    private fun byText(): String? {
        val texts =
            listOf(
                PermissionTexts.LOCATION,
                PermissionTexts.LOCATION_APPROXIMATE,
                PermissionTexts.LOCATION_UPGRADE,
                PermissionTexts.NOTIFICATIONS
            )
        return texts.firstOrNull { ui.findObject(By.text(it)) != null }
    }

    private fun kindOf(text: String): DialogKind? = when {
        text.contains("notification", ignoreCase = true) -> DialogKind.NOTIFICATIONS
        text.contains("location", ignoreCase = true) -> DialogKind.LOCATION
        else -> null
    }

    /**
     * The dialog that upgrades approximate to precise access: `Change Sunshine’s location access
     * from approximate to precise?` on API 37 (round 6: its text names no "precise location"), or
     * its own buttons.
     */
    private fun upgrade(text: String): Boolean = text.contains("to precise", ignoreCase = true) ||
        text.contains("precise location", ignoreCase = true) ||
        find("permission_no_upgrade_button") != null

    /** Android 12 and newer offer a choice of precision. */
    private fun precisions(): Boolean = android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S

    private fun find(id: String): UiObject2? = ui.findObject(By.res(Pattern.compile(".*:id/$id")))

    /**
     * The text of the element [id], or null when there is none or it went while it was read: the
     * dialog lays itself out again and goes after an answer, and an element found a moment before
     * is then stale (round 6: `StaleObjectException` in steps 29 and 30).
     */
    private fun textOf(id: String): String? = try {
        find(id)?.text
    } catch (e: StaleObjectException) {
        null
    }

    /** Taps the first button of [ids] that the dialog shows, else the button with [text]. */
    private fun tap(ids: List<String>, text: String?) {
        for (id in ids) {
            val button = find(id) ?: continue
            if (button.isEnabled) {
                button.click()
                return
            }
        }
        val byText = text?.let { ui.findObject(By.text(it)) }
        if (byText != null) {
            byText.click()
            return
        }
        throw StepFailed(
            "the ${kind.word} permission dialog shows none of the buttons ${ids.joinToString(", ")}${text?.let {
                " nor `$it`"
            } ?: ""}"
        )
    }

    /** Waits until the dialog with [text] is gone (the platform shows the next dialog of the request, if any). */
    private fun awaitGone(text: String) {
        val until = System.nanoTime() + GONE_MS * 1_000_000
        while (System.nanoTime() - until < 0) {
            val now = try {
                find("permission_message")?.text ?: byText()
            } catch (e: StaleObjectException) {
                // The dialog changes or goes: look again.
                Thread.sleep(POLL_MS)
                continue
            }
            if (now == null || now != text) break
            Thread.sleep(POLL_MS)
        }
        device.drain()
    }

    private companion object {
        /** How often an answer is tried again while the dialog lays itself out. */
        const val STALE_TRIES = 3
        const val APPEAR_MS = 5_000L
        const val GONE_MS = 5_000L
        const val POLL_MS = 50L

        val ALLOW_IDS = listOf("permission_allow_button", "permission_allow_foreground_only_button")
        val FOREGROUND_IDS = listOf("permission_allow_foreground_only_button", "permission_allow_button")
        val DENY_IDS = listOf("permission_deny_button", "permission_deny_and_dont_ask_again_button")
        val NO_UPGRADE_IDS = listOf("permission_no_upgrade_button", "permission_no_upgrade_and_dont_ask_again_button")
    }
}

/** The platform's permission dialogs that [EmuDialog] answers, by the word that their steps use. */
enum class DialogKind(val word: String) { LOCATION("location"), NOTIFICATIONS("notification") }
