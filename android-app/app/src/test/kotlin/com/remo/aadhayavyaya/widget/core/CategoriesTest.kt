package com.remo.aadhayavyaya.widget.core

import org.json.JSONException
import org.junit.Assert.assertEquals
import org.junit.Test

class CategoriesTest {
    @Test
    fun `reads an account, also with lists sent as objects`() {
        val a = Categories.readAccount("""{"uid":"u1","categories":{"1":{"name":"Petrol","subs":{"0":"Bike","2":"Car"}},"0":{"name":"Milk"}}}""")
        assertEquals("u1", a.uid)
        assertEquals(listOf(Category("Milk"), Category("Petrol", listOf("Bike", "Car"))), a.categories)
        val b = Categories.readAccount("""{"uid":"u1","categories":[{"name":"Milk"},null,{"name":"Bills","subs":["Rent"]}]}""")
        assertEquals(listOf(Category("Milk"), Category("Bills", listOf("Rent"))), b.categories)
    }

    @Test
    fun `an account without categories gets the built-in ones`() {
        assertEquals(Categories.BUILT_IN, Categories.readAccount("""{"uid":"u1"}""").categories)
    }

    @Test(expected = JSONException::class)
    fun `a reply without a uid is not an account`() {
        Categories.readAccount("""{"error":"x"}""")
    }

    @Test
    fun `reads what it wrote`() {
        assertEquals(Categories.BUILT_IN, Categories.read(Categories.write(Categories.BUILT_IN)))
    }

    @Test
    fun `picks the layout by size`() {
        assertEquals(WidgetSize.SMALL, WidgetSize.of(150, 190))
        assertEquals(WidgetSize.WIDE, WidgetSize.of(330, 190))
        assertEquals(WidgetSize.TALL, WidgetSize.of(150, 400))
        assertEquals(WidgetSize.LARGE, WidgetSize.of(330, 400))
        assertEquals(WidgetSize.SMALL, WidgetSize.of(0, 0))
    }

    @Test
    fun `pages go round`() {
        val list = (1..10).toList()
        assertEquals(Page(list, false), Page.of(list, 10, 3))
        assertEquals(Page(listOf(1, 2, 3, 4, 5), true), Page.of(list, 6, 0))
        assertEquals(Page(listOf(6, 7, 8, 9, 10), true), Page.of(list, 6, 1))
        assertEquals(Page(listOf(1, 2, 3, 4, 5), true), Page.of(list, 6, 2))
    }
}
