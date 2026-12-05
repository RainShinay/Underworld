import { ipcMain, app, shell, clipboard, BrowserWindow, dialog } from 'electron'
import { readFile } from 'fs/promises'
import path from 'path'
import { getAppConfig, patchAppConfig } from '../config'
import { mt } from './i18n'
import { pingHostLocal } from '../core/local-ping'
import {
  getTgwsStatus,
  startTgws,
  stopTgws,
  restartTgws,
  getTgwsLink,
  probeTgwsPort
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
  scanWarpEndpoints,
  testWarpConnection,
  autoSelectWarpEndpoint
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
import { activateLicense, deactivateLicense, getLicenseStatus } from '../core/license'
import { getBinaryStatus, runDiagnostics, exportDiagnosticsReport } from '../core/diagnostics'
import {
  listDiagnosticsHistory,
  getDiagnosticsHistoryReport,
  clearDiagnosticsHistory
} from '../core/diagnostics-history'
import { checkPort, traceRoute, dnsLookup, getExitInfo, listInterfaces, speedTest } from '../core/net-tools'
import { exportConfig, exportLogs } from '../core/export-import'
import { applyConfigImport, cancelConfigImport, inspectConfigImport } from '../core/config-import'
import {
  createConfigSnapshot,
  listConfigSnapshots,
  deleteConfigSnapshot,
  restoreConfigSnapshot
} from '../core/config-snapshots'
import {
  applyProfileBackup,
  cancelProfileBackup,
  createProfileBackup,
  inspectProfileBackup
} from '../core/profile-backup'
import { setBaseUiScale } from './ui-scale'
import { setAutoLaunch, getAutoLaunchEnabled } from '../core/autolaunch'
import { notify } from '../core/notifications'
import { updateTrayMenu } from '../core/tray'
import { refreshAppWindowIcons } from './accent-icon'
import { currentPalette } from './theme-palette'
import { runStrategyTests, getStrategyTestResults, isStrategyTestRunning } from '../core/zapret-tester'
import { getCuratedIpSets, getIpListSnapshot, applyIpListPatch, clearIpList, restoreIpListBackup } from '../core/zapret-iplist'
import { getServiceProfiles, getServiceProfileById, getDomainsForProfiles, getIpRangesForProfiles } from '../core/service-profiles'
import { checkServiceHealth } from '../core/service-healthcheck'
import {
  readSubStore,
  createAccount,
  deleteAccount,
  selectAccount,
  renameAccount,
  toggleAccountTemplate,
  addSubscription,
  removeSubscription,
  refreshSubscription,
  renderAccount,
  createTemplate,
  deleteTemplate,
  parseNodeLinks
} from '../core/subscriptions'
import { isRunningAsAdmin } from './elevation'
import { pickBackgroundFile } from '../core/background-picker'
import {
  getCloudStatus,
  registerCloudAccount,
  loginCloudAccount,
  logoutCloudAccount,
  updateCloudAccount,
  deleteCloudAccount,
  changeCloudPassword,
  listCloudSessions,
  revokeCloudSession,
  revokeOtherCloudSessions,
  listCloudLicenses,
  claimCloudLicense,
  updateCloudDevice,
  setCloudEndpoint,
 listCloudGames,
 pingCloudGame,
 getCloudOverview,
  listCloudDiagnostics,
  uploadCloudDiagnostics,
  deleteCloudDiagnosticsRun,
  clearCloudDiagnostics,
  listCloudProfileBackups,
  uploadCloudProfileBackup,
  downloadCloudProfileBackup,
  inspectCloudProfileBackup,
  deleteCloudProfileBackup,
  clearCloudProfileBackups
} from '../core/cloud'
import { getTelemetryStatus, setTelemetryConsent, track, initTelemetry } from '../core/telemetry'
import { checkAppUpdate, getAppUpdateState, installAppUpdate } from '../core/app-updater'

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
  ipcMain.handle(
  'app:patchConfig',
  h(async (patch) => {
    const result = await patchAppConfig(patch as Partial<AppConfig>)
    // Язык, тема и уровень движения меняются на лету: popover трея живёт
    // в главном процессе и должен обновиться сразу, не дожидаясь действия
    // с сервисом. Акцент системных иконок зависит от темы или своего фона.
    if (
      patch &&
      typeof patch === 'object' &&
      ('language' in patch || 'themePreset' in patch || 'background' in patch || 'motionLevel' in patch)
    ) {
      updateTrayMenu()
      if ('themePreset' in patch || 'background' in patch) {
        refreshAppWindowIcons(currentPalette().accent)
      }
    }
    return result
  })
)
  ipcMain.handle('app:version', h(() => app.getVersion()))
ipcMain.handle('appUpdate:getState', h(() => getAppUpdateState()))
ipcMain.handle('appUpdate:check', h((manual) => checkAppUpdate(Boolean(manual))))
ipcMain.handle('appUpdate:install', h(() => installAppUpdate()))
  // Свой фон выбирается только в проводнике: путь руками не вводится.
  ipcMain.handle('background:pickFile', h(() => pickBackgroundFile()))
  ipcMain.handle('license:status', h(() => getLicenseStatus()))
  ipcMain.handle('license:activate', h((key) => activateLicense(String(key ?? ''))))
  ipcMain.handle('license:deactivate', h(() => deactivateLicense()))

  // ---- Utility ---------------------------------------------------------------
  // Масштаб интерфейса через zoomFactor: масштабируется вся раскладка
  // (сетки, отступы, ширина сайдбара), а не только размер шрифта. Базовое
  // значение из настроек умножается на поправку под размер окна.
  ipcMain.handle('app:binaries', h(() => getBinaryStatus()))
  ipcMain.handle('app:setZoom', h((scale) => setBaseUiScale(Number(scale))))
  /** Внешние ссылки открываем только на известные https-хосты: renderer
 * не должен уметь запускать file:, ms-msdt: и прочие обработчики протоколов. */
function openTrustedExternal(raw: unknown): Promise<void> {
 if (typeof raw !== 'string') throw new Error(mt('app.externalBlocked'))
 let url: URL
 try {
 url = new URL(raw)
 } catch {
 throw new Error(mt('app.externalBlocked'))
 }
 const allowedHosts = new Set(['underworld.app', 'underworld-nu.vercel.app', 't.me', 'github.com', 'www.github.com'])
 if (url.protocol !== 'https:' || !allowedHosts.has(url.hostname)) {
 throw new Error(mt('app.externalBlocked'))
 }
 return shell.openExternal(url.href)
}

ipcMain.handle('shell:openExternal', h((url) => openTrustedExternal(url)))
  ipcMain.handle('clipboard:writeText', h((text) => clipboard.writeText(text as string)))

  // ---- TG WS Proxy -----------------------------------------------------------
  ipcMain.handle('tgws:status', h(() => getTgwsStatus()))
  ipcMain.handle('tgws:start', h(() => startTgws()))
  ipcMain.handle('tgws:stop', h(() => stopTgws()))
  ipcMain.handle('tgws:restart', h(() => restartTgws()))
  ipcMain.handle('tgws:getLink', h(() => getTgwsLink()))
  ipcMain.handle('tgws:probePort', h(() => probeTgwsPort()))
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
  // Ручная установка из архива: работает без сети и без GitHub API.
  ipcMain.handle('zapret:installFromFile', h(async () => {
    const options = {
      title: mt('zapret.pickArchive'),
      filters: [{ name: 'Zapret', extensions: ['zip'] }],
      properties: ['openFile' as const]
    }
    const win = BrowserWindow.getFocusedWindow()
    const picked = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    const file = picked.filePaths[0]
    if (picked.canceled || !file) return null
    const result = installZapretBundle(new Uint8Array(await readFile(file)))
    const fromName = path.basename(file).match(/zapret-(?:discord-youtube-)?(.+?)\.zip$/i)?.[1]
    const version = result.installedVersion || fromName
    const cfg = await getAppConfig()
    await patchAppConfig({ zapret: { enabled: cfg.zapret?.enabled ?? false, ...(cfg.zapret ?? {}), installedVersion: version } })
    return { ...result, installedVersion: version }
  }))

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
  ipcMain.handle('warp:test', h(() => testWarpConnection()))
  ipcMain.handle('warp:autoEndpoint', h(() => autoSelectWarpEndpoint()))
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

  // ---- Subscriptions & accounts -----------------------------------------------------------
  ipcMain.handle('subs:getStore', h(() => readSubStore()))
  ipcMain.handle('subs:createAccount', h((name) => createAccount(name as string)))
  ipcMain.handle('subs:deleteAccount', h((id) => deleteAccount(id as string)))
  ipcMain.handle('subs:selectAccount', h((id) => selectAccount(id as string)))
  ipcMain.handle('subs:renameAccount', h((id, name) => renameAccount(id as string, name as string)))
  ipcMain.handle('subs:toggleTemplate', h((accountId, templateId) =>
    toggleAccountTemplate(accountId as string, templateId as string)
  ))
  ipcMain.handle('subs:addSubscription', h((accountId, name, url, links) =>
    addSubscription(
      accountId as string,
      name as string,
      url as string,
      parseNodeLinks((links as string) ?? '').nodes
    )
  ))
  ipcMain.handle('subs:removeSubscription', h((accountId, subId) =>
    removeSubscription(accountId as string, subId as string)
  ))
  ipcMain.handle('subs:refreshSubscription', h((accountId, subId) =>
    refreshSubscription(accountId as string, subId as string)
  ))
  ipcMain.handle('subs:renderAccount', h((accountId) => renderAccount(accountId as string)))
  ipcMain.handle('subs:createTemplate', h((name, description, rules) =>
    createTemplate(name as string, description as string, (rules as string[]) ?? [])
  ))
  ipcMain.handle('subs:deleteTemplate', h((id) => deleteTemplate(id as string)))

  // ---- Cloud accounts ----------------------------------------------------------
  ipcMain.handle('cloud:status', h((force) => getCloudStatus(Boolean(force))))
  ipcMain.handle('cloud:register', h((input) => registerCloudAccount(input as Parameters<typeof registerCloudAccount>[0])))
  ipcMain.handle('cloud:login', h((input) => loginCloudAccount(input as Parameters<typeof loginCloudAccount>[0])))
  ipcMain.handle('cloud:logout', h(() => logoutCloudAccount()))
  ipcMain.handle('cloud:updateProfile', h((name) => updateCloudAccount(name as string)))
  ipcMain.handle('cloud:delete', h((password) => deleteCloudAccount(password as string)))
  ipcMain.handle('cloud:setEndpoint', h((endpoint) => setCloudEndpoint(endpoint as string)))
ipcMain.handle('games:catalog', h(() => listCloudGames()))
ipcMain.handle('games:ping', h((gameId) => pingCloudGame(String(gameId ?? ''))))
// Замер с этого компьютера: без аккаунта и без Pro — адрес уходит только в
// собственный сокет, сервер о нём не узнаёт.
ipcMain.handle('games:pingLocal', h((host, port) => pingHostLocal(String(host ?? ''), Number(port))))
  ipcMain.handle('cloud:changePassword', h((currentPassword, newPassword) => changeCloudPassword(currentPassword as string, newPassword as string)))
  ipcMain.handle('cloud:sessions', h(() => listCloudSessions()))
  ipcMain.handle('cloud:overview', h(() => getCloudOverview()))
  ipcMain.handle('cloud:revokeSession', h((id) => revokeCloudSession(id as string)))
  ipcMain.handle('cloud:revokeOtherSessions', h(() => revokeOtherCloudSessions()))
  ipcMain.handle('cloud:diagnostics', h(() => listCloudDiagnostics()))
  ipcMain.handle('cloud:diagnosticsUpload', h((consent) => uploadCloudDiagnostics(consent)))
  ipcMain.handle('cloud:diagnosticsDelete', h((id) => deleteCloudDiagnosticsRun(id as string)))
  ipcMain.handle('cloud:diagnosticsClear', h(() => clearCloudDiagnostics()))
  ipcMain.handle('cloud:profileBackups', h(() => listCloudProfileBackups()))
  ipcMain.handle('cloud:profileBackupsUpload', h((consent, password) => uploadCloudProfileBackup(consent, password)))
  ipcMain.handle('cloud:profileBackupsDownload', h((id) => downloadCloudProfileBackup(id as string)))
  ipcMain.handle('cloud:profileBackupsInspect', h((id, password) => inspectCloudProfileBackup(id as string, password)))
  ipcMain.handle('cloud:profileBackupsDelete', h((id) => deleteCloudProfileBackup(id as string)))
  ipcMain.handle('cloud:profileBackupsClear', h(() => clearCloudProfileBackups()))
  ipcMain.handle('cloud:licenses', h(() => listCloudLicenses()))
  ipcMain.handle('cloud:claimLicense', h((key) => claimCloudLicense(key as string)))
  ipcMain.handle('cloud:updateDevice', h((licenseId, deviceId, action) => updateCloudDevice(
    licenseId as string,
    Number(deviceId),
    action as 'release' | 'block' | 'unblock'
  )))

  // ---- Anonymous telemetry ------------------------------------------------------
  ipcMain.handle('telemetry:status', h(() => getTelemetryStatus()))
  ipcMain.handle('telemetry:set', h((enabled, version) => setTelemetryConsent(Boolean(enabled), version as string | undefined)))
  ipcMain.handle('telemetry:event', h((name, props) => track(name as string, props as Record<string, unknown> | undefined)))

  // ---- Diagnostics ---------------------------------------------------------------
  ipcMain.handle('diagnostics:run', h(() => runDiagnostics()))
  ipcMain.handle('diagnostics:export', h((report) => exportDiagnosticsReport(report as DiagnosticsReport)))
  ipcMain.handle('diagnostics:history', h(() => listDiagnosticsHistory()))
  ipcMain.handle('diagnostics:historyGet', h((id) => getDiagnosticsHistoryReport(String(id ?? ''))))
  ipcMain.handle('diagnostics:historyClear', h(() => clearDiagnosticsHistory()))

  // ---- Encrypted profile backup (Pro) -------------------------------------------
  ipcMain.handle('backup:create', h((password) => createProfileBackup(password)))
  ipcMain.handle('backup:inspect', h((password) => inspectProfileBackup(password)))
  ipcMain.handle('backup:apply', h((token) => applyProfileBackup(token)))
  ipcMain.handle('backup:cancel', h((token) => cancelProfileBackup(token)))

  // ---- Network tools (бесплатные, без Pro) ---------------------------------------
  ipcMain.handle('net:checkPort', h((host, port) => checkPort(String(host ?? ''), Number(port))))
  ipcMain.handle('net:trace', h((host) => traceRoute(String(host ?? ''))))
  ipcMain.handle('net:dns', h((name, type, server) => dnsLookup(String(name ?? ''), type as Parameters<typeof dnsLookup>[1], String(server ?? ''))))
  ipcMain.handle('net:exit', h(() => getExitInfo()))
  ipcMain.handle('net:interfaces', h(() => listInterfaces()))
  ipcMain.handle('net:speed', h(() => speedTest()))

  // ---- Export / Import -----------------------------------------------------------
  ipcMain.handle('config:export', h(() => exportConfig()))
  ipcMain.handle('config:importInspect', h(() => inspectConfigImport()))
  ipcMain.handle('config:importApply', h((token: unknown) => applyConfigImport(token)))
  ipcMain.handle('config:importCancel', h((token: unknown) => cancelConfigImport(token)))
  ipcMain.handle('logs:export', h(() => exportLogs()))

  // ---- Config snapshots (local restore points) -----------------------------------
  ipcMain.handle('snapshots:list', h(() => listConfigSnapshots()))
  ipcMain.handle('snapshots:create', h((reason) => {
    const allowed = reason === 'before-bulk' ? 'before-bulk' : 'manual'
    return createConfigSnapshot(allowed)
  }))
  ipcMain.handle('snapshots:delete', h((id) => deleteConfigSnapshot(String(id ?? ''))))
  ipcMain.handle('snapshots:restore', h((id) => restoreConfigSnapshot(String(id ?? ''))))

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
    // app.quit(), а не app.exit(): before-quit останавливает сервисы и
    // убивает дочерние процессы, иначе после перезапуска остались бы сироты.
    app.quit()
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

  initTelemetry()
}