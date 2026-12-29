package com.remo.aadhayavyaya.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews
import com.remo.aadhayavyaya.widget.core.Box
import com.remo.aadhayavyaya.widget.core.Category
import com.remo.aadhayavyaya.widget.core.Draft
import com.remo.aadhayavyaya.widget.core.Money
import com.remo.aadhayavyaya.widget.core.Page
import com.remo.aadhayavyaya.widget.core.WidgetSize

/**
 * Draws the widget. Colors go to the launcher as resource ids, so it switches between light and dark by itself.
 * The launcher can use a view again, so every state sets every property.
 */
object WidgetViews {
    private val TILES = intArrayOf(R.id.cat_0, R.id.cat_1, R.id.cat_2, R.id.cat_3, R.id.cat_4, R.id.cat_5, R.id.cat_6, R.id.cat_7, R.id.cat_8)
    private val ICONS = intArrayOf(R.id.cat_icon_0, R.id.cat_icon_1, R.id.cat_icon_2, R.id.cat_icon_3, R.id.cat_icon_4, R.id.cat_icon_5, R.id.cat_icon_6, R.id.cat_icon_7, R.id.cat_icon_8)
    private val NAMES = intArrayOf(R.id.cat_name_0, R.id.cat_name_1, R.id.cat_name_2, R.id.cat_name_3, R.id.cat_name_4, R.id.cat_name_5, R.id.cat_name_6, R.id.cat_name_7, R.id.cat_name_8)
    private val SUBS = intArrayOf(
        R.id.sub_0, R.id.sub_1, R.id.sub_2, R.id.sub_3, R.id.sub_4, R.id.sub_5, R.id.sub_6, R.id.sub_7,
        R.id.sub_8, R.id.sub_9, R.id.sub_10, R.id.sub_11, R.id.sub_12, R.id.sub_13, R.id.sub_14,
    )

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

    /** From any thread. One at a time, and each reads the newest state, so the last one drawn is the right one. */
    @Synchronized
    fun updateAll(context: Context) {
        val manager = AppWidgetManager.getInstance(context) ?: return
        val ids = manager.getAppWidgetIds(ComponentName(context, ExpenseWidget::class.java))
        if (ids.isEmpty()) return
        val store = Store.get(context)
        val state = State(store.draft, store.categories, store.uid != null, store.queue.waiting(store.uid).size)
        for (id in ids) manager.updateAppWidget(id, responsive(context, state, manager.getAppWidgetOptions(id)))
    }

    private class State(val draft: Draft, val categories: List<Category>, val connected: Boolean, val waiting: Int)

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
        val views = RemoteViews(context.packageName, layout(size))
        val draft = state.draft
        drawBoxes(context, views, state)
        val subs = draft.showsSubs(state.categories)
        views.setViewVisibility(R.id.cats, if (subs) View.GONE else View.VISIBLE)
        views.setViewVisibility(R.id.subs, if (subs) View.VISIBLE else View.GONE)
        if (subs) drawSubs(context, views, state, size.subSlots) else drawTiles(context, views, state)
        drawSave(context, views, state)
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
        views.setContentDescription(R.id.box_category, describe(context, R.string.category, draft.categoryText))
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
        for (i in TILES.indices) {
            val name = page.items.getOrNull(i)?.name
            val more = name == null && page.more && i == page.items.size
            views.setViewVisibility(TILES[i], if (name != null || more) View.VISIBLE else View.INVISIBLE)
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
    private fun drawSubs(context: Context, views: RemoteViews, state: State, slots: Int) {
        val draft = state.draft
        val page = Page.of(draft.subs(state.categories), slots, draft.page)
        for (i in 0 until slots) {
            val name = page.items.getOrNull(i)
            val more = name == null && page.more && i == page.items.size
            views.setViewVisibility(SUBS[i], if (name != null || more) View.VISIBLE else View.INVISIBLE)
            if (name == null && !more) continue
            // "Other" asks for a name in the small form; the pencil says so.
            val typed = name != null && draft.asksForName(name)
            val on = name != null && draft.isPicked(name, state.categories)
            val label = (if (typed) draft.typedName(state.categories) else null) ?: name ?: context.getString(R.string.more)
            views.setTextViewText(SUBS[i], label)
            views.setContentDescription(SUBS[i], if (on) context.getString(R.string.chosen, label) else label)
            views.setInt(SUBS[i], "setBackgroundResource", if (on) R.drawable.button else R.drawable.box)
            color(context, views, SUBS[i], if (on) R.color.on_accent else R.color.ink)
            views.setTextViewCompoundDrawablesRelative(SUBS[i], 0, 0, if (typed && !on) R.drawable.ic_pencil else 0, 0)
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

    /** One button at a fixed place: what was just saved, or Save. */
    private fun drawSave(context: Context, views: RemoteViews, state: State) {
        val saved = state.draft.saved
        val ready = state.draft.ready(state.categories)
        views.setInt(
            R.id.save, "setBackgroundResource",
            if (saved != null) R.drawable.button_saved else if (ready) R.drawable.button else R.drawable.button_off,
        )
        views.setViewVisibility(R.id.saved_text, if (saved != null) View.VISIBLE else View.GONE)
        views.setViewVisibility(R.id.save_text, if (saved != null) View.GONE else View.VISIBLE)
        if (saved != null) views.setTextViewText(R.id.saved_text, context.getString(R.string.saved, saved))
        color(context, views, R.id.save_text, if (ready) R.color.on_accent else R.color.soft)
        views.setViewVisibility(R.id.waiting_text, if (state.waiting > 0) View.VISIBLE else View.GONE)
        views.setTextViewText(R.id.waiting_text, context.getString(R.string.waiting, state.waiting))
        color(context, views, R.id.waiting_text, if (ready) R.color.on_accent else R.color.soft)
        views.setOnClickPendingIntent(R.id.save, tap(context, TapReceiver.SAVE))
    }

    /** Before Android 12 a text color can only be a number: after a switch to dark mode it is right from the next update. */
    private fun color(context: Context, views: RemoteViews, id: Int, color: Int) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) views.setColor(id, "setTextColor", color)
        else views.setTextColor(id, context.getColor(color))
    }

    private fun describe(context: Context, name: Int, value: String?) =
        context.getString(name).let { if (value == null) it else "$it, $value" }

    private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

    /** The address makes each tap a PendingIntent of its own. */
    private fun tap(context: Context, vararg path: String): PendingIntent {
        val address = Uri.Builder().scheme("tap").authority("widget").apply { path.forEach { appendPath(it) } }.build()
        val intent = Intent(context, TapReceiver::class.java).setData(address).addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
        return PendingIntent.getBroadcast(context, address.hashCode(), intent, FLAGS)
    }

    private fun entry(context: Context, field: String, code: Int): PendingIntent {
        val intent = Intent(context, EntryActivity::class.java)
            .setAction(field)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        return PendingIntent.getActivity(context, code, intent, FLAGS)
    }

    private fun connect(context: Context): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).setAction(MainActivity.CONNECT).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return PendingIntent.getActivity(context, 3, intent, FLAGS)
    }
}
