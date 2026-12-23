package com.tekkaro.quireleaf

import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.CompositionLocalProvider
import com.tekkaro.quireleaf.core.ads.AdMobManager
import com.tekkaro.quireleaf.core.ads.LocalAdMobManager
import com.tekkaro.quireleaf.core.ui.theme.QuireLeafTheme
import com.tekkaro.quireleaf.ui.navigation.AppNavGraph
import dagger.hilt.android.AndroidEntryPoint
import javax.inject.Inject

@AndroidEntryPoint
class MainActivity : ComponentActivity() {

    @Inject
    lateinit var adMobManager: AdMobManager

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setFlags(
            WindowManager.LayoutParams.FLAG_SECURE,
            WindowManager.LayoutParams.FLAG_SECURE
        )
        enableEdgeToEdge()
        adMobManager.requestConsentAndInitialize(this)
        setContent {
            CompositionLocalProvider(LocalAdMobManager provides adMobManager) {
                QuireLeafTheme {
                    AppNavGraph()
                }
            }
        }
    }
}
