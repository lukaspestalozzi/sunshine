package sunshine.harness.remote

import android.os.Binder
import android.os.Bundle
import android.os.DeadObjectException
import android.os.IBinder
import android.os.Parcel
import android.os.SharedMemory
import android.system.OsConstants
import java.nio.ByteBuffer
import java.util.concurrent.atomic.AtomicLong
import sunshine.harness.run.AppEnded
import sunshine.harness.run.StepFailed

/**
 * The one call between the emulator's driver and the app's agent (change emulator-driver, design
 * D3 and design-stages-2-3.md R2): a method's name and a bundle in, a bundle out. Typed wrappers on
 * both sides name the methods, so that a new member needs no new interface.
 *
 * A failure of the answering side travels as data, of one of three [Kind]s, and is thrown again on
 * the calling side as what it is: the app's exception as [AppEnded] (STEPS.md 4.7), a failed step
 * as [StepFailed], anything else as [HarnessFailed]. Two transports carry the same calls: a Binder
 * ([over], [Server]) between the two processes, and a loopback ([loopback]) in one process, which
 * writes every call and every answer through a [Parcel], so that the JVM proves what crosses.
 */
object Rpc {
    private const val CALL = IBinder.FIRST_CALL_TRANSACTION
    private const val DESCRIPTOR = "sunshine.harness.remote.Rpc"

    /** Payloads larger than this travel in shared memory, smaller ones inline (R2). */
    const val INLINE_MAX = 256 * 1024

    /** What failed on the answering side (R2, R10). */
    enum class Kind {
        /** The app's code threw, inside [appCode]: the app ended unexpectedly (4.7). */
        APP,

        /** A step's check failed in shared code ([StepFailed]). */
        STEP,

        /** Anything else: the harness failed. */
        HARNESS
    }

    /** The answering side: one handler for every method. */
    fun interface Handler {
        fun handle(method: String, args: Bundle): Bundle
    }

    /** The calling side: [call] answers the handler's bundle or throws its failure again. */
    fun interface Endpoint {
        fun call(method: String, args: Bundle): Bundle
    }

    /** Runs code of the app: what it throws is the app's ([Kind.APP]), not the harness's. */
    fun <T> appCode(block: () -> T): T = try {
        block()
    } catch (e: Throwable) {
        throw AppThrew(Thread.currentThread().name, e)
    }

    /** The app's exception inside [appCode], with the thread it was thrown on. */
    class AppThrew(val thread: String, cause: Throwable) : RuntimeException(cause)

    /** The answering side failed as the harness, not as the app or a check: "the harness failed" (R10). */
    class HarnessFailed(method: String, className: String, detail: String?, remoteStack: String) :
        IllegalStateException("$method failed on the other side: $className: $detail\n$remoteStack")

    /** An endpoint over [binder], in another process. */
    fun over(binder: IBinder): Endpoint = Endpoint { method, args -> unwrap(method, transact(binder, method, args)) }

    /**
     * Sends [method] to [binder] one way (R3.4): the call returns at once and has no answer. One-way
     * calls to one Binder object are delivered one after the other, in the order the kernel took
     * them, so the calls of one thread arrive in the order made. A failure of the answering side
     * cannot come back: the handler records it itself.
     */
    fun oneway(binder: IBinder, method: String, args: Bundle) {
        val data = Parcel.obtain()
        try {
            data.writeInterfaceToken(DESCRIPTOR)
            data.writeString(method)
            data.writeBundle(args)
            val until = System.nanoTime() + ONEWAY_FULL_MS * 1_000_000
            while (true) {
                try {
                    binder.transact(CALL, data, null, IBinder.FLAG_ONEWAY)
                    return
                } catch (e: DeadObjectException) {
                    // A small one-way call also fails so while the receiver's buffer for one-way calls is
                    // full (CI run 50584903129: 10 000 reports from four threads at once); it was not
                    // delivered, so it is sent again once the receiver has read some, in the same order.
                    if (!binder.isBinderAlive || System.nanoTime() - until > 0) throw Ended(method, e)
                    onewayRetries.incrementAndGet()
                    Thread.sleep(1)
                }
            }
        } finally {
            data.recycle()
        }
    }

    /** How often a one-way call of this process was sent again because the receiver's buffer was full. */
    val onewayRetries = java.util.concurrent.atomic.AtomicLong()

    /** How long a one-way call waits for room in the receiver's buffer before it counts the receiver as ended. */
    private const val ONEWAY_FULL_MS = 10_000L

    /** The other side's process ended before or while it answered [method] (R2): the caller decides what that means. */
    class Ended(method: String, cause: Throwable) : RuntimeException("the other side's process ended during $method", cause)

    /** Calls [method] on [binder]. */
    fun call(binder: IBinder, method: String, args: Bundle = Bundle()): Bundle = over(binder).call(method, args)

    /**
     * An endpoint whose handler runs on the caller's thread, in this process (O5): the call's
     * bundle and the answer each pass through a [Parcel], as they do across Binder.
     */
    fun loopback(handler: Handler): Endpoint = Endpoint { method, args ->
        val answer = answer(handler, method, throughParcel(args))
        unwrap(method, throughParcel(answer))
    }

    /** The side that answers over Binder: [handler] runs on a Binder thread for each call. */
    class Server(private val handler: Handler) : Binder() {
        override fun onTransact(code: Int, data: Parcel, reply: Parcel?, flags: Int): Boolean {
            if (code != CALL) return super.onTransact(code, data, reply, flags)
            data.enforceInterface(DESCRIPTOR)
            val method = data.readString() ?: ""
            val args = data.readBundle(Rpc::class.java.classLoader) ?: Bundle()
            val answer = answer(handler, method, args)
            // A one-way call has no reply: its handler records its own failures (R3.4).
            if (flags and FLAG_ONEWAY == 0) reply?.writeBundle(answer)
            return true
        }
    }

    /** Puts [bytes] under [key]: inline up to [INLINE_MAX], else as a shared memory region (R2). */
    fun putBytes(bundle: Bundle, key: String, bytes: ByteArray) {
        if (bytes.size <= INLINE_MAX) {
            bundle.putByteArray(key, bytes)
            return
        }
        val memory = SharedMemory.create(key, bytes.size)
        val buffer = memory.mapReadWrite()
        try {
            buffer.put(bytes)
        } finally {
            SharedMemory.unmap(buffer)
        }
        memory.setProtect(OsConstants.PROT_READ)
        bundle.putParcelable(key, memory)
    }

    /** The bytes that [putBytes] put under [key], or null when there are none. */
    fun getBytes(bundle: Bundle, key: String): ByteArray? {
        bundle.classLoader = Rpc::class.java.classLoader
        @Suppress("DEPRECATION")
        return when (val value = bundle.get(key)) {
            null -> null

            is ByteArray -> value

            is SharedMemory -> value.use { memory ->
                val buffer: ByteBuffer = memory.mapReadOnly()
                try {
                    ByteArray(memory.size).also { buffer.get(it) }
                } finally {
                    SharedMemory.unmap(buffer)
                }
            }

            else -> throw IllegalStateException("$key holds ${value::class.java.name}, not bytes")
        }
    }

    /** The calls over Binder that this process made and waited for, and their real time in ns (R12: `rpc.calls`, `rpc.ms`). */
    val transacts = AtomicLong()
    val transactNanos = AtomicLong()

    private fun transact(binder: IBinder, method: String, args: Bundle): Bundle {
        val data = Parcel.obtain()
        val reply = Parcel.obtain()
        try {
            data.writeInterfaceToken(DESCRIPTOR)
            data.writeString(method)
            data.writeBundle(args)
            val begun = System.nanoTime()
            try {
                binder.transact(CALL, data, reply, 0)
            } catch (e: DeadObjectException) {
                throw Ended(method, e)
            } finally {
                transacts.incrementAndGet()
                transactNanos.addAndGet(System.nanoTime() - begun)
            }
            return reply.readBundle(Rpc::class.java.classLoader) ?: throw IllegalStateException("$method: no answer")
        } finally {
            data.recycle()
            reply.recycle()
        }
    }

    /** Runs [handler] and puts its bundle, or its failure as data, into the answer. */
    private fun answer(handler: Handler, method: String, args: Bundle): Bundle = try {
        Bundle().apply { putBundle(OK, handler.handle(method, args)) }
    } catch (e: Throwable) {
        val (kind, cause, thread) =
            when (e) {
                is AppThrew -> Triple(Kind.APP, e.cause ?: e, e.thread)

                // The app ended while the answering side ran a step's call in its own process (the loopback).
                is AppEnded -> Triple(Kind.APP, e.cause ?: e, e.thread)

                is StepFailed -> Triple(Kind.STEP, e, Thread.currentThread().name)

                else -> Triple(Kind.HARNESS, e, Thread.currentThread().name)
            }
        Bundle().apply {
            putBundle(
                ERROR,
                Bundle().apply {
                    putString(KIND, kind.name)
                    putString(CLASS, cause::class.java.name)
                    putString(MESSAGE, cause.message)
                    putString(STACK, cause.stackTraceToString())
                    putString(THREAD, thread)
                }
            )
        }
    }

    private fun unwrap(method: String, answer: Bundle): Bundle {
        answer.classLoader = Rpc::class.java.classLoader
        answer.getBundle(OK)?.let { return it.apply { classLoader = Rpc::class.java.classLoader } }
        val error = answer.getBundle(ERROR) ?: throw IllegalStateException("$method: an answer without a result or an error")
        val className = error.getString(CLASS) ?: "?"
        val detail = error.getString(MESSAGE)
        val stack = error.getString(STACK) ?: ""
        throw when (Kind.valueOf(error.getString(KIND) ?: Kind.HARNESS.name)) {
            Kind.APP -> AppEnded(error.getString(THREAD) ?: "?", className, detail, RemoteStack(stack))
            Kind.STEP -> StepFailed(detail ?: "")
            Kind.HARNESS -> HarnessFailed(method, className, detail, stack)
        }
    }

    /** The other side's stack, kept as the cause of what is thrown here. */
    class RemoteStack(stack: String) : RuntimeException("the other side's stack:\n$stack")

    private fun throughParcel(bundle: Bundle): Bundle {
        val parcel = Parcel.obtain()
        try {
            parcel.writeBundle(bundle)
            parcel.setDataPosition(0)
            return parcel.readBundle(Rpc::class.java.classLoader) ?: Bundle()
        } finally {
            parcel.recycle()
        }
    }

    private const val OK = "ok"
    private const val ERROR = "error"
    private const val KIND = "kind"
    private const val CLASS = "class"
    private const val MESSAGE = "message"
    private const val STACK = "stack"
    private const val THREAD = "thread"
}
