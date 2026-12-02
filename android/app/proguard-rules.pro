# Keep kotlinx.serialization generated serializers for API models.
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class app.underworld.mobile.**$$serializer { *; }
-keepclassmembers class app.underworld.mobile.** {
    *** Companion;
}
-keepclasseswithmembers class app.underworld.mobile.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# Tink references compile-time Error Prone annotations that are not shipped.
-dontwarn com.google.errorprone.annotations.CanIgnoreReturnValue
-dontwarn com.google.errorprone.annotations.CheckReturnValue
-dontwarn com.google.errorprone.annotations.Immutable
-dontwarn com.google.errorprone.annotations.RestrictedApi
