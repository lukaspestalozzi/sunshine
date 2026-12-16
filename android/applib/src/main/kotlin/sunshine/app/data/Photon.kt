package sunshine.app.data

import sunshine.app.platform.Platform

/**
 * Photon's search (NETW-7, design D4.7): the request of `photonUrl` through the [Scheduler], the
 * answer parsed with `org.json`, a defect as a failure. Package 17 names and writes its members;
 * package 24 uses them.
 */
class Photon(private val platform: Platform, private val scheduler: Scheduler) : AppService
