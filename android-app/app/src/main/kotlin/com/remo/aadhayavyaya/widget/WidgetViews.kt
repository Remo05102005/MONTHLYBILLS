package com.remo.aadhayavyaya.widget

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews
import com.remo.aadhayavyaya.widget.core.Box
import com.remo.aadhayavyaya.widget.core.Category
import com.remo.aadhayavyaya.widget.core.Draft
import com.remo.aadhayavyaya.widget.core.Look
import com.remo.aadhayavyaya.widget.core.Money
import com.remo.aadhayavyaya.widget.core.Page
import com.remo.aadhayavyaya.widget.core.Status
import com.remo.aadhayavyaya.widget.core.WidgetSize

/**
 * Draws the widget. Colors go to the launcher as resource ids, so it switches between light and dark by itself.
 * The launcher can use a view again, so every state sets every property.
 */
object WidgetViews {
    private val TILES = intArrayOf(R.id.cat_0, R.id.cat_1, R.id.cat_2, R.id.cat_3, R.id.cat_4, R.id.cat_5, R.id.cat_6, R.id.cat_7, R.id.cat_8)
    private val ICONS = intArrayOf(R.id.cat_icon_0, R.id.cat_icon_1, R.id.cat_icon_2, R.id.cat_icon_3, R.id.cat_icon_4, R.id.cat_icon_5, R.id.cat_icon_6, R.id.cat_icon_7, R.id.cat_icon_8)
    private val NAMES = intArrayOf(R.id.cat_name_0, R.id.cat_name_1, R.id.cat_name_2, R.id.cat_name_3, R.id.cat_name_4, R.id.cat_name_5, R.id.cat_name_6, R.id.cat_name_7, R.id.cat_name_8)
    private val TILE_ROWS = intArrayOf(R.id.cat_row_0, R.id.cat_row_1, R.id.cat_row_2)
    private val SUB_ROWS = intArrayOf(R.id.sub_row_0, R.id.sub_row_1, R.id.sub_row_2, R.id.sub_row_3, R.id.sub_row_4)
    private val SUBS = intArrayOf(
        R.id.sub_0, R.id.sub_1, R.id.sub_2, R.id.sub_3, R.id.sub_4, R.id.sub_5, R.id.sub_6, R.id.sub_7,
        R.id.sub_8, R.id.sub_9, R.id.sub_10, R.id.sub_11, R.id.sub_12, R.id.sub_13, R.id.sub_14,
    )

    /** What moves with the wave, in every layout. Nothing here may listen for a tap: it would miss it meanwhile. */
    private val MOVES = intArrayOf(R.id.move_category, R.id.move_amount, R.id.move_note, R.id.move_last, R.id.wave_tap) + TILE_ROWS + ICONS

    private fun layout(size: WidgetSize) = when (size) {
        WidgetSize.SMALL -> R.layout.widget_small
        WidgetSize.WIDE -> R.layout.widget_wide
        WidgetSize.TALL -> R.layout.widget_tall
        WidgetSize.LARGE -> R.layout.widget_large
    }

    private fun connectLayout(size: WidgetSize) = when (size) {
        WidgetSize.SMALL -> R.layout.connect_small
        WidgetSize.WIDE -> R.layout.connect_wide
        WidgetSize.TALL -> R.layout.connect_tall
        WidgetSize.LARGE -> R.layout.connect_large
    }

    private fun icon(category: String) = when (category) {
        "Milk" -> R.drawable.ic_milk
        "Vegetables" -> R.drawable.ic_vegetables
        "Fruits" -> R.drawable.ic_fruits
        "Groceries" -> R.drawable.ic_groceries
        "Chicken" -> R.drawable.ic_chicken
        "Eggs" -> R.drawable.ic_eggs
        "Petrol" -> R.drawable.ic_petrol
        "Bills" -> R.drawable.ic_bills
        else -> R.drawable.ic_others
    }

    private fun tile(category: String) = when (category) {
        "Milk" -> R.drawable.tile_milk
        "Vegetables" -> R.drawable.tile_vegetables
        "Fruits" -> R.drawable.tile_fruits
        "Groceries" -> R.drawable.tile_groceries
        "Chicken" -> R.drawable.tile_chicken
        "Eggs" -> R.drawable.tile_eggs
        "Petrol" -> R.drawable.tile_petrol
        "Bills" -> R.drawable.tile_bills
        else -> R.drawable.tile_others
    }

    private val main = Handler(Looper.getMainLooper())
    private val LOGO_LATER = Any()

    /** As long as the wave in res/animator takes, in milliseconds. */
    const val WAVE = 900L

    /** Until when the wave runs without a check. Not kept: after a restart there is nothing to move. */
    @Volatile private var waveUntil = 0L

    /** Draws the widget and moves all of it once: after a save, and when the small form that may have covered it closes. */
    fun wave(context: Context) {
        val app = context.applicationContext
        waveUntil = SystemClock.uptimeMillis() + WAVE
        updateAll(app)
        Handler(Looper.getMainLooper()).postDelayed({ updateAll(app) }, WAVE + 50)
    }

    /** From any thread. One at a time, and each reads the newest state, so the last one drawn is the right one. */
    @Synchronized
    fun updateAll(context: Context) {
        val manager = AppWidgetManager.getInstance(context) ?: return
        val ids = manager.getAppWidgetIds(ComponentName(context, ExpenseWidget::class.java))
        if (ids.isEmpty()) return
        val store = Store.get(context)
        val state = state(store)
        for (id in ids) manager.updateAppWidget(id, responsive(context, state, manager.getAppWidgetOptions(id)))
        if (state.open) logoLater(context.applicationContext, store.openFor)
    }

    /**
     * Back to the logo when nobody has used the widget for a while. Each drawing gives the order anew. It never wakes the
     * phone: if the screen is off, the logo is there when it comes on. The alarm can be some seconds late, so the process
     * looks itself, too, if it still runs.
     */
    private fun logoLater(context: Context, wait: Long) {
        main.removeCallbacksAndMessages(LOGO_LATER)
        main.postAtTime({ updateAll(context) }, LOGO_LATER, SystemClock.uptimeMillis() + wait + 100)
        val alarms = context.getSystemService(AlarmManager::class.java) ?: return
        alarms.set(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + wait + 200, tap(context, TapReceiver.LOGO))
    }

    private fun state(store: Store): State {
        val waiting = store.queue.waiting(store.uid).size
        val status = store.status
        val now = System.currentTimeMillis()
        return State(
            store.draft, store.categories, store.uid != null, waiting,
            status, status.look(now, waiting, store.checkedAt), status.checking(now), status.fresh(now),
            status.checking(now) || SystemClock.uptimeMillis() < waveUntil, store.newVersion?.name,
            store.openFor > 0,
        )
    }

    /** The status for the small form, in words and with a color. None while the widget is not connected. */
    fun told(context: Context): Pair<String, Int>? {
        val state = state(Store.get(context))
        if (!state.connected) return null
        val color = when (state.look) {
            Look.CHECKING -> R.color.soft
            Look.ONLINE -> R.color.status_good
            Look.WAITING -> R.color.status_wait
            Look.NO_INTERNET, Look.SERVER_PROBLEM -> R.color.status_bad
        }
        return words(context, state, short = false) to color
    }

    /**
     * @param moving the server is being asked, or something was just done: the wave runs through the widget
     * @param fresh the answer has just come: the wave runs once more, in its color
     * @param open someone uses the widget: the form is there. Otherwise only the logo
     */
    private class State(
        val draft: Draft,
        val categories: List<Category>,
        val connected: Boolean,
        val waiting: Int,
        val status: Status,
        val look: Look,
        val checking: Boolean,
        val fresh: Boolean,
        val moving: Boolean,
        val newVersion: String?,
        val open: Boolean,
    ) {
        /** The status is told in words, too: during a check and for some seconds after it. */
        val speaks get() = checking || fresh
    }

    private fun responsive(context: Context, state: State, options: Bundle): RemoteViews {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return RemoteViews(WidgetSize.entries.associate { SizeF(it.minWidth.toFloat(), it.minHeight.toFloat()) to draw(context, state, it) })
        }
        fun option(name: String) = options.getInt(name, 0)
        val upright = WidgetSize.of(option(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), option(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT))
        val sideways = WidgetSize.of(option(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH), option(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT))
        return RemoteViews(draw(context, state, sideways), draw(context, state, upright))
    }

    private fun draw(context: Context, state: State, size: WidgetSize): RemoteViews {
        if (!state.connected) return drawConnect(context, state.waiting, size)
        if (!state.open) return drawLogo(context, state)
        val views = RemoteViews(context.packageName, layout(size))
        val draft = state.draft
        drawBoxes(context, views, state)
        val subs = draft.showsSubs(state.categories)
        views.setViewVisibility(R.id.cats, if (subs) View.GONE else View.VISIBLE)
        views.setViewVisibility(R.id.subs, if (subs) View.VISIBLE else View.GONE)
        if (subs) drawSubs(context, views, state, size) else drawTiles(context, views, state)
        drawStatus(context, views, state, entry(context, EntryActivity.AMOUNT, 1))
        // After Save only "Saved" is told. The sending goes on quietly, and the logo's status says later if it could not.
        views.setViewVisibility(R.id.status, if (draft.saved == null) View.VISIBLE else View.GONE)
        drawUpdate(context, views, state)
        drawSave(context, views, state)
        drawWave(views, state, size)
        // Beside the tiles. What has a tap of its own keeps it.
        views.setOnClickPendingIntent(android.R.id.background, entry(context, EntryActivity.AMOUNT, 1))
        return views
    }

    /** Until the first tap: only the moving logo and the small status. A tap anywhere brings the form. */
    private fun drawLogo(context: Context, state: State): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_logo)
        val open = tap(context, TapReceiver.OPEN)
        drawStatus(context, views, state, open)
        views.setContentDescription(android.R.id.background, context.getString(R.string.logo_long))
        views.setOnClickPendingIntent(android.R.id.background, open)
        return views
    }

    /** Not connected yet, or the key was revoked: only the way to log in. What waits is kept. */
    private fun drawConnect(context: Context, waiting: Int, size: WidgetSize): RemoteViews {
        val views = RemoteViews(context.packageName, connectLayout(size))
        val line = if (waiting == 0) context.getString(R.string.connect_line)
        else context.resources.getQuantityString(R.plurals.waiting_to_send, waiting, waiting)
        views.setTextViewText(R.id.connect_line, line)
        views.setOnClickPendingIntent(android.R.id.background, connect(context)) // anywhere, also on the button
        return views
    }

    private fun drawBoxes(context: Context, views: RemoteViews, state: State) {
        val draft = state.draft
        val next = draft.next(state.categories)
        val category = draft.category
        fun outline(id: Int, on: Boolean) = views.setInt(id, "setBackgroundResource", if (on) R.drawable.box_on else R.drawable.box)
        /** Without a value the box says its own name, in a softer color. */
        fun text(id: Int, value: String?, name: Int) {
            views.setTextViewText(id, value ?: context.getString(name))
            color(context, views, id, if (value == null) R.color.soft else R.color.ink)
        }

        outline(R.id.box_category, next == Box.CATEGORY)
        views.setImageViewResource(
            R.id.category_icon,
            when {
                category == null -> R.drawable.ic_category
                draft.showsSubs(state.categories) -> R.drawable.ic_back
                else -> icon(category)
            },
        )
        text(R.id.category_text, draft.categoryText, R.string.category)
        views.setContentDescription(R.id.box_category, describe(context, R.string.category, draft.categoryText).let {
            if (category == null) it else context.getString(R.string.back_to_categories, it)
        })
        views.setOnClickPendingIntent(R.id.box_category, tap(context, TapReceiver.CATEGORY))

        val amount = draft.amount.takeIf { it.isNotEmpty() }?.let { Money.rupees(it) }
        outline(R.id.box_amount, next == Box.AMOUNT)
        text(R.id.amount_text, amount, R.string.amount)
        views.setContentDescription(R.id.box_amount, describe(context, R.string.amount, amount))
        views.setOnClickPendingIntent(R.id.box_amount, entry(context, EntryActivity.AMOUNT, 1))

        val note = draft.note.takeIf { it.isNotEmpty() }
        outline(R.id.box_note, false)
        views.setImageViewResource(R.id.note_icon, if (note == null) R.drawable.ic_note else R.drawable.ic_note_on)
        text(R.id.note_text, note, R.string.note)
        views.setContentDescription(R.id.box_note, describe(context, R.string.note, note))
        views.setOnClickPendingIntent(R.id.box_note, entry(context, EntryActivity.NOTE, 2))
    }

    private fun drawTiles(context: Context, views: RemoteViews, state: State) {
        val page = Page.of(state.categories, WidgetSize.CATEGORY_SLOTS, state.draft.page)
        val shown = page.items.size + if (page.more) 1 else 0
        // Rows and places that are not needed are taken away, so the others fill the space.
        for (row in TILE_ROWS.indices) views.setViewVisibility(TILE_ROWS[row], if (row * 3 < shown) View.VISIBLE else View.GONE)
        for (i in TILES.indices) {
            val name = page.items.getOrNull(i)?.name
            val more = name == null && page.more && i == page.items.size
            views.setViewVisibility(TILES[i], if (name != null || more) View.VISIBLE else View.GONE)
            if (name == null && !more) continue
            val label = name ?: context.getString(R.string.more)
            val on = name != null && name == state.draft.category
            views.setInt(TILES[i], "setBackgroundResource", if (on) R.drawable.button else tile(label))
            views.setImageViewResource(ICONS[i], icon(label))
            // The chosen tile is blue with a white icon and name. A transparent filter changes nothing.
            views.setInt(ICONS[i], "setColorFilter", if (on) Color.WHITE else Color.TRANSPARENT)
            views.setTextViewText(NAMES[i], label)
            color(context, views, NAMES[i], if (on) R.color.on_accent else R.color.ink)
            views.setContentDescription(TILES[i], if (on) context.getString(R.string.chosen, label) else label)
            views.setOnClickPendingIntent(TILES[i], if (name != null) tap(context, TapReceiver.PICK, name) else tap(context, TapReceiver.MORE))
        }
    }

    /** They stay in view after the pick, with the picked one in blue, so another tap can change it. */
    private fun drawSubs(context: Context, views: RemoteViews, state: State, size: WidgetSize) {
        val draft = state.draft
        val page = Page.of(draft.subs(state.categories), size.subSlots, draft.page)
        val places = size.subPlaces(page.items.size + if (page.more) 1 else 0)
        for (row in 0 until size.subRows) {
            views.setViewVisibility(SUB_ROWS[row], if (row * size.subColumns in places) View.VISIBLE else View.GONE)
        }
        for (i in 0 until size.subSlots) {
            val index = places.indexOf(i)
            views.setViewVisibility(SUBS[i], if (index >= 0) View.VISIBLE else View.GONE)
            if (index < 0) continue
            val name = page.items.getOrNull(index) // none: the last tile, "More"
            // "Other" asks for a name in the small form; the pencil says so.
            val typed = name != null && draft.asksForName(name)
            val on = name != null && draft.isPicked(name, state.categories)
            val label = (if (typed) draft.typedName(state.categories) else null) ?: name ?: context.getString(R.string.more)
            views.setTextViewText(SUBS[i], label)
            lines(views, SUBS[i], label)
            views.setContentDescription(SUBS[i], if (on) context.getString(R.string.chosen, label) else label)
            views.setInt(SUBS[i], "setBackgroundResource", if (on) R.drawable.button else R.drawable.box)
            color(context, views, SUBS[i], if (on) R.color.on_accent else R.color.ink)
            // The pencil stands at the end of the tile, so it needs more room to the edge than a text does.
            val pencil = typed && !on
            views.setTextViewCompoundDrawablesRelative(SUBS[i], 0, 0, if (pencil) R.drawable.ic_pencil else 0, 0)
            val side = ((if (pencil) 8 else 4) * context.resources.displayMetrics.density).toInt()
            views.setViewPadding(SUBS[i], side, 0, side, 0)
            views.setOnClickPendingIntent(
                SUBS[i],
                when {
                    name == null -> tap(context, TapReceiver.MORE)
                    typed -> entry(context, EntryActivity.OTHER, 4)
                    else -> tap(context, TapReceiver.PICK_SUB, name)
                },
            )
        }
    }

    /**
     * The status: quietly moving, with a sign and a color for what is known. Each look is a view of its own, and
     * only one is there. A drawable that is not set again goes on moving evenly over every update.
     */
    private fun drawStatus(context: Context, views: RemoteViews, state: State, tapped: PendingIntent) {
        fun show(id: Int, look: Look) = views.setViewVisibility(id, if (state.look == look) View.VISIBLE else View.GONE)
        show(R.id.status_online, Look.ONLINE)
        show(R.id.status_waiting, Look.WAITING)
        show(R.id.status_offline, Look.NO_INTERNET)
        show(R.id.status_server, Look.SERVER_PROBLEM)
        show(R.id.status_checking, Look.CHECKING)
        views.setContentDescription(
            R.id.status,
            when (state.look) {
                Look.ONLINE -> context.getString(R.string.status_online_long)
                Look.WAITING -> context.resources.getQuantityString(R.plurals.status_waiting_long, state.waiting, state.waiting)
                Look.NO_INTERNET -> context.getString(R.string.status_offline_long)
                Look.SERVER_PROBLEM -> context.getString(R.string.status_server_long)
                Look.CHECKING -> context.getString(R.string.status_checking_long)
            },
        )
        views.setOnClickPendingIntent(R.id.status, tapped)
    }

    /**
     * The whole widget moves once after a tap, and the color of the answer runs over it. A view plays its part when it
     * is switched off (see Widget.Wave in styles.xml). An update that changes nothing here does not start it again.
     */
    private fun drawWave(views: RemoteViews, state: State, size: WidgetSize) {
        for (id in MOVES) views.setBoolean(id, "setEnabled", !state.moving)
        for (row in 0 until size.subRows) views.setBoolean(SUB_ROWS[row], "setEnabled", !state.moving)
        views.setImageViewResource(
            R.id.wave_result,
            when (state.look) {
                Look.ONLINE, Look.CHECKING -> R.drawable.wave_good
                Look.WAITING -> R.drawable.wave_wait
                Look.NO_INTERNET, Look.SERVER_PROBLEM -> R.drawable.wave_bad
            },
        )
        views.setBoolean(R.id.wave_result, "setEnabled", !state.fresh || state.draft.saved != null)
    }

    /** A new version of the app: one more button, which opens the small window that updates it. */
    private fun drawUpdate(context: Context, views: RemoteViews, state: State) {
        views.setViewVisibility(R.id.new_version, if (state.newVersion == null) View.GONE else View.VISIBLE)
        views.setContentDescription(R.id.new_version, state.newVersion?.let { context.getString(R.string.update_widget, it) }.orEmpty())
        val intent = Intent(context, UpdateActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        views.setOnClickPendingIntent(R.id.new_version, PendingIntent.getActivity(context, 5, intent, FLAGS))
    }

    /** @param short without the time, for the small second line */
    private fun words(context: Context, state: State, short: Boolean): String = when (state.look) {
        Look.CHECKING -> context.getString(R.string.status_checking)
        Look.WAITING -> context.getString(R.string.waiting, state.waiting)
        Look.NO_INTERNET -> context.getString(R.string.status_offline)
        Look.SERVER_PROBLEM -> context.getString(R.string.status_server)
        Look.ONLINE -> when {
            state.status.queued -> context.getString(R.string.status_sent) // they waited, and none waits now
            short || state.status.millis == 0 -> context.getString(R.string.status_online)
            state.status.millis < 1000 -> context.getString(R.string.status_online_ms, state.status.millis)
            else -> context.getString(R.string.status_online_s, state.status.millis / 1000.0)
        }
    }

    /**
     * One button at a fixed place: Save, or what was just saved. While Save cannot be used, the words of the status
     * take its place for some seconds. Otherwise they are the small line below, so Save is never hidden.
     */
    private fun drawSave(context: Context, views: RemoteViews, state: State) {
        val saved = state.draft.saved
        val next = state.draft.next(state.categories)
        val ready = next == null
        val inside = state.speaks && !ready && saved == null
        views.setInt(
            R.id.save, "setBackgroundResource",
            if (saved != null) R.drawable.button_saved else if (ready) R.drawable.button else R.drawable.button_off,
        )
        fun show(id: Int, on: Boolean) = views.setViewVisibility(id, if (on) View.VISIBLE else View.GONE)

        // The check mark draws itself when it appears, so it is seen once for each saved expense.
        val done = saved?.let { context.getString(R.string.saved, it) }
        show(R.id.saved_row, saved != null)
        show(R.id.saved_text, saved != null)
        views.setTextViewText(R.id.saved_text, done.orEmpty())

        show(R.id.status_text, inside)
        val told = if (inside) words(context, state, short = false) else ""
        views.setTextViewText(R.id.status_text, told)
        lines(views, R.id.status_text, told)

        show(R.id.save_text, saved == null && !inside)
        color(context, views, R.id.save_text, if (ready) R.color.on_accent else R.color.soft)

        val count = if (state.waiting > 0) context.getString(R.string.waiting, state.waiting) else null
        val line = when {
            inside -> count.takeIf { state.look != Look.WAITING } // not the same words twice
            saved != null -> null
            state.speaks -> words(context, state, short = true)
            else -> count
        }
        show(R.id.waiting_text, line != null)
        views.setTextViewText(R.id.waiting_text, line.orEmpty())
        color(context, views, R.id.waiting_text, if (ready) R.color.on_accent else R.color.soft)

        views.setContentDescription(
            R.id.save,
            done ?: context.getString(
                when (next) {
                    Box.CATEGORY -> R.string.save_needs_category
                    Box.AMOUNT -> R.string.save_needs_amount
                    null -> R.string.save
                },
            ),
        )
        views.setOnClickPendingIntent(R.id.save, tap(context, TapReceiver.SAVE))
    }

    /** Before Android 12 a text color can only be a number: after a switch to dark mode it is right from the next update. */
    private fun color(context: Context, views: RemoteViews, id: Int, color: Int) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) views.setColor(id, "setTextColor", color)
        else views.setTextColor(id, context.getColor(color))
    }

    /** One word gets one line. With two, the text would stay large and Android would break the word: "Electricit-y". */
    private fun lines(views: RemoteViews, id: Int, text: String) = views.setInt(id, "setMaxLines", if (' ' in text.trim()) 2 else 1)

    private fun describe(context: Context, name: Int, value: String?) =
        context.getString(name).let { if (value == null) it else "$it, $value" }

    private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

    /** The address makes each tap a PendingIntent of its own. */
    private fun tap(context: Context, vararg path: String): PendingIntent {
        val address = Uri.Builder().scheme("tap").authority("widget").apply { path.forEach { appendPath(it) } }.build()
        val intent = Intent(context, TapReceiver::class.java).setData(address).addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
        return PendingIntent.getBroadcast(context, address.hashCode(), intent, FLAGS)
    }

    /** The small form. It opens at once, and only then asks the server. */
    private fun entry(context: Context, field: String, code: Int): PendingIntent {
        val intent = Intent(context, EntryActivity::class.java)
            .setAction(field)
            .putExtra(EntryActivity.CHECK, true)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        return PendingIntent.getActivity(context, code, intent, FLAGS)
    }

    private fun connect(context: Context): PendingIntent {
        val intent = Intent(context, AppActivity::class.java).setAction(AppActivity.CONNECT).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return PendingIntent.getActivity(context, 3, intent, FLAGS)
    }
}
