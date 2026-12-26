package com.kathi.jarvisx1.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val DeepObsidian = Color(0xFF050914)
val PanelDark = Color(0xFF0F182D)
val CyberCyan = Color(0xFF38BDF8)
val NeonEmerald = Color(0xFF34D399)
val AlertAmber = Color(0xFFFBBF24)
val AlertRose = Color(0xFFFB7185)
val TextLight = Color(0xFFE2E8F0)

private val JarvisColorScheme = darkColorScheme(
    primary = CyberCyan,
    secondary = NeonEmerald,
    tertiary = AlertAmber,
    background = DeepObsidian,
    surface = PanelDark,
    onPrimary = DeepObsidian,
    onBackground = TextLight,
    onSurface = TextLight,
    error = AlertRose
)

@Composable
fun KathiJarvisTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = JarvisColorScheme,
        content = content
    )
}
