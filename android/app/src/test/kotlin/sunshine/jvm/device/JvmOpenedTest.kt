package sunshine.jvm.device

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import sunshine.harness.app.HarnessApplication

/** The JVM's record of what the app opened outside it (STEPS.md 4.8, steps 111 to 113). */
@RunWith(RobolectricTestRunner::class)
@Config(application = HarnessApplication::class)
class JvmOpenedTest {
    private val app: HarnessApplication get() = ApplicationProvider.getApplicationContext()

    private fun start(intent: Intent) = app.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

    @Test
    fun startsBetweenTwoReadingsKeepTheirOrder() {
        val opened = JvmDevice().opened
        start(Intent("android.content.pm.action.REQUEST_PERMISSIONS"))
        start(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", app.packageName, null)))
        start(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
        assertEquals(
            listOf(
                "android.content.pm.action.REQUEST_PERMISSIONS",
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Settings.ACTION_LOCATION_SOURCE_SETTINGS
            ),
            opened.all().map { it.action }
        )
        start(Intent(Intent.ACTION_VIEW, Uri.parse("https://example.org/")))
        assertEquals(Intent.ACTION_VIEW, opened.all().last().action)
        assertEquals(4, opened.all().size)
    }

    @Test
    fun theAppsOwnActivitiesAreNotOutside() {
        val opened = JvmDevice().opened
        start(Intent().setPackage(app.packageName))
        start(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
        assertEquals(listOf(Settings.ACTION_LOCATION_SOURCE_SETTINGS), opened.all().map { it.action })
    }
}
