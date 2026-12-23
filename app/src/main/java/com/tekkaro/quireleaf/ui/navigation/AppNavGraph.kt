package com.tekkaro.quireleaf.ui.navigation

import androidx.compose.runtime.Composable
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.tekkaro.quireleaf.ui.builder.BuilderScreen
import com.tekkaro.quireleaf.ui.capture.CaptureScreen
import com.tekkaro.quireleaf.ui.crop.CropScreen
import com.tekkaro.quireleaf.ui.filter.FilterScreen
import com.tekkaro.quireleaf.ui.home.HomeScreen
import com.tekkaro.quireleaf.ui.preview.PreviewScreen
import com.tekkaro.quireleaf.ui.settings.SettingsScreen

object Routes {
    const val HOME = "home"
    const val CAPTURE = "capture"
    const val CROP = "crop"
    const val FILTER = "filter"
    const val BUILDER = "builder"
    const val PREVIEW = "preview/{documentId}"
    const val SETTINGS = "settings"

    fun preview(documentId: Long): String = "preview/$documentId"
}

@Composable
fun AppNavGraph() {
    val navController = rememberNavController()

    NavHost(navController = navController, startDestination = Routes.HOME) {
        composable(Routes.HOME) {
            HomeScreen(
                onScanClick = { navController.navigate(Routes.CAPTURE) },
                onOpenPreview = { id -> navController.navigate(Routes.preview(id)) },
                onOpenSettings = { navController.navigate(Routes.SETTINGS) }
            )
        }
        composable(Routes.CAPTURE) {
            CaptureScreen(
                onBack = { navController.popBackStack() },
                onPagesCaptured = { navController.navigate(Routes.CROP) },
                onProceedToBuilder = { navController.navigate(Routes.BUILDER) }
            )
        }
        composable(Routes.CROP) {
            CropScreen(
                onBack = { navController.popBackStack() },
                onProceedToFilter = { navController.navigate(Routes.FILTER) }
            )
        }
        composable(Routes.FILTER) {
            FilterScreen(
                onBack = { navController.popBackStack() },
                onProceedToBuilder = { navController.navigate(Routes.BUILDER) }
            )
        }
        composable(Routes.BUILDER) {
            BuilderScreen(
                onBack = { navController.popBackStack() },
                onAddMorePages = { navController.navigate(Routes.CAPTURE) },
                onExportGenerated = { docId ->
                    navController.navigate(Routes.preview(docId))
                }
            )
        }
        composable(
            route = Routes.PREVIEW,
            arguments = listOf(navArgument("documentId") { type = NavType.LongType })
        ) {
            PreviewScreen(
                onBack = { navController.popBackStack() },
                onDoneToHome = {
                    navController.popBackStack(Routes.HOME, inclusive = false)
                }
            )
        }
        composable(Routes.SETTINGS) {
            SettingsScreen(onBack = { navController.popBackStack() })
        }
    }
}
