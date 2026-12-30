package com.remo.aadhayavyaya.widget

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.ComponentName
import android.content.res.Resources
import android.graphics.Bitmap
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.SizeF
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.TextView
import com.remo.aadhayavyaya.widget.core.WidgetSize

/** The widget on a Home screen, as a launcher has it: bound by the system, drawn in the launcher's view. */
class HostedWidget(private val test: PhoneTest, val home: WidgetHostActivity, size: WidgetSize) {
    private val manager = AppWidgetManager.getInstance(test.app)
    private val host = object : AppWidgetHost(test.app, HOST) {
        override fun onProviderChanged(appWidgetId: Int, appWidget: AppWidgetProviderInfo?) {
            super.onProviderChanged(appWidgetId, appWidget)
            reloads++
        }
    }

    /** How often Android took the app for changed, so that the launcher loaded the widget anew. It flickers then. */
    @Volatile var reloads = 0
        private set
    private val id: Int
    private val view: AppWidgetHostView

    init {
        test.shell("appwidget grantbind --package ${test.app.packageName} --user 0")
        id = host.allocateAppWidgetId()
        test.waitFor("the widget can be bound") {
            manager.bindAppWidgetIdIfAllowed(id, ComponentName(test.app, ExpenseWidget::class.java), options(size))
        }
        view = test.onMain {
            host.startListening()
            host.createView(home, id, manager.getAppWidgetInfo(id)).also {
                it.setPadding(0, 0, 0, 0)
                home.place.addView(it, place(size))
            }
        }
    }

    /** As when a person resizes it. */
    fun resize(size: WidgetSize) {
        test.onMain { view.layoutParams = place(size) }
        manager.updateAppWidgetOptions(id, options(size))
        test.waitFor("the widget has its new size") { view.width == px(DP.getValue(size).first) && view.height == px(DP.getValue(size).second) }
    }

    private fun px(dp: Int) = (dp * home.resources.displayMetrics.density).toInt()

    private fun place(size: WidgetSize) = DP.getValue(size).let { (w, h) -> FrameLayout.LayoutParams(px(w), px(h), Gravity.CENTER) }

    private fun options(size: WidgetSize) = Bundle().apply {
        val (w, h) = DP.getValue(size)
        putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, w)
        putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, w)
        putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, h)
        putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, h)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            putParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES, arrayListOf(SizeF(w.toFloat(), h.toFloat())))
        }
    }

    // The launcher can make new views at any time, so they are looked up each time. Only on the main thread.

    fun shows(id: Int) = view.findViewById<View>(id)?.isShown == true

    fun <T> part(id: Int, read: (View) -> T): T? = view.findViewById<View>(id)?.let(read)

    fun text(id: Int) = view.findViewById<TextView>(id)?.text?.toString()

    /** The layout for this size: each has another number of places for subcategories. */
    fun hasLayoutOf(size: WidgetSize) = view.findViewById<View>(SUBS[size.subSlots - 1]) != null &&
        (size.subSlots == SUBS.size || view.findViewById<View>(SUBS[size.subSlots]) == null)

    fun waitForText(id: Int, expected: String) = test.waitFor("the widget says \"$expected\"") { shows(id) && text(id) == expected }

    fun tap(id: Int) {
        // Looks and taps at once: a moment later there can be a new view in its place.
        test.waitFor("the widget has ${test.app.resources.getResourceEntryName(id)} to tap") { shows(id) && view.findViewById<View>(id).performClick() }
    }

    /** Back to the logo and one tap on it: the only way to a check of the server. */
    fun openFromLogo() {
        test.app.getSharedPreferences("widget", 0).edit().remove("openedAt").commit()
        WidgetViews.updateAll(test.app)
        test.waitFor("the logo") { shows(R.id.logo) }
        tap(android.R.id.background)
        test.waitFor("the form in the widget, and a check") { shows(R.id.box_amount) && test.store.status.checking(System.currentTimeMillis()) }
    }

    /** Subcategories have no fixed places, so they are found by what they say. */
    fun tapSub(name: String) {
        test.waitFor("the widget has \"$name\" to tap") { sub(name)?.performClick() == true }
    }

    fun sub(name: String): View? = SUBS.asSequence().mapNotNull { view.findViewById<TextView>(it) }
        .firstOrNull { it.isShown && it.text.toString().equals(name, ignoreCase = true) }

    fun checkNoError() = test.onMain {
        val system = Resources.getSystem()
        val error = system.getIdentifier("gadget_host_error_inflating", "string", "android").let { if (it == 0) "Problem loading widget" else system.getString(it) }
        val texts = texts(view)
        check(texts.none { it == error }) { "The launcher shows: $texts" }
        check(view.findViewById<View>(android.R.id.background) != null) { "Not the app's layout: $texts" }
    }

    private fun texts(v: View): List<String> = when (v) {
        is TextView -> listOf(v.text.toString())
        is ViewGroup -> (0 until v.childCount).flatMap { texts(v.getChildAt(it)) }
        else -> emptyList()
    }

    /** From the real screen, so also with what only the launcher does, such as the round corners. */
    fun picture(part: Int? = null, settle: Long = 700): Bitmap {
        val shot = test.screen(settle)
        val at = IntArray(2)
        val view: View = test.onMain { (if (part == null) view else view.findViewById<View>(part)).also { it.getLocationOnScreen(at) } }
        return Bitmap.createBitmap(shot, at[0].coerceAtLeast(0), at[1].coerceAtLeast(0), view.width.coerceAtMost(shot.width - at[0]), view.height.coerceAtMost(shot.height - at[1]))
    }

    fun remove() {
        test.onMain { home.place.removeView(view) }
        host.deleteAppWidgetId(id)
        SystemClock.sleep(100)
    }

    companion object {
        const val HOST = 77

        /** What a common phone gives: 2x2, 4x2, 2x4 and 4x4 cells. */
        val DP = mapOf(
            WidgetSize.SMALL to (179 to 204),
            WidgetSize.WIDE to (374 to 204),
            WidgetSize.TALL to (179 to 419),
            WidgetSize.LARGE to (374 to 419),
        )
        private val SUBS = intArrayOf(
            R.id.sub_0, R.id.sub_1, R.id.sub_2, R.id.sub_3, R.id.sub_4, R.id.sub_5, R.id.sub_6, R.id.sub_7,
            R.id.sub_8, R.id.sub_9, R.id.sub_10, R.id.sub_11, R.id.sub_12, R.id.sub_13, R.id.sub_14,
        )
    }
}
