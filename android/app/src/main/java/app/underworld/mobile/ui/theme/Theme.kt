package app.underworld.mobile.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp

private val UnderworldScheme = darkColorScheme(
    primary = Lime,
    onPrimary = OnLime,
    primaryContainer = ColorTokens.PrimaryContainer,
    onPrimaryContainer = LimeStrong,
    secondary = TextMuted,
    onSecondary = Ink,
    secondaryContainer = SurfaceTwo,
    onSecondaryContainer = TextPrimary,
    tertiary = Warning,
    onTertiary = Ink,
    background = Ink,
    onBackground = TextPrimary,
    surface = SurfaceOne,
    onSurface = TextPrimary,
    surfaceVariant = SurfaceTwo,
    onSurfaceVariant = TextMuted,
    outline = Line,
    outlineVariant = Line.copy(alpha = 0.55f),
    error = Danger,
    onError = ColorTokens.OnDanger,
    errorContainer = ColorTokens.ErrorContainer,
    onErrorContainer = ColorTokens.OnErrorContainer
)

private object ColorTokens {
    val PrimaryContainer = androidx.compose.ui.graphics.Color(0xFF223117)
    val OnDanger = androidx.compose.ui.graphics.Color(0xFF1A0908)
    val ErrorContainer = androidx.compose.ui.graphics.Color(0xFF3A1714)
    val OnErrorContainer = androidx.compose.ui.graphics.Color(0xFFFFDAD5)
}

private val UnderworldShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

@Composable
fun UnderworldTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = UnderworldScheme,
        typography = UnderworldTypography,
        shapes = UnderworldShapes,
        content = content
    )
}
