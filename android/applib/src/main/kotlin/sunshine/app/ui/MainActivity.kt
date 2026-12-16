package sunshine.app.ui

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import sunshine.app.SunshineApplication

/**
 * The app's one activity. Package 01 draws the Fog colour (LOOK-1) edge to edge; package 04 puts
 * the shell here.
 */
class MainActivity : ComponentActivity() {
    @OptIn(ExperimentalComposeUiApi::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        (application as SunshineApplication).graph
        setContent {
            Box(
                Modifier
                    .fillMaxSize()
                    .semantics { testTagsAsResourceId = true }
                    .background(FOG)
            )
        }
    }

    private companion object {
        /** Fog, LOOK-1: no tile, not computed yet. */
        val FOG = Color(0xFFE1E6EB)
    }
}
