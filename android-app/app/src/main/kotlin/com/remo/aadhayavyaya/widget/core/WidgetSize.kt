package com.remo.aadhayavyaya.widget.core

/** The four layouts, each with the smallest size in dp that it is made for. */
enum class WidgetSize(val minWidth: Int, val minHeight: Int, val subSlots: Int) {
    SMALL(110, 110, 6),
    WIDE(250, 110, 12),
    TALL(110, 340, 10),
    LARGE(250, 340, 15);

    companion object {
        const val CATEGORY_SLOTS = 9

        fun of(width: Int, height: Int): WidgetSize = when {
            width >= LARGE.minWidth && height >= LARGE.minHeight -> LARGE
            height >= TALL.minHeight -> TALL
            width >= WIDE.minWidth -> WIDE
            else -> SMALL
        }
    }
}

/** The part of a long list that fits. If [more], the last slot is needed for a "More" tile. */
data class Page<T>(val items: List<T>, val more: Boolean) {
    companion object {
        /** After the last page comes the first one again. */
        fun <T> of(all: List<T>, slots: Int, page: Int): Page<T> {
            if (all.size <= slots) return Page(all, false)
            val pages = all.chunked(slots - 1)
            return Page(pages[page % pages.size], true)
        }
    }
}
