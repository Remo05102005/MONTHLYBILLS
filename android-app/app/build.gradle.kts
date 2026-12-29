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
        versionCode = 2
        versionName = "1.1"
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

    testImplementation("junit:junit:4.13.2")
    // The phone has org.json built in; the unit tests run on the computer and need their own copy.
    testImplementation("org.json:json:20240303")
}
