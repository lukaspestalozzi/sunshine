package sunshine.harness.side.local

import sunshine.harness.device.Device
import sunshine.harness.side.AppStore
import sunshine.harness.side.StoreOp

/** [AppStore] in the app's own process: each operation applied to the application, on the caller's thread. */
class LocalAppStore(private val device: Device) : AppStore {
    override fun <R> run(op: StoreOp<R>): R = op.apply(device.process.app)
}
