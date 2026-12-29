package com.remo.aadhayavyaya.widget.core

import org.json.JSONArray
import org.json.JSONObject

data class Category(val name: String, val subs: List<String> = emptyList())

data class Account(val uid: String, val categories: List<Category>)

object Categories {
    const val OTHERS = "Others"
    /** The subcategory of Others that asks for a name to be typed, used for this one expense and not kept. */
    const val OTHER = "Other"

    /** The app's own list (src/constants/categories.js), used until the account sends the person's. */
    val BUILT_IN = listOf(
        Category("Milk"),
        Category("Vegetables"),
        Category("Fruits"),
        Category("Groceries"),
        Category("Chicken"),
        Category("Eggs"),
        Category("Petrol", listOf("Bike", "Scooty", "Car")),
        Category(
            "Bills",
            listOf("Phone Bill", "Electricity", "Toll Gate", "Rent", "Gas", "Cable", "Wife", "Children", "Medical", "Fees"),
        ),
        Category(OTHERS, listOf(OTHER)),
    )

    /** Reads the reply of widget-api/account. Throws a JSONException if it is not an account. */
    fun readAccount(text: String): Account {
        val json = JSONObject(text)
        return Account(json.getString("uid"), fromJson(json.opt("categories")))
    }

    /** Reads what [write] made. */
    fun read(text: String): List<Category> = fromJson(JSONArray(text))

    fun write(categories: List<Category>): String {
        val all = JSONArray()
        for (c in categories) all.put(JSONObject().put("name", c.name).put("subs", JSONArray(c.subs)))
        return all.toString()
    }

    private fun fromJson(value: Any?): List<Category> {
        val found = list(value).filterIsInstance<JSONObject>().mapNotNull { item ->
            val name = item.opt("name") as? String
            if (name.isNullOrBlank()) null
            else Category(name, list(item.opt("subs")).filterIsInstance<String>().filter { it.isNotBlank() }.distinct())
        }
        return found.distinctBy { it.name }.ifEmpty { BUILT_IN }
    }

    /** The database can send a list back as an object with the positions as names. */
    private fun list(value: Any?): List<Any?> = when (value) {
        is JSONArray -> (0 until value.length()).map { value.opt(it) }
        is JSONObject -> value.keys().asSequence().toList().sortedBy { it.toIntOrNull() ?: Int.MAX_VALUE }.map { value.opt(it) }
        else -> emptyList()
    }
}
