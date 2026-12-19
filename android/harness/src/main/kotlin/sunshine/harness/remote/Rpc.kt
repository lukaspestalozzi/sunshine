package sunshine.harness.remote

import android.os.Binder
import android.os.Bundle
import android.os.IBinder
import android.os.Parcel

/**
 * The one call between the emulator's driver and the app's agent (change emulator-driver, design
 * D3): a method's name and a bundle in, a bundle out, over a Binder. Typed wrappers on both sides
 * name the methods, so that a new member needs no new interface.
 */
object Rpc {
    private const val CALL = IBinder.FIRST_CALL_TRANSACTION
    private const val DESCRIPTOR = "sunshine.harness.remote.Rpc"

    /** Calls [method] on [binder]; a failure of the other side throws here with its message. */
    fun call(binder: IBinder, method: String, args: Bundle = Bundle()): Bundle {
        val data = Parcel.obtain()
        val reply = Parcel.obtain()
        try {
            data.writeInterfaceToken(DESCRIPTOR)
            data.writeString(method)
            data.writeBundle(args)
            binder.transact(CALL, data, reply, 0)
            reply.readException()
            return reply.readBundle(Rpc::class.java.classLoader) ?: Bundle()
        } finally {
            data.recycle()
            reply.recycle()
        }
    }

    /** The side that answers: [handle] runs on a Binder thread for each call. */
    class Server(private val handle: (String, Bundle) -> Bundle) : Binder() {
        override fun onTransact(code: Int, data: Parcel, reply: Parcel?, flags: Int): Boolean {
            if (code != CALL) return super.onTransact(code, data, reply, flags)
            data.enforceInterface(DESCRIPTOR)
            val method = data.readString() ?: ""
            val args = data.readBundle(Rpc::class.java.classLoader) ?: Bundle()
            try {
                val out = handle(method, args)
                reply?.writeNoException()
                reply?.writeBundle(out)
            } catch (e: Exception) {
                reply?.writeException(IllegalStateException("$method failed: $e"))
            }
            return true
        }
    }
}
