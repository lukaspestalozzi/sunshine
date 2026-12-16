package sunshine.app.engine

import sunshine.app.data.AppService
import sunshine.app.platform.Platform

/**
 * The numbers of the debug box (CFG-4): durations by the platform's stopwatch and the tiles read
 * by source. Package 20 names and writes its members; 26 and 27 record into them; 29 shows them.
 */
class Stats(private val platform: Platform) : AppService
