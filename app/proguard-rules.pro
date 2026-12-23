# QuireLeaf Release R8 Obfuscation & Stability Rules
# Note: Avoid -repackageclasses / -optimizationpasses which can break Room _Impl, Hilt, and DataStore reflection under R8.

# Strip debug & verbose log output in release builds so sensitive paths/data never leak to logcat
-assumenosideeffects class android.util.Log {
    public static boolean isLoggable(java.lang.String, int);
    public static int v(...);
    public static int d(...);
    public static int i(...);
    public static int w(...);
}

# Keep Room database, generated *_Impl classes, DAOs, and entities
-keep class * extends androidx.room.RoomDatabase { *; }
-keep class com.tekkaro.quireleaf.data.local.** { *; }
-keep @androidx.room.Entity class * { *; }
-keep @androidx.room.Dao class * { *; }
-dontwarn androidx.room.**

# Keep Hilt & Dagger generated components and ViewModels
-keep @dagger.hilt.android.lifecycle.HiltViewModel class * extends androidx.lifecycle.ViewModel { *; }
-keepnames @dagger.hilt.android.lifecycle.HiltViewModel class * extends androidx.lifecycle.ViewModel
-keep class dagger.hilt.android.internal.lifecycle.HiltViewModelMap { *; }
-keepclassmembers class * {
    @javax.inject.Inject <init>(...);
}
-keep class javax.inject.** { *; }
-dontwarn dagger.hilt.**
-dontwarn dagger.**

# Keep Jetpack DataStore Preferences
-keep class androidx.datastore.** { *; }
-dontwarn androidx.datastore.**

# Keep CameraX & Lifecycle
-keep class androidx.camera.** { *; }
-keepclassmembers class * implements androidx.camera.core.CameraXConfig$Provider { *; }

# Keep Google Mobile Ads & UMP classes
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.ump.** { *; }
-dontwarn com.google.android.gms.ads.**
-dontwarn com.google.android.ump.**

# Keep ML Kit bundled text recognition
-keep class com.google.mlkit.vision.text.** { *; }
-dontwarn com.google.mlkit.**
