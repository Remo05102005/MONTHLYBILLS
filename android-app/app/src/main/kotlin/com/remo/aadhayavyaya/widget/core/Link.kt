package com.remo.aadhayavyaya.widget.core

import java.net.URI
import java.net.URISyntaxException

/** Where an address in the web app leads. */
enum class Link {
    /** A page of the web app: it stays in the app. */
    INSIDE,

    /** Back from the page that connects the widget. */
    HOME,
    WIDGET_SETTINGS,
    ADD_WIDGET,
    UPDATE,

    /** Another website, a mail address and so on: for another app. */
    OUTSIDE,

    /** Nothing that a web page may open here. */
    REFUSED;

    companion object {
        const val APK = "/download/aadhayavyaya-widget.apk"
        private const val OWN = "aadhayavyaya"
        private val FOR_OTHER_APPS = setOf("http", "https", "mailto", "tel", "sms", "geo", "upi", "whatsapp", "market")

        /** @param site the address of the web app, without a slash at the end */
        fun of(address: String, site: String): Link {
            val uri = parse(address) ?: return REFUSED
            val home = parse(site) ?: return REFUSED
            val scheme = uri.scheme?.lowercase() ?: return REFUSED
            val sameSite = scheme == home.scheme && uri.host.equals(home.host, ignoreCase = true) &&
                port(uri) == port(home) && uri.userInfo == null
            return when {
                sameSite -> if (uri.path == APK) UPDATE else INSIDE
                scheme == OWN -> when (uri.host) {
                    "connected" -> HOME
                    "widget" -> WIDGET_SETTINGS
                    "add-widget" -> ADD_WIDGET
                    "update" -> UPDATE
                    else -> REFUSED
                }
                // The connect page writes it like this, so that a browser finds the app.
                scheme == "intent" -> if (uri.host == "connected" && "scheme=$OWN;" in uri.fragment.orEmpty()) HOME else REFUSED
                scheme in FOR_OTHER_APPS -> OUTSIDE
                else -> REFUSED
            }
        }

        private fun port(uri: URI) = if (uri.port >= 0) uri.port else if (uri.scheme.equals("http", ignoreCase = true)) 80 else 443

        /** Java is stricter than browsers. Only the start decides here, so a strange query or path does not matter. */
        private fun parse(address: String): URI? = try {
            URI(address)
        } catch (_: URISyntaxException) {
            try {
                URI(address.takeWhile { it != '?' && it != '#' }.map { if (it.code in 33..126 && it !in "\"<>\\^`{|}") it else '_' }.joinToString(""))
            } catch (_: URISyntaxException) {
                null
            }
        }
    }
}

/** A name that is safe as a file on the phone: no folders, nothing hidden, not too long. */
fun safeFileName(name: String): String {
    val clean = name.map { if (it.code < 32 || it.code == 127 || it in "/\\:*?\"<>|") '_' else it }.joinToString("").trim().trimStart('.')
    if (clean.length <= 100) return clean.ifEmpty { "file" }
    val end = clean.substringAfterLast('.', "").takeIf { it.length in 1..8 }?.let { ".$it" }.orEmpty()
    return clean.take(100 - end.length) + end
}
