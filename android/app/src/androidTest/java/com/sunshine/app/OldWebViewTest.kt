package com.sunshine.app

import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import org.junit.Assert.assertNotNull
import org.junit.Test
import org.junit.runner.RunWith

/** The app on a phone whose web view is too old: Android 11 as it was delivered, with web view 83. */
@RunWith(AndroidJUnit4::class)
class OldWebViewTest {
    /** E01-REQ-36 */
    @Test
    fun saysThatTheWebViewIsTooOld() {
        Phone.report("WEB VIEW ${WebView.getCurrentWebViewPackage()?.versionName}")
        ActivityScenario.launch(MainActivity::class.java).use { scenario ->
            val device = UiDevice.getInstance(InstrumentationRegistry.getInstrumentation())
            assertNotNull(device.wait(Until.findObject(By.text("Sunshine needs a newer version of Android System WebView.")), 20_000))
            Phone(scenario).picture("web-view-too-old")
        }
    }
}
