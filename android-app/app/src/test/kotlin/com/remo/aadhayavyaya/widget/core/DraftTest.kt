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
        val d = Draft().pick("Milk", all)
        assertEquals(Box.AMOUNT, d.next(all))
        assertTrue(d.type("45").ready(all))
    }

    @Test
    fun `a category with subcategories asks for one first`() {
        val petrol = Draft().type("300").pick("Petrol", all)
        assertTrue(petrol.needsSub(all))
        assertEquals(Box.CATEGORY, petrol.next(all))
        val bike = petrol.pickSub("Bike")
        assertEquals("Petrol, Bike", bike.categoryText)
        assertTrue(bike.ready(all))
    }

    @Test
    fun `the category box leads back to all categories`() {
        for (d in listOf(Draft().pick("Petrol", all), Draft().pick("Petrol", all).pickSub("Bike"), Draft().pick("Milk", all))) {
            val back = d.write("45", "a").openCategory()
            assertEquals(Draft(amount = "45", note = "a"), back)
            assertFalse(back.showsSubs(all))
        }
    }

    @Test
    fun `subcategories stay in view after the pick`() {
        val bike = Draft(page = 3).pick("Bills", all).nextPage().pickSub("Fees")
        assertTrue(bike.showsSubs(all))
        assertEquals("the page with the picked one stays", 1, bike.page)
        assertTrue(bike.isPicked("Fees", all))
        assertFalse(bike.isPicked("Rent", all))
        assertEquals("Rent", bike.pickSub("Rent").sub)
    }

    @Test
    fun `without a choice the categories stay in view`() {
        assertFalse(Draft().pick("Milk", all).showsSubs(all))
        val one = listOf(Category("Milk", listOf("Curd")), Category("Others", listOf("Other")))
        val milk = Draft().pick("Milk", one)
        assertFalse(milk.showsSubs(one))
        assertEquals("the only one is taken", "Curd", milk.sub)
        assertTrue(Draft().pick("Others", one).needsSub(one))
    }

    @Test
    fun `the tile of other carries the typed name`() {
        val own = listOf(Category("Others", listOf("Other", "Gifts")))
        val gifts = Draft().pick("Others", own).pickSub("Gifts")
        assertNull(gifts.typedName(own))
        assertFalse(gifts.isPicked("Other", own))
        assertEquals("closing the form without a name keeps the pick", "Gifts", gifts.nameOther("", own).sub)
        val typed = gifts.nameOther("haircut", own)
        assertEquals("haircut", typed.typedName(own))
        assertTrue(typed.isPicked("Other", own))
        assertFalse(typed.isPicked("Gifts", own))
        assertTrue("also if someone types the word itself", gifts.nameOther("Other", own).isPicked("Other", own))
        assertNull(typed.nameOther("", own).sub)
    }

    @Test
    fun `another category drops the old subcategory and keeps the rest`() {
        val d = Draft().pick("Petrol", all).pickSub("Car").write("50", "trip").pick("Eggs", all)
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
        val milk = Draft().pick("Milk", all)
        for (none in listOf("", ".", "0", "0.00")) assertFalse(none, milk.type(none).ready(all))
        for (some in listOf("7.", ".5", "0.01")) assertTrue(some, milk.type(some).ready(all))
    }

    @Test
    fun `any tap ends the saved line`() {
        val d = Draft(saved = "₹45")
        for (next in listOf(d.openCategory(), d.pick("Milk", all), d.pickSub("Bike"), d.type("1"), d.nextPage(), d.withoutSaved())) {
            assertNull(next.saved)
        }
    }

    @Test
    fun `makes the record that the database rules demand`() {
        val e = Draft().pick("Petrol", all).pickSub("Bike").write("1250.50", "  oil \n change ").save()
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
        val body = Draft().pick("Milk", all).type("100").save().body("k")
        assertFalse(JSONObject(body).has("subCategory"))
        assertFalse(JSONObject(body).has("description"))
        assertTrue(body, body.contains("\"amount\":100,") || body.contains("\"amount\":100}"))
    }

    @Test
    fun `other under others asks for a name that is used once`() {
        val others = Draft().pick("Others", all).type("60")
        assertTrue("its only subcategory is not picked by itself", others.needsSub(all))
        assertTrue(others.asksForName("Other"))
        assertEquals("a tap alone does not pick it", others, others.pickSub("Other"))
        val named = others.nameOther("  hair \n cut ", all).write("60", "with tip")
        assertEquals("Others, hair cut", named.categoryText)
        assertTrue(named.ready(all))
        val e = named.save()
        assertEquals("hair cut", e.sub)
        assertEquals("the note stays apart", "with tip", e.description)
        assertEquals("₹60 hair cut", e.label)
        assertTrue("its tile is lit", named.isPicked("Other", all))
    }

    @Test
    fun `without a name other is not picked`() {
        val others = Draft().pick("Others", all).type("60")
        assertNull(others.nameOther("  ", all).sub)
        assertFalse(others.nameOther("x", all).nameOther("", all).ready(all))
        assertEquals(100, others.nameOther("n".repeat(150), all).sub!!.length)
        val own = listOf(Category("Others", listOf("Other", "Gifts")))
        assertEquals("Gifts", others.pickSub("Gifts").sub)
        assertTrue(others.pickSub("Gifts").ready(own))
        assertFalse("only under Others", Draft().pick("Petrol", all).asksForName("Other"))
        assertNull(Draft().pick("Petrol", all).nameOther("x", all).sub)
    }

    @Test
    fun `cuts long texts to 100 characters and never inside an emoji`() {
        assertEquals(100, Draft().write("", "x".repeat(300)).note.length)
        assertEquals("x".repeat(99), Draft.cut("x".repeat(99) + "\uD83C\uDF4E"))
        assertEquals(100, Draft().pick("Milk", all).pickSub("s".repeat(150)).type("1").save().sub!!.length)
    }

    @Test
    fun `rupees with Indian commas`() {
        assertEquals("₹45", Money.rupees("45"))
        assertEquals("₹1,250.", Money.rupees("1250."))
        assertEquals("₹1,25,000.5", Money.rupees("125000.5"))
        assertEquals("₹99,99,999", Money.rupees("9999999"))
    }

    @Test
    fun `a subcategory that was deleted in the web app is dropped from the form`() {
        val petrol = Draft().pick("Petrol", all).pickSub("Bike").write("50", "trip")
        assertEquals("nothing is gone", petrol, petrol.fit(all))
        val left = listOf(Category("Petrol", listOf("Scooty", "Car")), Category("Others", listOf("Other", "Gifts")))
        val fitted = petrol.fit(left)
        assertEquals(Draft(category = "Petrol", amount = "50", note = "trip"), fitted)
        assertFalse(fitted.ready(left))
        assertEquals("the only one left is taken", "Car", petrol.fit(listOf(Category("Petrol", listOf("Car")))).sub)
        assertNull("none left: none is needed", petrol.fit(listOf(Category("Petrol"))).sub)
        val typed = Draft().pick("Others", left).nameOther("haircut", left)
        assertEquals("a typed name was never in the list", typed, typed.fit(left))
    }

    @Test
    fun `a category that is gone has to be picked again`() {
        val milk = Draft().pick("Milk", all).write("50", "trip")
        assertEquals(Draft(amount = "50", note = "trip"), milk.fit(listOf(Category("Petrol"))))
        assertEquals("the line about the last one stays", Draft(saved = "\u20B945"), Draft(saved = "\u20B945").fit(all))
    }

    @Test
    fun `takes the digits and points of other keyboards`() {
        assertEquals("1250", Money.typed("\u0967\u0968\u096B\u0966")) // Devanagari
        assertEquals("45", Money.typed("\u0C6A\u0C6B")) // Telugu
        assertEquals("7.5", Money.typed("\u0667\u066B\u0665")) // Arabic
        assertEquals(".", Money.typed(","))
        assertEquals("12.50", Money.typed("12,50"))
        assertEquals("12.", Money.typed("12."))
    }

    @Test
    fun `takes a copied amount`() {
        assertEquals("1250.50", Money.typed("\u20B91,250.50"))
        assertEquals("125000", Money.typed(" Rs. 1,25,000 "))
        assertEquals("1250", Money.typed("\u20B9 1,250"))
        assertFalse("other text is not taken", Draft.isAmount(Money.typed("abc")))
        assertFalse(Draft.isAmount(Money.typed("-5")))
    }

    @Test
    fun `shows the day on the person's own calendar`() {
        assertEquals("2027-01-01", Draft().pick("Milk", all).type("1").save().day(india).toString())
    }
}
