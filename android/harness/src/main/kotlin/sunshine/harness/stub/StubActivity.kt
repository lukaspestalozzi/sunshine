package sunshine.harness.stub

import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.SemanticsPropertyReceiver
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.testhook.SunshineSemantics
import sunshine.app.testhook.TapeStep
import sunshine.harness.app.HarnessApplication
import sunshine.harness.app.HarnessPlatform

/**
 * The self-test's stub (design D6.2, GEN-13): a Compose activity with every Android test id of
 * STEPS.md 10.2 and every readable state of 10.3, and no behaviour of its own. Each element is a
 * row of 24 dp in one scrolling column, in the order of [StubApp.ids], so that the elements below
 * the first 850 dp lie in the scrolled-out part (step 79 scrolls them into view, step 100 still
 * counts them as shown). Its state comes from [StubApp.current]; a tap is reported to it.
 */
class StubActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val stub = StubApp.current ?: throw IllegalStateException("the stub runs only in the self-test, which sets StubApp.current")
        stub.launched((application as HarnessApplication).platform as HarnessPlatform)
        keepKeyboard(this, stub)
        setContent { StubScreen(stub) }
    }
}

/**
 * Shows the stub's screen in [activity]: the emulator run hosts it in the app's own activity
 * (`EmuAppProcess`). It is compiled here, where the Compose compiler runs; the app module's test
 * sources have none, and a Compose lambda compiled there calls a `setContent` that does not exist
 * (`NoSuchMethodError`, emulator round 1).
 */
fun hostStubScreen(activity: ComponentActivity, stub: StubApp) {
    keepKeyboard(activity, stub)
    activity.setContent { StubScreen(stub) }
}

/**
 * Where a field of the stage shows the keyboard at its first frame, the window keeps the keyboard's
 * state when it takes the focus. With the state unspecified the platform hides the keyboard of a
 * window that takes the focus while no text field has it yet, and that hiding can come after the
 * field's own request to show it (emulator round 10, step 119: `HIDE_UNSPECIFIED_WINDOW` 9 ms after
 * the field asked for the keyboard). The window still resizes for the keyboard, as the app's does.
 */
private fun keepKeyboard(activity: ComponentActivity, stub: StubApp) {
    if (!StubElements.showsKeyboard(stub)) return
    activity.window.setSoftInputMode(
        WindowManager.LayoutParams.SOFT_INPUT_STATE_UNCHANGED or WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
    )
}

/**
 * The stub's screen. Public, because the emulator run hosts it in the app's own activity: the
 * test APK's activities do not run in the app's process (`EmuAppProcess`, design D6.3).
 */
@Composable
fun StubScreen(stub: StubApp) {
    // The items of the layout's stage (package 12).
    stub.layout?.let {
        it.Screen()
        return
    }
    // The map's stand-in of the map's stage (package 13).
    StubMap.of(stub, LocalContext.current)?.let {
        StubMapScreen(it)
        return
    }
    // The map and the time tape of the gestures' stage (package 09).
    stub.gestures?.let {
        StubGestureScreen(it)
        return
    }
    Column(Modifier.fillMaxSize().background(Color.White).verticalScroll(rememberScrollState())) {
        // The stage's controls (package 10), above the table.
        stub.controls?.Content()
        for (id in stub.ids) {
            val e = stub.elements[id] ?: continue
            if (e.absent || StubElements.left(stub, id)) continue
            if (StubElements.has(stub, id)) {
                StubElements.Element(stub, id, e)
                continue
            }
            Box(
                Modifier
                    .testTag(id)
                    .fillMaxWidth()
                    .height(24.dp)
                    .alpha(if (e.hidden) 0f else 1f)
                    .semantics {
                        if (e.hidden) hideFromAccessibility()
                        for ((name, value) in e.states) state(name, value)
                    }.clickable { stub.tapped(id) }
            ) {
                Text(e.text, color = Color.Black)
            }
        }
    }
    StubElements.Windows(stub)
}

/** Sets the readable state [name] of 10.3 from a stage's JSON value. */
private fun SemanticsPropertyReceiver.state(name: String, value: Any?) {
    val key = SunshineSemantics.all.firstOrNull { it.name == name } ?: throw IllegalArgumentException("10.3 has no readable state $name")
    @Suppress("UNCHECKED_CAST")
    when (key) {
        SunshineSemantics.Steps ->
            set(SunshineSemantics.Steps, (value as List<List<Any?>>).map { TapeStep((it[0] as Number).toLong(), it[1] as String) })

        SunshineSemantics.NeedleTime -> set(SunshineSemantics.NeedleTime, (value as Number).toLong())

        SunshineSemantics.HourLabels -> set(SunshineSemantics.HourLabels, value as List<String>)

        SunshineSemantics.Azimuth, SunshineSemantics.Length -> set(key as SemanticsPropertyKey<Double>, (value as Number).toDouble())

        else -> set(key as SemanticsPropertyKey<String>, value as String)
    }
}
