package app.underworld.mobile.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.underworld.mobile.ui.theme.DisplayFace

@Composable
fun MeshMark(
    size: Dp,
    modifier: Modifier = Modifier,
    tint: Color = MaterialTheme.colorScheme.primary
) {
    Canvas(modifier = modifier.size(size)) {
        val unit = this.size.minDimension / 64f
        val path = Path().apply {
            moveTo(32f * unit, 12f * unit)
            lineTo(16f * unit, 46f * unit)
            lineTo(48f * unit, 46f * unit)
            close()
        }
        drawPath(
            path = path,
            color = tint,
            style = Stroke(
                width = 4.6f * unit,
                cap = StrokeCap.Round,
                join = StrokeJoin.Round
            )
        )
        listOf(32f to 12f, 16f to 46f, 48f to 46f).forEach { (x, y) ->
            drawCircle(tint, radius = 4.4f * unit, center = Offset(x * unit, y * unit))
        }
    }
}

@Composable
fun BrandLockup(modifier: Modifier = Modifier, markSize: Dp = 24.dp) {
    Row(modifier = modifier, verticalAlignment = Alignment.CenterVertically) {
        MeshMark(markSize)
        Spacer(Modifier.width(10.dp))
        Text(
            text = "UNDERWORLD",
            fontFamily = DisplayFace,
            fontWeight = FontWeight.Medium,
            fontSize = 12.sp,
            letterSpacing = 3.4.sp,
            color = MaterialTheme.colorScheme.onBackground
        )
    }
}
