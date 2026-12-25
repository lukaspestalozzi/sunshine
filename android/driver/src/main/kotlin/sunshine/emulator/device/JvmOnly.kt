package sunshine.emulator.device

import sunshine.harness.run.StepFailed

/** A step that no journey, timing scenario or case uses: it has no definition here (design D8 of the change device-journeys). */
fun jvmOnly(step: Int): Nothing =
    throw StepFailed("step $step has no definition on the emulator; its scenarios run on the JVM (STEPS.md 4.8)")
