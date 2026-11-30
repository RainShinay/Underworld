import { BrowserWindow, ipcMain, screen, type Rectangle } from 'electron'
import { join } from 'path'

export interface TrayMenuService {
  id: 'tgws' | 'zapret' | 'warp'
  label: string
  detail: string
  state: CoreStatusState
}

export interface TrayMenuState {
  accent: string
  accent2: string
  summary: string
  services: TrayMenuService[]
  labels: {
    startAll: string
    stopAll: string
    show: string
    quit: string
  }
}

const WIDTH = 324
const HEIGHT = 370
const DATA_URL = 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Underworld</title>
<style>
  :root {
    --accent: #b8f36b;
    --accent2: #b8f36b;
    --bg: #0b0f11;
    --fg: #edf2ef;
    --muted: #9aa5a0;
    --dim: #6f7975;
    --line: rgba(255, 255, 255, 0.1);
    --wash: rgba(255, 255, 255, 0.045);
  }
  * { box-sizing: border-box; }
  html, body {
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 0;
    overflow: hidden;
    background: transparent;
    color: var(--fg);
    font-family: "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
    user-select: none;
  }
  body { padding: 16px; }
  button {
    font: inherit;
    color: inherit;
    border: 0;
    background: none;
    cursor: pointer;
  }
  .menu {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 292px;
    height: 338px;
    padding: 11px;
    overflow: hidden;
    border: 1px solid color-mix(in srgb, var(--accent) 30%, rgba(255, 255, 255, 0.13));
    border-radius: 15px;
    background:
      radial-gradient(130% 90% at 100% 0%, color-mix(in srgb, var(--accent) 13%, transparent), transparent 56%),
      linear-gradient(165deg, #12181a 0%, #090d0f 62%, #070a0b 100%);
    box-shadow:
      0 24px 60px rgba(0, 0, 0, 0.66),
      0 0 0 1px rgba(0, 0, 0, 0.35),
      inset 0 1px 0 rgba(255, 255, 255, 0.075);
    animation: menu-in 0.16s cubic-bezier(0.2, 0.9, 0.25, 1) both;
  }
  .menu::before {
    content: "";
    position: absolute;
    top: -54px;
    right: -34px;
    width: 150px;
    height: 150px;
    border-radius: 50%;
    background: radial-gradient(circle, color-mix(in srgb, var(--accent) 22%, transparent), transparent 68%);
    filter: blur(12px);
    pointer-events: none;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 1px 2px 9px;
  }
  .mark {
    position: relative;
    display: grid;
    place-items: center;
    width: 33px;
    height: 33px;
    flex: 0 0 auto;
    border: 1.5px solid var(--accent);
    border-radius: 50%;
    box-shadow: 0 0 16px color-mix(in srgb, var(--accent) 32%, transparent), inset 0 0 12px color-mix(in srgb, var(--accent) 9%, transparent);
  }
  .mark::after {
    content: "";
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 9px var(--accent);
  }
  .brand { min-width: 0; flex: 1; }
  .brand strong {
    display: block;
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 0.13em;
    line-height: 1.25;
  }
  .brand small {
    display: block;
    margin-top: 2px;
    color: var(--dim);
    font-size: 8px;
    letter-spacing: 0.14em;
  }
  .count {
    flex: 0 0 auto;
    padding: 3px 7px;
    border: 1px solid color-mix(in srgb, var(--accent) 32%, transparent);
    border-radius: 999px;
    background: color-mix(in srgb, var(--accent) 9%, transparent);
    color: var(--accent);
    font-size: 9px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 2px 8px;
    color: var(--muted);
    font-size: 9.5px;
  }
  .live {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    color: var(--accent);
    font-size: 8.5px;
    letter-spacing: 0.04em;
  }
  .live::before {
    content: "";
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 6px var(--accent);
  }
  .services {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .svc {
    display: flex;
    align-items: center;
    gap: 9px;
    width: 100%;
    min-height: 43px;
    padding: 6px 8px;
    border: 1px solid transparent;
    border-radius: 9px;
    text-align: left;
    transition: background 0.14s ease, border-color 0.14s ease;
  }
  .svc:hover {
    border-color: var(--line);
    background: var(--wash);
  }
  .dot {
    width: 7px;
    height: 7px;
    flex: 0 0 auto;
    border-radius: 50%;
    background: #4d5854;
    box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.025);
    transition: background 0.16s ease, box-shadow 0.16s ease;
  }
  .svc.is-on .dot {
    background: var(--accent);
    box-shadow: 0 0 8px color-mix(in srgb, var(--accent) 65%, transparent);
  }
  .svc.is-busy .dot {
    background: var(--accent2);
    animation: pulse 0.9s ease-in-out infinite;
  }
  .svc.is-error .dot { background: #f27d72; box-shadow: 0 0 8px rgba(242, 125, 114, 0.5); }
  .svc-copy { flex: 1; min-width: 0; }
  .svc-copy strong {
    display: block;
    color: var(--fg);
    font-size: 10.5px;
    font-weight: 600;
    line-height: 1.25;
  }
  .svc-copy small {
    display: block;
    margin-top: 2px;
    overflow: hidden;
    color: var(--dim);
    font-size: 8.5px;
    line-height: 1.25;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .svc.is-on .svc-copy small { color: color-mix(in srgb, var(--accent) 70%, var(--muted)); }
  .switch {
    position: relative;
    width: 29px;
    height: 16px;
    flex: 0 0 auto;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    transition: background 0.16s ease, border-color 0.16s ease;
  }
  .switch::after {
    content: "";
    position: absolute;
    top: 2px;
    left: 2px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #9aa5a0;
    transition: transform 0.18s cubic-bezier(0.2, 0.9, 0.25, 1), background 0.16s ease;
  }
  .svc.is-on .switch {
    border-color: color-mix(in srgb, var(--accent) 52%, transparent);
    background: color-mix(in srgb, var(--accent) 20%, transparent);
  }
  .svc.is-on .switch::after { transform: translateX(13px); background: var(--accent); }
  .bulk {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 5px;
    margin-top: 8px;
  }
  .bulk button {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 29px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--wash);
    color: var(--muted);
    font-size: 9.5px;
    transition: border-color 0.14s ease, background 0.14s ease, color 0.14s ease;
  }
  .bulk button:hover { border-color: var(--line); background: rgba(255, 255, 255, 0.075); color: var(--fg); }
  .bulk button:first-child {
    border-color: color-mix(in srgb, var(--accent) 30%, transparent);
    background: color-mix(in srgb, var(--accent) 9%, transparent);
    color: var(--accent);
  }
  .bulk button:first-child:hover { background: color-mix(in srgb, var(--accent) 15%, transparent); }
  .foot {
    display: flex;
    gap: 5px;
    margin-top: auto;
    padding-top: 8px;
    border-top: 1px solid var(--line);
  }
  .open {
    flex: 1;
    min-height: 31px;
    border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
    border-radius: 8px;
    background: color-mix(in srgb, var(--accent) 12%, transparent);
    color: var(--accent);
    font-size: 10px;
    font-weight: 600;
    transition: background 0.14s ease, border-color 0.14s ease;
  }
  .open:hover { background: color-mix(in srgb, var(--accent) 19%, transparent); border-color: var(--accent); }
  .quit {
    display: grid;
    place-items: center;
    width: 34px;
    min-height: 31px;
    border: 1px solid transparent;
    border-radius: 8px;
    color: var(--dim);
    transition: background 0.14s ease, color 0.14s ease;
  }
  .quit:hover { background: rgba(242, 125, 114, 0.1); color: #f27d72; }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  @keyframes menu-in { from { opacity: 0; transform: translateY(4px) scale(0.985); } to { opacity: 1; transform: none; } }
  @keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
</style>
</head>
<body>
<div class="menu" role="menu" aria-label="Underworld">
  <div class="head">
    <span class="mark"></span>
    <span class="brand"><strong>UNDERWORLD</strong><small>NETWORK CONTROL</small></span>
    <span class="count" data-count>0 / 3</span>
  </div>
  <div class="summary">
    <span data-summary>Network services</span>
    <span class="live">SYSTEM</span>
  </div>
  <div class="services">
    <button type="button" class="svc" data-service="tgws" data-action="toggle-tgws" aria-pressed="false">
      <span class="dot"></span>
      <span class="svc-copy"><strong>TG WS Proxy</strong><small data-detail>…</small></span>
      <span class="switch" aria-hidden="true"></span>
    </button>
    <button type="button" class="svc" data-service="zapret" data-action="toggle-zapret" aria-pressed="false">
      <span class="dot"></span>
      <span class="svc-copy"><strong>Zapret</strong><small data-detail>…</small></span>
      <span class="switch" aria-hidden="true"></span>
    </button>
    <button type="button" class="svc" data-service="warp" data-action="toggle-warp" aria-pressed="false">
      <span class="dot"></span>
      <span class="svc-copy"><strong>WARP</strong><small data-detail>…</small></span>
      <span class="switch" aria-hidden="true"></span>
    </button>
  </div>
  <div class="bulk">
    <button type="button" data-action="start-all" data-start>Start all</button>
    <button type="button" data-action="stop-all" data-stop>Stop all</button>
  </div>
  <div class="foot">
    <button type="button" class="open" data-action="show" data-show>Show window</button>
    <button type="button" class="quit" data-action="quit" data-quit aria-label="Quit">✕</button>
  </div>
</div>
<script>
(() => {
  const ipc = window.electron && window.electron.ipcRenderer;
  const all = (selector) => Array.from(document.querySelectorAll(selector));
  const text = (selector, value) => { for (const node of all(selector)) node.textContent = value; };
  const render = (state) => {
    if (!state) return;
    const root = document.documentElement;
    root.style.setProperty('--accent', state.accent || '#b8f36b');
    root.style.setProperty('--accent2', state.accent2 || state.accent || '#b8f36b');
    const active = (state.services || []).filter((item) => item.state === 'running').length;
    text('[data-count]', active + ' / 3');
    text('[data-summary]', state.summary || 'Underworld');
    text('[data-start]', state.labels && state.labels.startAll ? state.labels.startAll : 'Start all');
    text('[data-stop]', state.labels && state.labels.stopAll ? state.labels.stopAll : 'Stop all');
    text('[data-show]', state.labels && state.labels.show ? state.labels.show : 'Show window');
    const quit = document.querySelector('[data-quit]');
    if (quit) quit.setAttribute('aria-label', state.labels && state.labels.quit ? state.labels.quit : 'Quit');
    for (const service of state.services || []) {
      const row = document.querySelector('[data-service="' + service.id + '"]');
      if (!row) continue;
      const running = service.state === 'running';
      const busy = service.state === 'starting' || service.state === 'stopping';
      const failed = service.state === 'error';
      row.classList.toggle('is-on', running);
      row.classList.toggle('is-busy', busy);
      row.classList.toggle('is-error', failed);
      row.setAttribute('aria-pressed', running ? 'true' : 'false');
      const detail = row.querySelector('[data-detail]');
      if (detail) detail.textContent = service.detail || '';
    }
  };
  if (!ipc) {
    text('[data-summary]', 'IPC unavailable');
    return;
  }
  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    ipc.send('tray-menu:action', target.getAttribute('data-action'));
  });
  document.addEventListener('contextmenu', (event) => event.preventDefault());
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') ipc.send('tray-menu:action', 'close');
  });
  ipc.on('tray-menu:state', (_event, state) => render(state));
  ipc.send('tray-menu:ready');
})();
</script>
</body>
</html>`)
 
let menuWindow: BrowserWindow | null = null
let currentState: TrayMenuState | null = null
let pageReady = false
let pendingShow = false
let initialized = false
let actionHandler: ((action: string) => void) | null = null

function sendState(): void {
  if (!menuWindow || menuWindow.isDestroyed() || !currentState) return
  menuWindow.webContents.send('tray-menu:state', currentState)
}

function present(): void {
  if (!menuWindow || menuWindow.isDestroyed()) return
  pendingShow = false
  sendState()
  menuWindow.show()
  menuWindow.focus()
}

function onReady(event: Electron.IpcMainEvent): void {
  if (!menuWindow || event.sender !== menuWindow.webContents) return
  pageReady = true
  if (pendingShow) present()
}

function onAction(event: Electron.IpcMainEvent, action: unknown): void {
  if (!menuWindow || event.sender !== menuWindow.webContents) return
  if (typeof action !== 'string') return
  actionHandler?.(action)
}

/** Один раз подписываем IPC: окно меню переиспользуется между открытиями. */
export function initTrayMenu(handler: (action: string) => void): void {
  actionHandler = handler
  if (initialized) return
  initialized = true
  ipcMain.on('tray-menu:ready', onReady)
  ipcMain.on('tray-menu:action', onAction)
}

function ensureWindow(): BrowserWindow {
  if (menuWindow && !menuWindow.isDestroyed()) return menuWindow

  pageReady = false
  const win = new BrowserWindow({
    width: WIDTH,
    height: HEIGHT,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  win.setMenuBarVisibility(false)
  win.setAlwaysOnTop(true, 'pop-up-menu')
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.webContents.once('did-finish-load', () => {
    pageReady = true
    if (pendingShow) present()
  })
  win.on('blur', () => {
    if (win.isVisible()) win.hide()
  })
  win.on('closed', () => {
    menuWindow = null
    pageReady = false
    pendingShow = false
  })
  menuWindow = win
  void win.loadURL(DATA_URL)
  return win
}

function placeWindow(win: BrowserWindow, bounds: Rectangle): void {
  const anchor = {
    x: Math.round(bounds.x + bounds.width / 2),
    y: Math.round(bounds.y + bounds.height / 2)
  }
  const area = screen.getDisplayNearestPoint(anchor).workArea
  const above = bounds.y > area.y + area.height / 2
  const x = Math.min(
    Math.max(Math.round(bounds.x + bounds.width / 2 - WIDTH / 2), area.x + 6),
    area.x + area.width - WIDTH - 6
  )
  const y = Math.min(
    Math.max(above ? bounds.y - HEIGHT - 8 : bounds.y + bounds.height + 8, area.y + 6),
    area.y + area.height - HEIGHT - 6
  )
  win.setBounds({ x, y, width: WIDTH, height: HEIGHT }, false)
}

/** Показывает кастомное меню рядом с иконкой трея. */
export function openTrayMenu(bounds: Rectangle, state: TrayMenuState): void {
  currentState = state
  const win = ensureWindow()
  placeWindow(win, bounds)
  if (pageReady) present()
  else pendingShow = true
}

/** Обновляет открытое меню без пересоздания окна. */
export function updateTrayMenuState(state: TrayMenuState): void {
  currentState = state
  if (menuWindow && menuWindow.isVisible()) sendState()
}

export function closeTrayMenu(): void {
  if (!menuWindow || menuWindow.isDestroyed()) return
  menuWindow.hide()
}

export function destroyTrayMenu(): void {
  if (menuWindow && !menuWindow.isDestroyed()) menuWindow.destroy()
  menuWindow = null
  pageReady = false
  pendingShow = false
}
