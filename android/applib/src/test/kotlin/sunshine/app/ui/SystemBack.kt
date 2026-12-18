package sunshine.app.ui

import android.app.Activity
import android.os.Build
import android.os.SystemClock
import android.view.KeyEvent
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import androidx.activity.ComponentActivity
import androidx.activity.ComponentDialog
import org.robolectric.shadows.ShadowApplication
import org.robolectric.shadows.ShadowDialog

/**
 * The platform's back in a unit test, as the harness's step 81 models it on the JVM: a dialog's
 * window takes the back itself; else the app's top `OnBackInvokedCallback` (Android 13 and
 * newer); else the activity's back dispatcher; else the platform's default, which moves the task
 * to the background. With the keyboard shown, [beforeKeyboard] is what the app gets first.
 *
 * Robolectric does not read the manifest's `enableOnBackInvokedCallback`; [optIn] sets it, as
 * `:app`'s manifest has it.
 */
internal object SystemBack {
    fun optIn() {
        ShadowApplication.setEnableOnBackInvokedCallback(true)
    }

    /** One back, without the keyboard. */
    fun press(activity: ComponentActivity) {
        val dialog = ShadowDialog.getShownDialogs().lastOrNull { it.isShowing }
        if (dialog is ComponentDialog) {
            dialog.onBackPressedDispatcher.onBackPressed()
            return
        }
        val callback = topCallback(activity, minPriority = 0)
        when {
            callback != null -> callback.onBackInvoked()
            activity.onBackPressedDispatcher.hasEnabledCallbacks() -> activity.onBackPressedDispatcher.onBackPressed()
            activity.isTaskRoot -> activity.moveTaskToBack(true)
            else -> activity.finish()
        }
    }

    /**
     * One back with the keyboard shown: true when the app took it before the keyboard, in its
     * pre-IME key handling or by a callback of overlay priority; false when the keyboard would.
     */
    fun beforeKeyboard(activity: ComponentActivity): Boolean {
        val decor = activity.window.decorView
        val down = SystemClock.uptimeMillis()
        if (decor.dispatchKeyEventPreIme(KeyEvent(down, down, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_BACK, 0))) {
            decor.dispatchKeyEventPreIme(KeyEvent(down, SystemClock.uptimeMillis(), KeyEvent.ACTION_UP, KeyEvent.KEYCODE_BACK, 0))
            return true
        }
        val overlay = topCallback(activity, OnBackInvokedDispatcher.PRIORITY_OVERLAY) ?: return false
        overlay.onBackInvoked()
        return true
    }

    /** The app's callbacks in the activity's window, by priority from the top: the platform's own left out. */
    fun callbacks(activity: Activity): List<Pair<Int, OnBackInvokedCallback>> {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return emptyList()
        val dispatcher: Any = activity.onBackInvokedDispatcher
        val actual = field(dispatcher, "mActualDispatcher") ?: dispatcher
        val byPriority = fields(actual).firstNotNullOfOrNull { it as? java.util.TreeMap<*, *> } ?: return emptyList()
        return byPriority.descendingMap().flatMap { (priority, list) ->
            (list as List<*>).asReversed()
                .filterIsInstance<OnBackInvokedCallback>()
                .filterNot { it.javaClass.name.startsWith("android.") }
                .map { (priority as Int) to it }
        }
    }

    private fun topCallback(activity: Activity, minPriority: Int): OnBackInvokedCallback? =
        callbacks(activity).firstOrNull { it.first >= minPriority }?.second

    private fun field(owner: Any, name: String): Any? = generateSequence<Class<*>>(owner.javaClass) { it.superclass }
        .firstNotNullOfOrNull { c -> c.declaredFields.firstOrNull { it.name == name } }
        ?.let {
            it.isAccessible = true
            it.get(owner)
        }

    private fun fields(owner: Any): List<Any?> = generateSequence<Class<*>>(owner.javaClass) { it.superclass }
        .flatMap { it.declaredFields.asSequence() }
        .filterNot { java.lang.reflect.Modifier.isStatic(it.modifiers) }
        .map {
            it.isAccessible = true
            it.get(owner)
        }
        .toList()
}
