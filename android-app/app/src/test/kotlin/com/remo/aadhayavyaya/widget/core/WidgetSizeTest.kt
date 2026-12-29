package com.remo.aadhayavyaya.widget.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class WidgetSizeTest {
    @Test
    fun `a short list fills whole rows`() {
        assertEquals(listOf(0), WidgetSize.LARGE.subPlaces(1))
        assertEquals(listOf(0, 3, 6), WidgetSize.LARGE.subPlaces(3))
        assertEquals(listOf(0, 1, 3, 4, 6, 7), WidgetSize.LARGE.subPlaces(6))
        assertEquals(listOf(0, 1, 2, 3), WidgetSize.SMALL.subPlaces(4))
        assertEquals(emptyList<Int>(), WidgetSize.SMALL.subPlaces(0))
    }

    @Test
    fun `every count has a place for each tile`() {
        for (size in WidgetSize.entries) for (count in 1..size.subSlots) {
            val places = size.subPlaces(count)
            assertEquals(count, places.toSet().size)
            assertTrue(places.all { it in 0 until size.subSlots })
        }
    }
}
