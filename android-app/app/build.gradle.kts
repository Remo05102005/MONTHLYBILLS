plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.remo.aadhayavyaya.widget"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.remo.aadhayavyaya.widget"
        minSdk = 26
        targetSdk = 35
        versionCode = 10
        versionName = "1.9"
        // Only for the test of an update (src/androidTest/update.sh).
        providers.gradleProperty("testVersion").orNull?.let { versionCode = it.toInt() }
        testInstrumentationRunner = "com.remo.aadhayavyaya.widget.PhoneTestRunner"
        buildConfigField("String", "APP_URL", "\"https://aadhayavyaya.netlify.app\"")
    }
    buildFeatures {
        buildConfig = true
    }

    // The permanent key comes from the workflow's secrets. Without it, the build signs with a throwaway
    // key: such a version installs, but cannot be updated in place by a later one.
    val keyFile = System.getenv("WIDGET_KEY_FILE").orEmpty()
    signingConfigs {
        if (keyFile.isNotEmpty()) create("own") {
            storeFile = file(keyFile)
            storePassword = System.getenv("WIDGET_KEY_PASSWORD")
            keyAlias = "widget"
            keyPassword = System.getenv("WIDGET_KEY_PASSWORD")
        }
    }
    buildTypes {
        // Only for the tests on an emulator (src/androidTest/run.sh): they never talk to the real server.
        debug {
            providers.gradleProperty("testServer").orNull?.let { buildConfigField("String", "APP_URL", "\"$it\"") }
        }
        release { signingConfig = signingConfigs.getByName(if (keyFile.isNotEmpty()) "own" else "debug") }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.work:work-runtime:2.10.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.core:core:1.13.1")

    testImplementation("junit:junit:4.13.2")
    // The phone has org.json built in; the unit tests run on the computer and need their own copy.
    testImplementation("org.json:json:20240303")

    androidTestImplementation("androidx.test:runner:1.6.2")
    androidTestImplementation("junit:junit:4.13.2")
}
