(() => {
 'use strict'

 const $ = (selector, root = document) => root.querySelector(selector)
 const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector))
 const TOKEN_KEY = 'underworld.account.token'
 const cfg = window.UNDERWORLD_SITE || {}
 const API = String(cfg.apiUrl || (location.port === '8787' ? location.origin : '')).replace(/\/$/, '')

 let token = localStorage.getItem(TOKEN_KEY) || ''
 let overview = null
 let pendingDevice = new URLSearchParams(location.search).get('device') || ''
 let codeTimer = null
 let toastTimer = null

 const FEATURES = [
 ['core', 'Базовые инструменты и WARP', false],
 ['zapret', 'Zapret и Telegram WS', false],
 ['diagnostics-basic', 'Диагностика сети', false],
 ['games-catalog', 'Каталог игр и проверка RTT', false],
 ['warp-auto', 'Автовыбор лучшего WARP-региона', true],
 ['diagnostics-export', 'Экспорт диагностики в JSON', true],
 ['profiles-sync', 'Синхронизация профилей', true],
 ['diagnostics-history', 'Расширенная история проверок', true],
 ['games-route', 'Игровые маршруты и профили', true],
 ['games-ping', 'Приоритетная игровая диагностика', true],
 ['multi-device', 'Несколько устройств на одной подписке', true],
 ['priority-support', 'Приоритетная поддержка', true],
 ['early-access', 'Ранний доступ к новым функциям', true]
 ]
 const FEATURE_LABEL = Object.fromEntries(FEATURES.map(([id, label]) => [id, label]))
 const ORDER_STATUS = {
 new: 'Новый', contacted: 'Связались', paid: 'Оплачен', fulfilled: 'Выдан',
 cancelled: 'Отменён', refunded: 'Возврат'
 }

 function esc(value) {
 return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
 '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
 }[ch]))
 }

 function fmtDate(value) {
 if (!value) return '—'
 const date = new Date(value)
 if (Number.isNaN(date.getTime())) return '—'
 return new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: 'short', year: 'numeric' }).format(date)
 }

 function fmtDateTime(value) {
 if (!value) return '—'
 const date = new Date(value)
 if (Number.isNaN(date.getTime())) return '—'
 return new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date)
 }

 function toast(message) {
 const el = $('#toast')
 el.textContent = message
 el.hidden = false
 clearTimeout(toastTimer)
 toastTimer = setTimeout(() => { el.hidden = true }, 3600)
 }

 function showError(el, message) {
 if (!el) return
 el.textContent = message
 el.hidden = false
 }

 function hide(el) { if (el) el.hidden = true }

 function setBusy(button, busy, text) {
 if (!button) return
 if (busy) {
 button.dataset.label = button.textContent
 button.textContent = text || 'Подождите…'
 button.disabled = true
 } else {
 button.textContent = button.dataset.label || button.textContent
 button.disabled = false
 }
 }

 async function api(path, options = {}) {
 const headers = { ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(options.headers || {}) }
 if (token) headers.authorization = 'Bearer ' + token
 let response
 try {
 response = await fetch(API + path, {
 ...options,
 headers,
 body: options.body === undefined ? undefined : JSON.stringify(options.body)
 })
 } catch {
 throw new Error(API ? 'Не удалось связаться с API. Проверьте соединение.' : 'API не настроен: укажите apiUrl в config.js.')
 }
 let data = null
 try { data = await response.json() } catch {}
 if (!response.ok) {
 if (response.status === 401 && token) {
 clearToken()
 }
 const error = new Error(data?.error?.message || 'Запрос не выполнен (' + response.status + ')')
 error.code = data?.error?.code
 error.status = response.status
 throw error
 }
 return data
 }

 function saveToken(value) {
 token = value || ''
 if (token) localStorage.setItem(TOKEN_KEY, token)
 else localStorage.removeItem(TOKEN_KEY)
 }

 function clearToken() {
 token = ''
 localStorage.removeItem(TOKEN_KEY)
 overview = null
 showAuth()
 }

 function showAuth() {
 $('#appView').hidden = true
 $('#authView').hidden = false
 if (pendingDevice) {
 $('#deviceNotice').hidden = false
 $('#deviceNoticeCode').textContent = pendingDevice
 $('#approveCode').value = pendingDevice
 }
 }

 function showApp() {
 $('#authView').hidden = true
 $('#appView').hidden = false
 }

 async function checkApi() {
 const hint = $('#apiHint')
 const status = $('#apiStatus')
 const card = status?.closest('.signal-card')
 const setState = (label, text, ok) => {
 if (status) status.textContent = label
 if (hint) hint.textContent = text
 if (card) card.classList.toggle('is-off', !ok)
 }
 if (!API) {
 setState('API не настроен', 'Укажите apiUrl в config.js', false)
 return
 }
 try {
 const response = await fetch(API + '/api/health', { headers: { accept: 'application/json' } })
 const data = await response.json()
 if (!response.ok || !data.ok) {
 setState('API отвечает ошибкой', 'HTTP ' + response.status, false)
 return
 }
 setState('Сервер на связи', 'API v' + data.version + ' · ' + API.replace(/^https?:\/\//, ''), true)
 } catch {
 setState('Сервер недоступен', 'Проверьте адрес и соединение', false)
 }
}

async function boot() {
 $('#year').textContent = new Date().getFullYear()
 if (pendingDevice) {
 $('#deviceNotice').hidden = false
 $('#deviceNoticeCode').textContent = pendingDevice
 $('#approveCode').value = pendingDevice
 }
 checkApi()
 if (!token) {
 showAuth()
 return
 }
 try {
 await loadOverview()
 showApp()
 if (pendingDevice) await approveDevice(pendingDevice, true)
 } catch (error) {
 if (error.status === 401) showAuth()
 else {
 showAuth()
 showError($('#authError'), error.message)
 }
 }
 }

 async function loadOverview() {
 const data = await api('/api/account/overview')
 overview = data
 renderOverview(data)
 }

 function renderOverview(data) {
 const account = data.account || {}
 const subscription = account.subscription || {}
 const isPro = subscription.status === 'active'
 $('#helloLine').textContent = (account.name ? account.name + ' · ' : '') + (account.email || '')
 $('#planBadge').textContent = isPro ? 'PRO' : 'FREE'
 $('#planBadge').classList.toggle('active', isPro)
 $('#planSource').textContent = subscription.source === 'trial' ? 'пробный Pro' : isPro ? 'подписка активна' : 'базовый доступ'
 $('#planTitle').textContent = isPro ? 'Underworld Pro' : 'Underworld Free'
 $('#planDescription').textContent = isPro
 ? 'Полный набор функций: автоматизация, игровые маршруты и расширенная диагностика.'
 : 'Бесплатная база без ограничения по времени. Pro открывает автоматизацию и игровые маршруты.'
 $('#planExpiry').textContent = subscription.expiresAt ? fmtDate(subscription.expiresAt) : 'бессрочно'
 $('#planSeats').textContent = String(subscription.seats || 1) + ' устр.'
 $('#buyBtn').textContent = isPro ? 'Продлить Pro' : 'Оформить Pro'
 $('#buyBtn').href = '/buy.html'
 $('#manageBtn').href = cfg.telegramUrl || 'https://t.me/EbbAniYLeim'
 $('#trialBtn').hidden = !account.trialAvailable
 $('#trialBtn').disabled = !account.trialAvailable

 const unlocked = new Set(account.features || [])
 const featureList = $('#featureList')
 featureList.innerHTML = FEATURES.map(([id, label, pro]) => {
 const active = unlocked.has(id)
 return '<li class="' + (active ? '' : 'locked') + '">' +
 (active ? esc(label) : '<span>' + esc(label) + '</span><span class="muted-small" style="margin-left:auto">PRO</span>') +
 '</li>'
 }).join('')
 $('#featureCount').textContent = String(unlocked.size) + ' доступно'

 $('#telemetryToggle').checked = Boolean(account.telemetryOptIn)
 $('#telemetryLabel').textContent = account.telemetryOptIn ? 'Включена' : 'Выключена'

 renderLicenses(data.licenses || [])
 renderSessions(data.sessions || [])
 renderOrders(data.orders || [])
 }

 function renderLicenses(licenses) {
 $('#licenseCount').textContent = String(licenses.length)
 const list = $('#licenseList')
 if (!licenses.length) {
 list.innerHTML = '<div class="empty">Пока нет ключей. Купите Pro или привяжите существующий ключ ниже.</div>'
 return
 }
 list.innerHTML = licenses.map((license) => {
 const devices = (license.devices || []).filter((device) => device.active)
 const deviceRows = (license.devices || []).map((device) => {
 const active = Boolean(device.active)
 return '<div class="device-row"><b>' + esc(device.label) + '</b>' +
 '<span>' + (active ? 'активно · ' + fmtDateTime(device.lastSeenAt) : 'освобождено') + '</span>' +
 (active ? '<button class="mini-action" type="button" data-release="' + esc(license.id) + ':' + esc(device.id) + '">освободить</button>' : '') +
 '</div>'
 }).join('')
 return '<div class="license-item">' +
 '<div class="license-head"><span class="license-key">' + esc(license.prefix || 'UW') + '···' + esc(license.last4 || '') + '</span>' +
 '<span class="pill ' + (license.status === 'active' ? 'active' : '') + '">' + esc(license.status) + '</span></div>' +
 '<div class="license-meta">' + esc(license.termDays) + ' дней · до ' + fmtDate(license.expiresAt) +
 ' · устройства ' + devices.length + '/' + esc(license.maxActivations) + '</div>' +
 (deviceRows ? '<div style="margin-top:8px">' + deviceRows + '</div>' : '') +
 '</div>'
 }).join('')
}

function renderSessions(sessions) {
 $('#sessionCount').textContent = String(sessions.length)
 const list = $('#sessionList')
 if (!sessions.length) {
 list.innerHTML = '<div class="empty">Активных сессий нет.</div>'
 return
 }
 list.innerHTML = sessions.map((session) => {
 const current = Boolean(session.current)
 return '<div class="session-item">' +
 '<div class="session-head"><b>' + esc(session.label || 'Браузер') + (current ? ' · это устройство' : '') + '</b>' +
 (current ? '<span class="pill active">СЕЙЧАС</span>' : '<button class="mini-action" type="button" data-revoke-session="' + esc(session.id) + '">завершить</button>') +
 '</div>' +
 '<div class="session-meta">вход ' + fmtDateTime(session.createdAt) + ' · активность ' + fmtDateTime(session.lastSeenAt) + '</div>' +
 '</div>'
 }).join('')
}

function renderOrders(orders) {
 const list = $('#orderList')
 if (!orders.length) {
 list.innerHTML = '<div class="empty">Пока нет заказов. Подписку можно оформить на странице Pro.</div>'
 return
 }
 list.innerHTML = orders.map((order) => {
 const amount = order.amountRub ? new Intl.NumberFormat('ru-RU').format(order.amountRub) + ' ₽' : '—'
 return '<div class="order-item"><div class="order-main"><b>' + esc(order.productName || order.id) + '</b>' +
 '<span>' + fmtDate(order.createdAt) + ' · ' + amount + '</span></div>' +
 '<span class="order-status ' + esc(order.status) + '">' + esc(ORDER_STATUS[order.status] || order.status) + '</span></div>'
 }).join('')
}

async function submitEmailCode(event) {
 event.preventDefault()
 hide($('#authError'))
 hide($('#authOk'))
 const email = $('#codeEmail').value.trim()
 const code = $('#loginCode').value.replace(/\D/g, '')
 if (!email) return showError($('#authError'), 'Укажите e-mail.')
 if (code.length !== 6) return showError($('#authError'), 'Введите 6 цифр из письма.')
 setBusy($('#codeStep button[type="submit"]'), true, 'Входим…')
 try {
 const data = await api('/api/auth/email/verify', { method: 'POST', body: { email, code } })
 await finishAuth(data)
 } catch (error) {
 showError($('#authError'), error.code === 'INVALID_CODE' ? 'Код не подошёл или истёк. Запросите новый.' : error.message)
 } finally {
 setBusy($('#codeStep button[type="submit"]'), false)
 }
}

async function sendCode() {
 hide($('#authError'))
 hide($('#authOk'))
 const email = $('#codeEmail').value.trim()
 if (!email) return showError($('#authError'), 'Сначала укажите e-mail.')
 const button = $('#sendCodeBtn')
 setBusy(button, true, 'Отправляем…')
 try {
 const data = await api('/api/auth/email/start', { method: 'POST', body: { email } })
 $('#codeStep').hidden = false
 $('#loginCode').focus()
 if (data.devCode) {
 showError($('#authOk'), 'Тестовый режим: код ' + data.devCode)
 }
 if (data.delivery === 'email') toast('Код отправлен на ' + email)
 else toast('Почтовый провайдер не настроен — используйте пароль')
 } catch (error) {
 showError($('#authError'), error.code === 'EMAIL_NOT_CONFIGURED'
 ? 'Отправка писем ещё не настроена. Войдите по паролю или напишите в поддержку.'
 : error.message)
 } finally {
 setBusy(button, false)
 }
}

async function submitPassword(event) {
 event.preventDefault()
 hide($('#authError'))
 hide($('#authOk'))
 const email = $('#loginEmail').value.trim()
 const password = $('#loginPassword').value
 if (!email || !password) return showError($('#authError'), 'Заполните e-mail и пароль.')
 const button = $('#passwordForm button[type="submit"]')
 setBusy(button, true, 'Входим…')
 try {
 const data = await api('/api/auth/login', { method: 'POST', body: { email, password } })
 await finishAuth(data)
 } catch (error) {
 showError($('#authError'), error.code === 'INVALID_CREDENTIALS' ? 'Неверный e-mail или пароль.' : error.message)
 } finally {
 setBusy(button, false)
 }
}

async function submitRegister(event) {
 event.preventDefault()
 hide($('#authError'))
 hide($('#authOk'))
 const email = $('#registerEmail').value.trim()
 const password = $('#registerPassword').value
 const name = $('#registerName').value.trim()
 if (!email || password.length < 10) return showError($('#authError'), 'Нужен e-mail и пароль не короче 10 символов.')
 if (!$('#registerTerms').checked) return showError($('#authError'), 'Нужно принять условия.')
 const button = $('#registerForm button[type="submit"]')
 setBusy(button, true, 'Создаём…')
 try {
 const data = await api('/api/auth/register', {
 method: 'POST',
 body: { email, password, name, acceptTerms: true }
 })
 await finishAuth(data)
 } catch (error) {
 showError($('#authError'), error.code === 'EMAIL_TAKEN' ? 'Аккаунт с таким e-mail уже есть.' : error.message)
 } finally {
 setBusy(button, false)
 }
}

async function finishAuth(data) {
 if (!data?.token) throw new Error('Сервер не выдал сессию.')
 saveToken(data.token)
 if (pendingDevice) {
 await approveDevice(pendingDevice, true)
 pendingDevice = ''
 history.replaceState({}, '', '/account')
 }
 await loadOverview()
 showApp()
 toast('Вы вошли в Underworld ID')
}

async function approveDevice(code, quiet = false) {
 const value = String(code || '').trim().toUpperCase()
 if (!/^[A-Z0-9-]{8,9}$/.test(value)) {
 if (!quiet) showError($('#approveMessage'), 'Код должен быть в формате ABCD-EFGH.')
 return
 }
 const message = $('#approveMessage')
 if (!quiet) hide(message)
 try {
 await api('/api/auth/device/approve', { method: 'POST', body: { userCode: value } })
 if (message) {
 message.textContent = 'Устройство подтверждено. Вернитесь в приложение — вход завершится автоматически.'
 message.hidden = false
 message.classList.remove('error')
 }
 if (!quiet) toast('Устройство подтверждено')
 } catch (error) {
 if (message) {
 message.textContent = error.code === 'DEVICE_NOT_FOUND' || error.code === 'DEVICE_EXPIRED'
 ? 'Код не найден или уже истёк. Запросите новый в приложении.'
 : error.message
 message.hidden = false
 message.classList.add('error')
 }
 }
}

async function refresh() {
 const button = $('#refreshBtn')
 setBusy(button, true, 'Обновляем…')
 try {
 await loadOverview()
 toast('Данные обновлены')
 } catch (error) {
 showError($('#globalError'), error.message)
 } finally {
 setBusy(button, false)
 }
}

async function claimLicense(event) {
 event.preventDefault()
 const key = $('#claimKey').value.trim()
 const message = $('#claimMessage')
 hide(message)
 if (!key) return showError(message, 'Вставьте ключ.')
 const button = $('#claimForm button')
 setBusy(button, true, 'Привязываем…')
 try {
 await api('/api/account/licenses/claim', { method: 'POST', body: { key } })
 $('#claimKey').value = ''
 message.className = 'form-message ok'
 message.textContent = 'Ключ привязан к аккаунту.'
 message.hidden = false
 await loadOverview()
 } catch (error) {
 message.className = 'form-message error'
 message.textContent = error.message
 message.hidden = false
 } finally {
 setBusy(button, false)
 }
}

async function releaseDevice(licenseId, deviceId, button) {
 if (!confirm('Освободить это устройство? Слот активации станет доступен.')) return
 button.disabled = true
 try {
 await api('/api/account/licenses/' + encodeURIComponent(licenseId) + '/devices/' + encodeURIComponent(deviceId), { method: 'DELETE' })
 await loadOverview()
 toast('Устройство освобождено')
 } catch (error) {
 toast(error.message)
 } finally {
 button.disabled = false
 }
}

async function revokeSession(id, button) {
 if (!confirm('Завершить эту сессию?')) return
 button.disabled = true
 try {
 await api('/api/auth/sessions/' + encodeURIComponent(id), { method: 'DELETE' })
 await loadOverview()
 toast('Сессия завершена')
 } catch (error) {
 toast(error.message)
 } finally {
 button.disabled = false
 }
}

async function revokeOthers() {
 if (!confirm('Завершить все сессии, кроме текущей?')) return
 try {
 await api('/api/auth/sessions', { method: 'DELETE' })
 await loadOverview()
 toast('Остальные сессии завершены')
 } catch (error) {
 toast(error.message)
 }
}

async function deleteAccount(event) {
 event.preventDefault()
 const input = $('#deletePassword')
 const message = $('#deleteMessage')
 const password = input.value
 hide(message)
 if (password.length < 10) return showError(message, 'Введите пароль аккаунта (не менее 10 символов).')
 if (!confirm('Удалить аккаунт и все сессии? Это действие нельзя отменить.')) return
 const button = $('#deleteForm button[type="submit"]')
 setBusy(button, true, 'Удаляем…')
 try {
 await api('/api/auth/account', { method: 'DELETE', body: { password } })
 saveToken('')
 overview = null
 input.value = ''
 showAuth()
 toast('Аккаунт удалён')
 } catch (error) {
 showError(message, error.code === 'INVALID_CREDENTIALS' ? 'Пароль не подошёл.' : error.message)
 } finally {
 setBusy(button, false)
 }
}

async function togglePrivacy(event) {
 const input = event.currentTarget
 const label = $('#telemetryLabel')
 input.disabled = true
 try {
 const data = await api('/api/account/privacy', { method: 'PATCH', body: { telemetry: input.checked } })
 overview.account = data.account
 label.textContent = data.account.telemetryOptIn ? 'Включена' : 'Выключена'
 toast(data.account.telemetryOptIn ? 'Анонимная диагностика включена' : 'Анонимная диагностика выключена')
 } catch (error) {
 input.checked = !input.checked
 toast(error.message)
 } finally {
 input.disabled = false
 }
}

async function startTrial() {
 const button = $('#trialBtn')
 setBusy(button, true, 'Активируем…')
 try {
 const data = await api('/api/account/trial', { method: 'POST' })
 overview.account = data.account
 await loadOverview()
 toast('Pro активирован на 7 дней')
 } catch (error) {
 toast(error.code === 'TRIAL_USED' ? 'Пробный период уже использован.' : error.message)
 } finally {
 setBusy(button, false)
 }
}

function switchAuthTab(tab) {
 $$('.auth-tab').forEach((button) => {
 const active = button.dataset.authTab === tab
 button.classList.toggle('is-active', active)
 button.setAttribute('aria-selected', String(active))
 })
 $('#codeForm').hidden = tab !== 'code'
 $('#passwordForm').hidden = tab !== 'password'
 hide($('#authError'))
}

function bind() {
 $$('.auth-tab').forEach((button) => button.addEventListener('click', () => switchAuthTab(button.dataset.authTab)))
 $('#sendCodeBtn').addEventListener('click', sendCode)
 $('#resendCodeBtn').addEventListener('click', sendCode)
 $('#codeForm').addEventListener('submit', submitEmailCode)
 $('#passwordForm').addEventListener('submit', submitPassword)
 $('#registerForm').addEventListener('submit', submitRegister)
 $('#refreshBtn').addEventListener('click', refresh)
 $('#logoutBtn').addEventListener('click', () => {
 saveToken('')
 overview = null
 showAuth()
 toast('Вы вышли')
 })
 $('#claimForm').addEventListener('submit', claimLicense)
 $('#revokeOthersBtn').addEventListener('click', revokeOthers)
 $('#telemetryToggle').addEventListener('change', togglePrivacy)
 $('#trialBtn').addEventListener('click', startTrial)
 $('#deleteForm').addEventListener('submit', deleteAccount)
 $('#approveForm').addEventListener('submit', (event) => {
 event.preventDefault()
 approveDevice($('#approveCode').value)
 })

 $('#licenseList').addEventListener('click', (event) => {
 const button = event.target.closest('[data-release]')
 if (!button) return
 const [licenseId, deviceId] = button.dataset.release.split(':')
 releaseDevice(licenseId, deviceId, button)
 })
 $('#sessionList').addEventListener('click', (event) => {
 const button = event.target.closest('[data-revoke-session]')
 if (!button) return
 revokeSession(button.dataset.revokeSession, button)
 })
}

bind()
boot()
})();