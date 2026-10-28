import { ipcMain, app, shell, clipboard, BrowserWindow } from 'electron'
import { getAppConfig, patchAppConfig } from '../config'
import {
  getTgwsStatus,
  startTgws,
  stopTgws,
  restartTgws,
  getTgwsLink
} from '../core/tgws'
import {
  getZapretStatus,
  startZapret,
  stopZapret,
  restartZapret,
  listStrategies,
  installZapretBundle
} from '../core/zapret'
import {
  getWarpStatus,
  startWarp,
  stopWarp,
  restartWarp,
  scanWarpEndpoints
} from '../core/warp'
import {
  getHostsStatus,
  applyHostsEntries,
  removeHostsEntries,
  restoreHostsBackup,
  generateHostsEntries
} from '../core/hosts'
import {
  checkZapretUpdate,
  installZapretUpdate,
  dismissZapretUpdate
} from '../core/zapret-updater'
import {
  checkTgwsUpdate,
  installTgwsUpdate,
  dismissTgwsUpdate
} from '../core/tgws-updater'
import {
  checkWarpUpdate,
  installWarpUpdate,
  dismissWarpUpdate
} from '../core/warp-updater'
import { runDiagnostics } from '../core/diagnostics'
import { exportConfig, importConfig, exportLogs } from '../core/export-import'
import { setAutoLaunch, getAutoLaunchEnabled } from '../core/autolaunch'
import { notify } from '../core/notifications'
import { runStrategyTests, getStrategyTestResults, isStrategyTestRunning } from '../core/zapret-tester'
import { getCuratedIpSets, getIpListSnapshot, applyIpListPatch, clearIpList, restoreIpListBackup } from '../core/zapret-iplist'
import { getServiceProfiles, getServiceProfileById, getDomainsForProfiles, getIpRangesForProfiles } from '../core/service-profiles'
import { checkServiceHealth } from '../core/service-healthcheck'
import { isRunningAsAdmin } from './elevation'

type Handler = (...args: unknown[]) => Promise<unknown> | unknown

function h(fn: Handler): (event: unknown, ...args: unknown[]) => Promise<{ ok: boolean; value?: unknown; message?: string }> {
  return async (_event: unknown, ...args: unknown[]) => {
    try {
      const value = await fn(...args)
      return { ok: true, value }
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : String(e) }
    }
  }
}

export function registerIpcMainHandlers(): void {
  // ---- App config ----------------------------------------------------------
  ipcMain.handle('app:getConfig', h(() => getAppConfig()))
  ipcMain.handle('app:patchConfig', h((patch) => patchAppConfig(patch as Partial<AppConfig>)))
  ipcMain.handle('app:version', h(() => app.getVersion()))

  // ---- Utility ---------------------------------------------------------------
  ipcMain.handle('shell:openExternal', h((url) => shell.openExternal(url as string)))
  ipcMain.handle('clipboard:writeText', h((text) => clipboard.writeText(text as string)))

  // ---- TG WS Proxy -----------------------------------------------------------
  ipcMain.handle('tgws:status', h(() => getTgwsStatus()))
  ipcMain.handle('tgws:start', h(() => startTgws()))
  ipcMain.handle('tgws:stop', h(() => stopTgws()))
  ipcMain.handle('tgws:restart', h(() => restartTgws()))
  ipcMain.handle('tgws:getLink', h(() => getTgwsLink()))
  ipcMain.handle('tgws:checkUpdate', h((force) => checkTgwsUpdate(Boolean(force))))
  ipcMain.handle('tgws:installUpdate', h((url, expectedVersion) =>
    installTgwsUpdate(url as string, expectedVersion as string | undefined)
  ))
  ipcMain.handle('tgws:dismissUpdate', h((tag) => dismissTgwsUpdate(tag as string)))

  // ---- Zapret -----------------------------------------------------------------
  ipcMain.handle('zapret:status', h(() => getZapretStatus()))
  ipcMain.handle('zapret:listStrategies', h(() => listStrategies()))
  ipcMain.handle('zapret:start', h(() => startZapret()))
  ipcMain.handle('zapret:stop', h(() => stopZapret()))
  ipcMain.handle('zapret:restart', h(() => restartZapret()))
  ipcMain.handle('zapret:installBundle', h((bytes) =>
    installZapretBundle(bytes as Uint8Array)
  ))
  ipcMain.handle('zapret:checkUpdate', h((force) => checkZapretUpdate(Boolean(force))))
  ipcMain.handle('zapret:installUpdate', h((url, expectedVersion) =>
    installZapretUpdate(url as string, expectedVersion as string | undefined)
  ))
  ipcMain.handle('zapret:dismissUpdate', h((tag) => dismissZapretUpdate(tag as string)))

  // ---- WARP -------------------------------------------------------------------
  ipcMain.handle('warp:status', h(() => getWarpStatus()))
  ipcMain.handle('warp:start', h(() => startWarp()))
  ipcMain.handle('warp:stop', h(() => stopWarp()))
  ipcMain.handle('warp:restart', h(() => restartWarp()))
  ipcMain.handle('warp:scan', h(() => scanWarpEndpoints()))
  ipcMain.handle('warp:checkUpdate', h((force) => checkWarpUpdate(Boolean(force))))
  ipcMain.handle('warp:installUpdate', h((url, expectedVersion) =>
    installWarpUpdate(url as string, expectedVersion as string | undefined)
  ))
  ipcMain.handle('warp:dismissUpdate', h((tag) => dismissWarpUpdate(tag as string)))

  // ---- Hosts ------------------------------------------------------------------
  ipcMain.handle('hosts:status', h(() => getHostsStatus()))
  ipcMain.handle('hosts:apply', h((entries) => applyHostsEntries(entries as string[])))
  ipcMain.handle('hosts:remove', h(() => removeHostsEntries()))
  ipcMain.handle('hosts:restore', h(() => restoreHostsBackup()))
  ipcMain.handle('hosts:generate', h((domains, ip) =>
    generateHostsEntries(domains as string[], ip as string | undefined)
  ))

  // ---- Strategy Tester ----------------------------------------------------------------
  ipcMain.handle('zapret:runTests', h(() => runStrategyTests()))
  ipcMain.handle('zapret:getTestResults', h(() => getStrategyTestResults()))
  ipcMain.handle('zapret:isTestRunning', h(() => isStrategyTestRunning()))

  // ---- IP List Manager ----------------------------------------------------------------
  ipcMain.handle('zapret:getCuratedSets', h(() => getCuratedIpSets()))
  ipcMain.handle('zapret:getIpListSnapshot', h(() => getIpListSnapshot()))
  ipcMain.handle('zapret:applyIpListPatch', h((patch) => applyIpListPatch(patch as Parameters<typeof applyIpListPatch>[0])))
  ipcMain.handle('zapret:clearIpList', h(() => clearIpList()))
  ipcMain.handle('zapret:restoreIpListBackup', h(() => restoreIpListBackup()))

  // ---- Service Profiles ------------------------------------------------------------------
  ipcMain.handle('zapret:getServiceProfiles', h(() => getServiceProfiles()))
  ipcMain.handle('zapret:getServiceProfile', h((id) => getServiceProfileById(id as ServiceProfileId)))
  ipcMain.handle('zapret:getDomainsForProfiles', h((ids) => getDomainsForProfiles(ids as ServiceProfileId[])))
  ipcMain.handle('zapret:getIpRangesForProfiles', h((ids) => getIpRangesForProfiles(ids as ServiceProfileId[])))
  ipcMain.handle('zapret:checkServiceHealth', h((ids) => checkServiceHealth(ids as ServiceProfileId[] | undefined)))

  // ---- Elevation -----------------------------------------------------------------------
  ipcMain.handle('app:isAdmin', h(() => isRunningAsAdmin()))

  // ---- Diagnostics ---------------------------------------------------------------
  ipcMain.handle('diagnostics:run', h(() => runDiagnostics()))

  // ---- Export / Import -----------------------------------------------------------
  ipcMain.handle('config:export', h(() => exportConfig()))
  ipcMain.handle('config:import', h(() => importConfig()))
  ipcMain.handle('logs:export', h(() => exportLogs()))

  // ---- Auto-launch ---------------------------------------------------------------
  ipcMain.handle('autolaunch:set', h((enabled) => {
    setAutoLaunch(Boolean(enabled))
  }))
  ipcMain.handle('autolaunch:get', h(() => getAutoLaunchEnabled()))

  // ---- Notifications ---------------------------------------------------------------
  ipcMain.handle('notify:send', h((title, body) => {
    notify(title as string, body as string)
  }))

  // ---- Quit / restart ----------------------------------------------------------
  ipcMain.handle('app:quit', h(() => app.quit()))
  ipcMain.handle('app:relaunch', h(() => {
    app.relaunch()
    app.exit(0)
  }))

  // ---- Window controls ---------------------------------------------------------
  ipcMain.handle('windowIsMaximized', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    return win?.isMaximized() ?? false
  })
  ipcMain.handle('windowMinimize', (e) => {
    BrowserWindow.fromWebContents(e.sender)?.minimize()
  })
  ipcMain.handle('windowMaximize', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    if (!win) return
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  })
  ipcMain.handle('windowClose', (e) => {
    BrowserWindow.fromWebContents(e.sender)?.close()
  })
}