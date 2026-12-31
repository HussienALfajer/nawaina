package com.nawaina.calls

import java.nio.FloatBuffer
import java.util.Random
import kotlin.math.PI
import kotlin.math.log10
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import org.junit.Assert.assertTrue
import org.junit.Test

/** Invented sound with the levels that were measured on two phones (S-025). `./gradlew :nawaina_mobile:testDebugUnitTest` */
class HushTest {
    private val chance = Random(7)
    private fun full(level: Double) = 32768 * 10.0.pow(level / 20)
    private fun level(sound: List<Float>) = 20 * log10(sqrt(sound.sumOf { it.toDouble() * it } / sound.size) / 32768)

    /** The many overtones of a voice. */
    private fun voice(level: Double, millis: Int, tone: Double = 130.0): List<Float> {
        val raw = List(millis * 48) { at -> (1..12).sumOf { sin(2 * PI * tone * it * at / 48_000) / it } }
        val loud = sqrt(raw.sumOf { it * it } / raw.size)
        return raw.map { (it / loud * full(level)).toFloat() }
    }

    /** Rushing without a tone. `dull` is what the air on a microphone sounds like. */
    private fun rush(level: Double, millis: Int, dull: Double = .8): List<Float> {
        var once = 0.0
        var twice = 0.0
        val raw = List(millis * 48) {
            once = dull * once + chance.nextGaussian()
            twice = dull * twice + once
            twice
        }
        val loud = sqrt(raw.sumOf { it * it } / raw.size)
        return raw.map { (it / loud * full(level)).toFloat() }
    }

    private fun Hush.hear(sound: List<Float>): List<Float> {
        val out = FloatBuffer.wrap(sound.toFloatArray())
        for (from in sound.indices step 480) soften(FloatBuffer.wrap(out.array(), from, 480).slice(), 480)
        return out.array().toList()
    }

    @Test
    fun `a breath goes out at least 20 decibels softer`() {
        for (loud in listOf(-60.0, -50.0, -40.0)) {
            val heard = Hush().hear(rush(loud, 1_000))
            val softer = loud - level(heard.drop(48 * 400))
            assertTrue("$loud became softer by $softer", softer > 20)
        }
    }

    @Test
    fun `a voice stays as it is, also a soft one, a low one and a high one`() {
        for (loud in listOf(-55.0, -45.0, -25.0)) for (tone in listOf(95.0, 130.0, 240.0, 330.0)) {
            val hush = Hush()
            hush.hear(rush(-58.0, 1_000))
            val lost = loud - level(hush.hear(voice(loud, 500, tone)).drop(48 * 40))
            assertTrue("$loud at $tone lost $lost", lost < 1)
        }
    }

    @Test
    fun `the end of a word and a sound without a tone inside of it stay`() {
        val hush = Hush()
        hush.hear(voice(-30.0, 400))
        val lost = -45 - level(hush.hear(rush(-45.0, 200)))
        assertTrue("lost $lost", lost < 1)
    }

    @Test
    fun `a sharp sound before a word is still heard`() {
        val hush = Hush()
        hush.hear(rush(-60.0, 1_000))
        val lost = -40 - level(hush.hear(rush(-40.0, 120, dull = -.3)).drop(480))
        assertTrue("lost $lost", lost < 10)
    }
}
