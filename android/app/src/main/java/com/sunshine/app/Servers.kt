package com.sunshine.app

/** How the app introduces itself (NETW-2). */
private const val USER_AGENT = "Sunshine/${BuildConfig.VERSION_NAME} (Android; ${BuildConfig.APPLICATION_ID})"

/** The servers of tiles (SRC-1), each with the one gate to it (AD-4) and its limits (NETW-4, NETW-6). */
enum class Server(private val address: String, private val type: String, limits: Limits) {
    MAP(BuildConfig.MAP_SERVER, "png", Limits(inProgress = 20, silenceSeconds = 10)),
    ELEVATION(BuildConfig.ELEVATION_SERVER, "webp", Limits(inProgress = 5, silenceSeconds = 20));

    val gate = Gate(USER_AGENT, limits)

    fun tile(z: Int, x: Int, y: Int) = "$address/$z/$x/$y.$type"
}
