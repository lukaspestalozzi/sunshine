package com.sunshine.app

import org.junit.Test

/** Temporary: why did a zoom out measure 9.74 once? */
class DiagTest : PhoneTest() {
    @Test
    fun zoomAgainAndAgain() {
        launchMap()
        phone.page(
            """(() => { window.log = []; const t0 = performance.now();
              for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'click', 'touchmove'])
                addEventListener(type, (e) => log.push([type, Math.round(e.timeStamp - t0), Math.round(performance.now() - t0), e.clientX ?? 0, e.target.textContent.slice(0, 8), document.querySelector('.pill').textContent.slice(12)].join(' ')), true);
              return 1; })()""",
        )
        repeat(30) { round ->
            for ((name, expected) in listOf("Zoom in" to 11.0, "Zoom out" to 10.0)) {
                phone.page("log.length = 0")
                phone.pick(name)
                phone.rest()
                val zoom = phone.zoom()
                val log = phone.page("log.join('\\n')")
                Phone.report("ROUND $round $name $zoom")
                if (Math.abs(zoom - expected) > 0.02 || round == 0) Phone.report("$log")
            }
        }
    }
}
