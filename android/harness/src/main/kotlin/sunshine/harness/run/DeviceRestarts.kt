package sunshine.harness.run

/**
 * The device restarts (steps 60 and 219, change emulator-driver, stage 5, L12): the step's phase
 * ends after the step, with a checkpoint ([Carry]); the next phase goes on after the boot.
 */
class DeviceRestarts : RuntimeException("the device restarts") {
    override fun fillInStackTrace(): Throwable = this
}
