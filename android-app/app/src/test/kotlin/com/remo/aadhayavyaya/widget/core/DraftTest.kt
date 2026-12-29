package com.remo.aadhayavyaya.widget.core

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.ZoneId

class DraftTest {
    private val all = Categories.BUILT_IN
    private val now = Instant.parse("2026-12-31T20:00:00Z")
    private val india = ZoneId.of("Asia/Kolkata")

    private fun Draft.type(amount: String) = write(amount, note)
    private fun Draft.save() = toExpense("u1", now, india, 42)

    @Test
    fun `a category without subcategories moves on to the amount`() {
        assertEquals(Box.CATEGORY, Draft().next(all))
        val d = Draft().pick("Milk")
        assertEquals(Box.AMOUNT, d.next(all))
        assertTrue(d.type("45").ready(all))
    }

    @Test
    fun `a category with subcategories asks for one first`() {
        val petrol = Draft().type("300").pick("Petrol")
        assertTrue(petrol.needsSub(all))
        assertEquals(Box.CATEGORY, petrol.next(all))
        val bike = petrol.pickSub("Bike")
        assertEquals("Petrol, Bike", bike.categoryText)
        assertTrue(bike.ready(all))
    }

    @Test
    fun `the category box leads back`() {
        val petrol = Draft().pick("Petrol")
        assertNull(petrol.openCategory(all).category)
        assertEquals(petrol, petrol.pickSub("Bike").openCategory(all))
        assertEquals("Milk", Draft().pick("Milk").openCategory(all).category)
    }

    @Test
    fun `another category drops the old subcategory and keeps the rest`() {
        val d = Draft().pick("Petrol").pickSub("Car").write("50", "trip").pick("Eggs")
        assertNull(d.sub)
        assertEquals("50", d.amount)
        assertEquals("trip", d.note)
    }

    @Test
    fun `what the amount box takes`() {
        for (good in listOf("", "0", "12.", ".5", "1234567.89")) assertTrue(good, Draft.isAmount(good))
        for (bad in listOf("12345678", "1.234", "1.2.3", "-1", "1,2", "1e3", "x")) assertFalse(bad, Draft.isAmount(bad))
        assertEquals("5", Draft(amount = "5").type("-1").amount)
        assertEquals("", Draft(amount = "5").type("").amount)
    }

    @Test
    fun `nothing to save without an amount above zero`() {
        val milk = Draft().pick("Milk")
        for (none in listOf("", ".", "0", "0.00")) assertFalse(none, milk.type(none).ready(all))
        for (some in listOf("7.", ".5", "0.01")) assertTrue(some, milk.type(some).ready(all))
    }

    @Test
    fun `any tap ends the saved line`() {
        val d = Draft(saved = "₹45")
        for (next in listOf(d.openCategory(all), d.pick("Milk"), d.pickSub("Bike"), d.type("1"), d.nextPage(), d.withoutSaved())) {
            assertNull(next.saved)
        }
    }

    @Test
    fun `makes the record that the database rules demand`() {
        val e = Draft().pick("Petrol").pickSub("Bike").write("1250.50", "  oil \n change ").save()
        val body = JSONObject(e.body("a".repeat(40)))
        assertEquals("expense", body.getString("type"))
        assertEquals("Petrol", body.getString("category"))
        assertEquals("Bike", body.getString("subCategory"))
        assertEquals("oil change", body.getString("description"))
        assertEquals(1250.5, body.getDouble("amount"), 0.0)
        assertTrue(body.get("amount") is Number)
        assertEquals("2026-12-31T20:00:00.000Z", body.getString("date"))
        assertEquals("a".repeat(40), body.getString("widgetToken"))
        assertEquals("w1798747200000000042", e.id)
        assertEquals("the month is the local one", "01_2027", e.month)
    }

    @Test
    fun `leaves out what is empty and writes round amounts in full`() {
        val body = Draft().pick("Milk").type("100").save().body("k")
        assertFalse(JSONObject(body).has("subCategory"))
        assertFalse(JSONObject(body).has("description"))
        assertTrue(body, body.contains("\"amount\":100,") || body.contains("\"amount\":100}"))
    }

    @Test
    fun `for others the note says what it was for`() {
        val other = Draft().pick("Others").pickSub("Other").type("60")
        val named = other.write("60", "haircut").save()
        assertEquals("haircut", named.sub)
        assertNull(named.description)
        assertEquals("₹60 haircut", named.label)
        assertEquals("Other", other.save().sub)
        assertEquals("₹60 Others", other.save().label)
    }

    @Test
    fun `cuts long texts to 100 characters and never inside an emoji`() {
        assertEquals(100, Draft().write("", "x".repeat(300)).note.length)
        assertEquals("x".repeat(99), Draft.cut("x".repeat(99) + "\uD83C\uDF4E"))
        assertEquals(100, Draft().pick("Milk").pickSub("s".repeat(150)).type("1").save().sub!!.length)
    }

    @Test
    fun `rupees with Indian commas`() {
        assertEquals("₹45", Money.rupees("45"))
        assertEquals("₹1,250.", Money.rupees("1250."))
        assertEquals("₹1,25,000.5", Money.rupees("125000.5"))
        assertEquals("₹99,99,999", Money.rupees("9999999"))
    }
}
