package com.tekkaro.quireleaf.core.ads

import android.app.Activity
import android.content.Context
import androidx.compose.runtime.staticCompositionLocalOf
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import com.tekkaro.quireleaf.BuildConfig
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import java.util.concurrent.atomic.AtomicBoolean
import javax.inject.Inject
import javax.inject.Singleton

val LocalAdMobManager = staticCompositionLocalOf<AdMobManager?> { null }

/**
 * Policy-compliant Dual AdMob Manager (Rewarded + Frequency-Capped Interstitial):
 * - Zero banner ads so scanning, cropping, and editing stay clean and distraction-free.
 * - Rewarded Ad unlocks Save Copy and Split PDF exports.
 * - Interstitial Ad runs after Build PDF or Share with a strict 3-minute cooldown.
 * - Falls back gracefully offline so local productivity is never blocked.
 */
@Singleton
class AdMobManager @Inject constructor(
    @ApplicationContext private val context: Context
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val mainScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val initStarted = AtomicBoolean(false)
    private val _isInitialized = MutableStateFlow(false)
    val isInitialized: StateFlow<Boolean> = _isInitialized

    private var rewardedAd: RewardedAd? = null
    private var isLoadingRewarded: Boolean = false

    private var interstitialAd: InterstitialAd? = null
    private var isLoadingInterstitial: Boolean = false
    private var lastInterstitialShownAtMs: Long = 0L

    companion object {
        private const val INTERSTITIAL_COOLDOWN_MS = 180_000L
    }

    fun requestConsentAndInitialize(activity: Activity) {
        if (activity.isFinishing || activity.isDestroyed) return
        runCatching {
            val params = ConsentRequestParameters.Builder().build()
            val consentInfo = UserMessagingPlatform.getConsentInformation(activity)
            consentInfo.requestConsentInfoUpdate(
                activity,
                params,
                {
                    if (!activity.isFinishing && !activity.isDestroyed) {
                        runCatching {
                            UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) {
                                if (runCatching { consentInfo.canRequestAds() }.getOrDefault(false)) {
                                    initializeMobileAds()
                                }
                            }
                        }
                    }
                },
                {
                    if (runCatching { consentInfo.canRequestAds() }.getOrDefault(false)) {
                        initializeMobileAds()
                    }
                }
            )
            if (consentInfo.canRequestAds()) {
                initializeMobileAds()
            }
        }
    }

    private fun initializeMobileAds() {
        if (!initStarted.compareAndSet(false, true)) return
        scope.launch {
            runCatching {
                MobileAds.initialize(context) {
                    _isInitialized.value = true
                    mainScope.launch {
                        preloadRewardedAd()
                        preloadInterstitialAd()
                    }
                }
            }.onFailure {
                initStarted.set(false)
            }
        }
    }

    fun preloadRewardedAd() {
        if (!_isInitialized.value || rewardedAd != null || isLoadingRewarded) return
        val unitId = BuildConfig.ADMOB_REWARDED_UNIT_ID
        if (unitId.isBlank()) return

        isLoadingRewarded = true
        runCatching {
            RewardedAd.load(
                context,
                unitId,
                AdRequest.Builder().build(),
                object : RewardedAdLoadCallback() {
                    override fun onAdLoaded(ad: RewardedAd) {
                        rewardedAd = ad
                        isLoadingRewarded = false
                    }

                    override fun onAdFailedToLoad(error: LoadAdError) {
                        rewardedAd = null
                        isLoadingRewarded = false
                    }
                }
            )
        }.onFailure {
            rewardedAd = null
            isLoadingRewarded = false
        }
    }

    fun preloadInterstitialAd() {
        if (!_isInitialized.value || interstitialAd != null || isLoadingInterstitial) return
        val unitId = BuildConfig.ADMOB_INTERSTITIAL_UNIT_ID
        if (unitId.isBlank()) return

        isLoadingInterstitial = true
        runCatching {
            InterstitialAd.load(
                context,
                unitId,
                AdRequest.Builder().build(),
                object : InterstitialAdLoadCallback() {
                    override fun onAdLoaded(ad: InterstitialAd) {
                        interstitialAd = ad
                        isLoadingInterstitial = false
                    }

                    override fun onAdFailedToLoad(error: LoadAdError) {
                        interstitialAd = null
                        isLoadingInterstitial = false
                    }
                }
            )
        }.onFailure {
            interstitialAd = null
            isLoadingInterstitial = false
        }
    }

    /**
     * Plays a Rewarded Ad before completing Save Copy / Split PDF export.
     * Falls back immediately if offline or no rewarded ad is cached.
     */
    fun showRewardedAdForExport(
        activity: Activity,
        onRewardEarned: () -> Unit,
        onCancelled: () -> Unit = {}
    ) {
        if (activity.isFinishing || activity.isDestroyed) {
            onRewardEarned()
            return
        }
        val ad = rewardedAd
        if (ad == null) {
            if (!_isInitialized.value) {
                requestConsentAndInitialize(activity)
            } else {
                preloadRewardedAd()
            }
            onRewardEarned()
            return
        }

        var earnedReward = false
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() {
                rewardedAd = null
                preloadRewardedAd()
                if (earnedReward) {
                    onRewardEarned()
                } else {
                    onCancelled()
                }
            }

            override fun onAdFailedToShowFullScreenContent(adError: AdError) {
                rewardedAd = null
                preloadRewardedAd()
                onRewardEarned()
            }
        }

        runCatching {
            ad.show(activity) {
                earnedReward = true
            }
        }.onFailure {
            rewardedAd = null
            onRewardEarned()
        }
    }

    /**
     * Plays a frequency-capped Interstitial Ad (max once every 3 minutes) after finishing a PDF
     * build or triggering a share action, continuing directly if within cooldown or offline.
     */
    fun showInterstitialAfterTask(
        activity: Activity,
        onContinue: () -> Unit
    ) {
        if (activity.isFinishing || activity.isDestroyed) {
            onContinue()
            return
        }
        val now = System.currentTimeMillis()
        if (now - lastInterstitialShownAtMs < INTERSTITIAL_COOLDOWN_MS) {
            onContinue()
            return
        }

        val ad = interstitialAd
        if (ad == null) {
            if (!_isInitialized.value) {
                requestConsentAndInitialize(activity)
            } else {
                preloadInterstitialAd()
            }
            onContinue()
            return
        }

        lastInterstitialShownAtMs = now
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() {
                interstitialAd = null
                preloadInterstitialAd()
                onContinue()
            }

            override fun onAdFailedToShowFullScreenContent(adError: AdError) {
                interstitialAd = null
                preloadInterstitialAd()
                onContinue()
            }
        }

        runCatching {
            ad.show(activity)
        }.onFailure {
            interstitialAd = null
            onContinue()
        }
    }
}
