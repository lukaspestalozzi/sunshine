package sunshine.harness

import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URI
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * QA-6 in this module's test JVM: the network guard (android/testguard) refuses a connection to a
 * host that is not loopback and lets one to the loopback interface through. The addresses refused
 * here reach no server even without the guard: 192.0.2.1 is TEST-NET-1 (RFC 5737), `.invalid`
 * names nothing (RFC 6761).
 */
class NetworkGuardTest {
    @Test
    fun aSocketToAnAddressThatIsNotLoopbackIsRefused() {
        val refused = assertThrows(SecurityException::class.java) {
            Socket().use { it.connect(InetSocketAddress("192.0.2.1", 443), TIMEOUT_MS) }
        }
        assertTrue(refused.message, refused.message!!.startsWith("QA-6: a test connects to no server; 192.0.2.1"))
    }

    @Test
    fun aRequestToAHostThatIsNotLoopbackIsRefusedBeforeItsNameIsLookedUp() {
        val connection = URI("https://tile.example.invalid/12/2137/1445.png").toURL().openConnection() as HttpURLConnection
        connection.connectTimeout = TIMEOUT_MS
        val refused = assertThrows(SecurityException::class.java) { connection.connect() }
        assertTrue(refused.message, refused.message!!.startsWith("QA-6: a test connects to no server; tile.example.invalid"))
    }

    @Test
    fun aServerOnTheLoopbackInterfaceIsReached() {
        ServerSocket(0, 1, InetAddress.getLoopbackAddress()).use { server ->
            for (host in listOf("127.0.0.1", "localhost")) {
                Socket().use {
                    it.connect(InetSocketAddress(host, server.localPort), TIMEOUT_MS)
                    assertTrue(host, it.isConnected)
                }
                server.accept().close()
            }
        }
    }

    private companion object {
        const val TIMEOUT_MS = 2_000
    }
}
