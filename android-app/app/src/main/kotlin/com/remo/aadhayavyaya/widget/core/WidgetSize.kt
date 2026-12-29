package com.remo.aadhayavyaya.widget.core

/** The four layouts, each with the smallest size in dp that it is made for, and its rows and columns of subcategories. */
enum class WidgetSize(val minWidth: Int, val minHeight: Int, val subRows: Int, val subColumns: Int) {
    SMALL(110, 110, 3, 2),
    WIDE(250, 110, 4, 3),
    TALL(110, 340, 5, 2),
    LARGE(250, 340, 5, 3);

    val subSlots get() = subRows * subColumns

    /**
     * The places for [count] tiles, in reading order. With as few columns as possible: places and rows that stay
     * empty are taken away, and the tiles grow over them, so a short list fills the space.
     */
    fun subPlaces(count: Int): List<Int> {
        val columns = (count + subRows - 1) / subRows
        return (0 until count).map { it / columns * subColumns + it % columns }
    }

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
