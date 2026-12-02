package app.underworld.mobile.shizuku

import java.io.IOException

/**
 * Runs in a Shizuku UserService process with the shell UID (2000), not as root.
 * The command surface is an allowlist: callers cannot pass arbitrary shell text.
 */
class ShizukuShellService : IShizukuShell.Stub() {
    override fun run(operation: String): String {
        val script = COMMANDS[operation] ?: throw SecurityException("unknown operation")
        return try {
            val process = ProcessBuilder("/system/bin/sh", "-c", script)
                .redirectErrorStream(true)
                .start()
            val output = process.inputStream.bufferedReader().use { it.readText() }.trim()
            val code = process.waitFor()
            if (code != 0) throw IllegalStateException("shell exit " + code + ": " + output.take(200))
            output
        } catch (error: IOException) {
            throw IllegalStateException("shell unavailable", error)
        }
    }

    private companion object {
        val COMMANDS = mapOf(
            "dns_get" to "settings get global private_dns_mode; settings get global private_dns_specifier",
            "dns_off" to "settings put global private_dns_mode off",
            "dns_auto" to "settings put global private_dns_mode opportunistic; settings put global private_dns_specifier null",
            "dns_cloudflare" to "settings put global private_dns_mode hostname; settings put global private_dns_specifier one.one.one.one"
        )
    }
}
