plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

val apiUrl = (project.findProperty("underworld.apiUrl") as String?)
    ?: System.getenv("UNDERWORLD_API_URL")
    ?: "https://underworld-api.vercel.app"
val normalizedApiUrl = apiUrl.trim().trimEnd('/')
val escapedApiUrl = normalizedApiUrl.replace("\\", "\\\\").replace("\"", "\\\"")
val siteUrl = (project.findProperty("underworld.siteUrl") as String?)
    ?: System.getenv("UNDERWORLD_SITE_URL")
    ?: "https://underworld-nu.vercel.app"
val normalizedSiteUrl = siteUrl.trim().trimEnd('/')
val escapedSiteUrl = normalizedSiteUrl.replace("\\", "\\\\").replace("\"", "\\\"")

android {
    namespace = "app.underworld.mobile"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.underworld.mobile"
        minSdk = 26
        targetSdk = 35
        versionCode = 3
        versionName = "0.1.2"

        buildConfigField("String", "API_URL", "\"$escapedApiUrl\"")
 buildConfigField("String", "SITE_URL", "\"$escapedSiteUrl\"")
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
        isCoreLibraryDesugaringEnabled = true
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
        buildConfig = true
        aidl = true
    }
    packaging {
        resources.excludes += "/META-INF/{AL2.0,LGPL2.1}"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")

    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    debugImplementation("androidx.compose.ui:ui-tooling")

    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("com.wireguard.android:tunnel:1.0.20260102")
    implementation("dev.rikka.shizuku:api:13.1.5")
    implementation("dev.rikka.shizuku:provider:13.1.5")
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.5")

    testImplementation("junit:junit:4.13.2")
}
