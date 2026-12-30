package com.remo.aadhayavyaya.widget

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.SystemClock
import android.view.View
import com.remo.aadhayavyaya.widget.core.Draft
import com.remo.aadhayavyaya.widget.core.WidgetSize
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

/** The wave that runs through the whole widget after a tap. */
class WaveTest : PhoneTest() {
    @After
    fun normalSpeed() = speed("1")

    @Test
    fun everyPartMovesInSmall() = everyPartMoves(WidgetSize.SMALL)

    @Test
    fun everyPartMovesInWide() = everyPartMoves(WidgetSize.WIDE)

    @Test
    fun everyPartMovesInTall() = everyPartMoves(WidgetSize.TALL)

    @Test
    fun everyPartMovesInLarge() = everyPartMoves(WidgetSize.LARGE)

    /** Three times slower: here the form opens in the same process as the widget, and holds up its frames. */
    private fun everyPartMoves(size: WidgetSize) {
        speed("3")
        startServer().delay = 4_500
        connect()
        val widget = widget(size, Draft())
        assertAtRest(widget)
        val parts = BLOCKS + TILES + ICONS
        onMain { parts.forEach { assertFalse(name(it) + " would miss a tap", widget.part(it) { v -> v.isClickable }!!) } }

        check()
        val moved = mutableSetOf<Int>()
        val all = parts + R.id.wave_tap + R.id.wave_result
        try {
            waitFor("every part moves") {
                parts.filterTo(moved) { widget.part(it) { v -> abs(v.scaleX - 1) > 0.01f }!! }
                listOf(R.id.wave_tap, R.id.wave_result).filterTo(moved) { widget.part(it) { v -> v.alpha > 0.05f && v.scaleX > 1 }!! }
                moved.size == all.size
            }
        } catch (e: AssertionError) {
            throw AssertionError("These did not move: ${(all - moved).map(::name)}", e)
        }
        // The form may have covered the widget, so it moves once more when the form closes.
        widget.tap(R.id.status)
        val form = waitForScreen(EntryActivity::class.java)
        waitFor("the answer is no longer new") { !store.status.checking(System.currentTimeMillis()) && !store.status.fresh(System.currentTimeMillis()) }
        SystemClock.sleep(1_000)
        assertAtRest(widget)
        moved.clear()
        onMain { form.finish() }
        waitFor("every part is told to move when the form closes") {
            parts.filterTo(moved) { widget.part(it) { v -> !v.isEnabled }!! }
            moved.size == parts.size
        }
        SystemClock.sleep(3_000)
        assertAtRest(widget)
        widget.checkNoError()
    }

    /** The subcategories take the place of the tiles, so they move too. */
    @Test
    fun subcategoriesMove() {
        speed("3")
        startServer().delay = 4_500
        connect()
        val widget = widget(WidgetSize.LARGE, Draft("Bills"))
        check()
        val moved = mutableSetOf<Int>()
        waitFor("every row moves") {
            SUBS.filterTo(moved) { widget.part(it) { v -> abs(v.scaleX - 1) > 0.01f }!! }
            moved.size == SUBS.size
        }
    }

    /** Where the person has switched animations off, nothing moves, and the form and the answer come all the same. */
    @Test
    fun nothingMovesWithoutAnimations() {
        speed("0")
        startServer().delay = 2_000
        connect()
        val widget = widget(WidgetSize.LARGE, Draft())
        check()
        var answered = false
        val end = SystemClock.uptimeMillis() + 20_000
        while (!answered && SystemClock.uptimeMillis() < end) {
            onMain { (BLOCKS + TILES + ICONS).forEach { assertEquals(name(it), 1f, widget.part(it) { v -> v.scaleX }!!, 0.001f) } }
            answered = onMain { !widget.part(R.id.wave_result) { it.isEnabled }!! }
        }
        assertTrue("no answer", answered)
        SystemClock.sleep(300)
        assertAtRest(widget)
    }

    /** Slowed down five times, and without the form, so that the pictures show the way of the wave. */
    @Test
    fun pictures() {
        connect()
        for (theme in themes) {
            speed("5")
            val server = startServer().apply { delay = 5_000 }
            val widget = widget(WidgetSize.LARGE, Draft(), theme)
            check()
            waitFor("the wave begins") { widget.part(R.id.wave_tap) { it.alpha > 0.05f }!! }
            strip("wave-1-tap-$theme", List(5) { widget.picture(settle = 200) })
            waitFor("the answer") { widget.part(R.id.wave_result) { it.alpha > 0.05f }!! }
            strip("wave-2-online-$theme", List(4) { widget.picture(settle = 200) })
            server.close()
            speed("1")
            SystemClock.sleep(6_000)
            widget.remove()
        }
    }

    /** What the tap on the logo does once the form is there. */
    private fun check() = onMain {
        StatusJob.start(app)
        WidgetViews.updateAll(app)
    }

    private fun strip(name: String, frames: List<Bitmap>) {
        val sheet = Bitmap.createBitmap(frames.sumOf { it.width + 24 }, frames[0].height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(sheet)
        frames.forEachIndexed { i, frame -> canvas.drawBitmap(frame, i * (frame.width + 24f), 0f, null) }
        picture(name, sheet, 0.4f)
    }

    private fun widget(size: WidgetSize, draft: Draft, theme: String = "light"): HostedWidget {
        fill(draft)
        return HostedWidget(this, open<WidgetHostActivity>(theme), size).also { widget ->
            waitFor("the layout") { widget.hasLayoutOf(size) }
            SystemClock.sleep(1_500)
        }
    }

    private fun assertAtRest(widget: HostedWidget) = onMain {
        for (id in BLOCKS + TILES + ICONS) assertEquals(name(id), 1f, widget.part(id, View::getScaleX)!!, 0.001f)
        for (id in ICONS) assertEquals(name(id), 0f, widget.part(id, View::getRotation)!!, 0.001f)
        for (id in listOf(R.id.wave_tap, R.id.wave_result)) assertEquals(name(id), 0f, widget.part(id, View::getAlpha)!!, 0.001f)
    }

    private fun name(id: Int) = app.resources.getResourceEntryName(id)

    /** What "Remove animations" and the developer options set. */
    private fun speed(scale: String) {
        shell("settings put global animator_duration_scale $scale")
        SystemClock.sleep(1_000)
    }

    private companion object {
        val BLOCKS = listOf(R.id.move_category, R.id.move_amount, R.id.move_note, R.id.move_last)
        val TILES = listOf(R.id.cat_row_0, R.id.cat_row_1, R.id.cat_row_2)
        val ICONS = listOf(
            R.id.cat_icon_0, R.id.cat_icon_1, R.id.cat_icon_2, R.id.cat_icon_3, R.id.cat_icon_4,
            R.id.cat_icon_5, R.id.cat_icon_6, R.id.cat_icon_7, R.id.cat_icon_8,
        )
        val SUBS = listOf(R.id.sub_row_0, R.id.sub_row_1, R.id.sub_row_2, R.id.sub_row_3, R.id.sub_row_4)
    }
}
