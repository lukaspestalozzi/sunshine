package sunshine.harness.remote

import android.os.Binder
import android.os.Bundle
import android.os.Parcel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The attach's answer through a `Parcel` (design-stages-2-3.md O7, step 3b.1). */
@RunWith(RobolectricTestRunner::class)
class StartStateTest {
    private fun through(answer: StartState.Answer): StartState.Answer {
        val parcel = Parcel.obtain()
        try {
            parcel.writeBundle(StartState.write(answer))
            parcel.setDataPosition(0)
            return StartState.read(parcel.readBundle(javaClass.classLoader)!!)
        } finally {
            parcel.recycle()
        }
    }

    @Test
    fun aRunCarriesTheWorldAndEveryPartOfTheStartState() {
        val world = Binder()
        val start = StartState(s = 1_752_000_000_123L, attach = 3, online = false, metered = true, stage = "base", judgeFrames = true)

        val read = through(StartState.Answer.Run(world, start)) as StartState.Answer.Run

        assertSame(world, read.world)
        assertEquals(start, read.start)
    }

    @Test
    fun noRunIsItsOwnAnswerAndAStartStateOutsideTheSelfTestHasNoStage() {
        assertSame(StartState.Answer.NoRun, through(StartState.Answer.NoRun))
        val start = StartState(s = 0L, attach = 1, online = true, metered = false, stage = null)
        val read = (through(StartState.Answer.Run(Binder(), start)) as StartState.Answer.Run).start
        assertEquals(start, read)
        assertEquals(false, read.judgeFrames)
    }

    @Test(expected = IllegalArgumentException::class)
    fun anAnswerWithNeitherIsRefused() {
        StartState.read(Bundle())
    }
}
