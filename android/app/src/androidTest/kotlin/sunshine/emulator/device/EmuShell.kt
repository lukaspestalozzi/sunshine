package sunshine.emulator.device

import android.app.UiAutomation
import android.os.Build
import android.os.ParcelFileDescriptor
import androidx.test.platform.app.InstrumentationRegistry
import java.io.InputStream
import java.util.concurrent.TimeUnit

/**
 * Shell commands on the emulator, run as the shell user through `UiAutomation` (design D5.2,
 * D6.2): what `adb shell` can do (`settings`, `wm`, `cmd`, `appops`, `pm`, `dumpsys`, `logcat`),
 * from inside the scenario's process, so that a step sets and reads the platform itself.
 *
 * The platform runs a command without a shell (`Runtime.exec`): its words are split at white
 * space, and there is no quoting, no pipe, no redirection and no `;`. [run] therefore takes the
 * words one by one and refuses a word with white space or a quote, rather than run something
 * else than was meant. What needs a shell (a pipe, a text with spaces) is not done here.
 */
class EmuShell(private val automation: () -> UiAutomation = { InstrumentationRegistry.getInstrumentation().uiAutomation }) {
    /** What a command printed. [err] is empty before Android 12, whose `UiAutomation` gives no standard error. */
    data class Output(val out: String, val err: String) {
        override fun toString(): String = if (err.isEmpty()) out else "$out\n[stderr] $err"
    }

    /** Runs the command of [words] and returns what it printed; waits at most [timeoutMs] for its end. */
    fun run(vararg words: String, timeoutMs: Long = TIMEOUT_MS): Output {
        require(words.isNotEmpty()) { "no command" }
        for (w in words) {
            require(w.isNotEmpty() && w.none { it.isWhitespace() || it == '"' || it == '\'' || it == '\\' }) {
                "the shell of UiAutomation splits at white space and knows no quoting: the word \"$w\" cannot be passed"
            }
        }
        val command = words.joinToString(" ")
        val ui = automation()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val (stdout, stdin, stderr) = ui.executeShellCommandRwe(command)
            stdin.close()
            val err = ReadAll(stderr)
            val out = read(stdout, timeoutMs, command)
            return Output(out, err.await(timeoutMs, command))
        }
        return Output(read(ui.executeShellCommand(command), timeoutMs, command), "")
    }

    /** Runs a command given as one text of words separated by single spaces (see [run]). */
    fun line(text: String, timeoutMs: Long = TIMEOUT_MS): Output =
        run(*text.trim().split(Regex(" +")).toTypedArray(), timeoutMs = timeoutMs)

    private fun read(pfd: ParcelFileDescriptor, timeoutMs: Long, command: String): String = ReadAll(pfd).await(timeoutMs, command)

    /** Reads a stream to its end on a thread of its own, so that a command that never ends cannot hold the step forever. */
    private class ReadAll(pfd: ParcelFileDescriptor) {
        private val result = java.util.concurrent.CompletableFuture<String>()

        init {
            Thread({
                try {
                    val text = ParcelFileDescriptor.AutoCloseInputStream(pfd).use { s: InputStream ->
                        s.readBytes().toString(Charsets.UTF_8)
                    }
                    result.complete(text)
                } catch (e: Throwable) {
                    result.completeExceptionally(e)
                }
            }, "EmuShell reader").apply { isDaemon = true }.start()
        }

        fun await(timeoutMs: Long, command: String): String = try {
            result.get(timeoutMs, TimeUnit.MILLISECONDS)
        } catch (e: java.util.concurrent.TimeoutException) {
            throw IllegalStateException("the shell command `$command` did not end within ${timeoutMs / 1000} s")
        } catch (e: java.util.concurrent.ExecutionException) {
            throw IllegalStateException("the output of the shell command `$command` could not be read: ${e.cause}", e.cause)
        }
    }

    companion object {
        /** How long a command may take. */
        const val TIMEOUT_MS = 30_000L
    }
}
