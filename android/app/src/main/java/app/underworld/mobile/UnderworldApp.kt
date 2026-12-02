package app.underworld.mobile

import android.app.Application
import app.underworld.mobile.net.WarpManager
import app.underworld.mobile.shizuku.ShizukuController

class UnderworldApp : Application() {
    val warp: WarpManager by lazy { WarpManager(this) }
    val shizuku: ShizukuController by lazy { ShizukuController(this) }
}
