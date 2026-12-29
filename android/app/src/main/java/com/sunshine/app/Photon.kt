package com.sunshine.app

/** Photon, the server that finds places (SRC-1). */
class Photon(private val gate: Gate, private val address: String) {
    /** Sends a question, which is the part of the address after `?`. [answer] gets a text, or nothing for a failure (NETW-6). */
    fun get(question: String, answer: (ByteArray?) -> Unit): Gate.Request =
        gate.ask { request ->
            request.send(okhttp3.Request.Builder().url("$address/api/?$question")) { said ->
                if (!request.isDropped) answer(said?.takeIf { it.status == 200 }?.body)
            }
        }

    companion object {
        /** NETW-4, NETW-6 */
        val LIMITS = Limits(inProgress = 1, timeoutSeconds = 10, mustBeComplete = true)
    }
}
