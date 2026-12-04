import { randomBytes } from 'crypto'
import { existsSync, readFileSync, writeFileSync, mkdirSync, renameSync } from 'fs'
import { join } from 'path'
import yaml from 'js-yaml'
import { dataDir } from '../utils/dirs'
import { mt, type MainKey } from '../utils/i18n'

/** Скачивать разрешаем только обычные HTTP(S)-подписки: file:, data:
 * javascript: и прочие схемы не должны попадать в сетевой слой. */
function isHttpSubscriptionUrl(raw: string): boolean {
 try {
 const url = new URL(raw)
 return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname) && !url.username && !url.password
 } catch {
 return false
 }
}

const MAX_SUBSCRIPTION_BYTES = 4 * 1024 * 1024

async function readSubscriptionText(response: Response): Promise<string> {
 const declared = Number(response.headers.get('content-length') ?? 0)
 if (Number.isFinite(declared) && declared > MAX_SUBSCRIPTION_BYTES) {
 await response.body?.cancel()
 throw new Error(mt('subs.errTooLarge'))
 }
 if (!response.body) return ""
 const reader = response.body.getReader()
 const chunks: Uint8Array[] = []
 let total = 0
 for (;;) {
 const { done, value } = await reader.read()
 if (done) break
 if (!value) continue
 total += value.byteLength
 if (total > MAX_SUBSCRIPTION_BYTES) {
 await reader.cancel()
 throw new Error(mt('subs.errTooLarge'))
 }
 chunks.push(value)
 }
 const merged = new Uint8Array(total)
 let offset = 0
 for (const chunk of chunks) {
 merged.set(chunk, offset)
 offset += chunk.byteLength
 }
 return new TextDecoder().decode(merged)
}


/**
 * Встроенные шаблоны подписок.
 *
 * Формат правил — как в Clash/Mihomo: `ТИП,значение,группа`. Шаблон
 * превращается в готовый YAML-конфиг, который понимают Clash Verge,
 * Mihomo, FlClash и другие клиенты.
 */
export const BUILTIN_TEMPLATES: SubTemplate[] = [
  {
    id: 'tpl-global',
    name: 'Глобальный',
    description: 'Весь трафик через прокси',
    proxyGroup: 'PROXY',
    rules: ['MATCH,PROXY'],
    builtin: true
  },
  {
    id: 'tpl-rule',
    name: 'Правила (RU-фильтр)',
    description: 'Российские сервисы напрямую, остальное через прокси',
    proxyGroup: 'PROXY',
    rules: [
      'GEOIP,RU,DIRECT',
      'GEOSITE,category-ru,DIRECT',
      'DOMAIN-SUFFIX,ru,DIRECT',
      'DOMAIN-SUFFIX,su,DIRECT',
      'DOMAIN-SUFFIX,рф,DIRECT',
      'MATCH,PROXY'
    ],
    builtin: true
  },
  {
    id: 'tpl-streaming',
    name: 'Стриминг',
    description: 'YouTube, Netflix, Spotify, Twitch и подобные — через прокси',
    proxyGroup: 'MEDIA',
    rules: [
      'DOMAIN-SUFFIX,youtube.com,MEDIA',
      'DOMAIN-SUFFIX,youtu.be,MEDIA',
      'DOMAIN-SUFFIX,googlevideo.com,MEDIA',
      'DOMAIN-SUFFIX,netflix.com,MEDIA',
      'DOMAIN-SUFFIX,spotify.com,MEDIA',
      'DOMAIN-SUFFIX,twitch.tv,MEDIA',
      'DOMAIN-SUFFIX,discord.com,MEDIA',
      'MATCH,PROXY'
    ],
    builtin: true
  },
  {
    id: 'tpl-gaming',
    name: 'Игры',
    description: 'Игровые серверы и лаунчеры через прокси',
    proxyGroup: 'GAMES',
    rules: [
      'DOMAIN-SUFFIX,steampowered.com,GAMES',
      'DOMAIN-SUFFIX,steamcommunity.com,GAMES',
      'DOMAIN-SUFFIX,epicgames.com,GAMES',
      'DOMAIN-SUFFIX,riotgames.com,GAMES',
      'DOMAIN-SUFFIX,battle.net,GAMES',
      'MATCH,DIRECT'
    ],
    builtin: true
  },
  {
    id: 'tpl-datacenter',
    name: 'Центры обработки данных',
    description: 'Трафик к облакам и CDN через прокси',
    proxyGroup: 'PROXY',
    rules: [
      'DOMAIN-SUFFIX,cloudflare.com,PROXY',
      'DOMAIN-SUFFIX,amazonaws.com,PROXY',
      'DOMAIN-SUFFIX,googleapis.com,PROXY',
      'DOMAIN-SUFFIX,digitalocean.com,PROXY',
      'DOMAIN-SUFFIX,githubusercontent.com,PROXY',
      'MATCH,DIRECT'
    ],
    builtin: true
  }
]

const TEMPLATE_KEYS: Record<string, { name: MainKey; desc: MainKey }> = {
  'tpl-global': { name: 'tpl.global.name', desc: 'tpl.global.desc' },
  'tpl-rule': { name: 'tpl.rule.name', desc: 'tpl.rule.desc' },
  'tpl-streaming': { name: 'tpl.streaming.name', desc: 'tpl.streaming.desc' },
  'tpl-gaming': { name: 'tpl.gaming.name', desc: 'tpl.gaming.desc' },
  'tpl-datacenter': { name: 'tpl.datacenter.name', desc: 'tpl.datacenter.desc' }
}

/** Встроенные шаблоны с названиями на языке интерфейса. */
function builtinTemplates(): SubTemplate[] {
  return BUILTIN_TEMPLATES.map((tpl) => {
    const keys = TEMPLATE_KEYS[tpl.id]
    if (!keys) return { ...tpl }
    return { ...tpl, name: mt(keys.name), description: mt(keys.desc) }
  })
}

/** Путь файла с аккаунтами, шаблонами и подписками. */
function subStorePath(): string {
  return join(dataDir(), 'subscriptions.json')
}

/** Создаёт пустое хранилище с встроенными шаблонами. */
function emptySubStore(): SubStore {
  return {
    accounts: [
      {
        id: 'acc-default',
        name: mt('subs.defaultAccount'),
        subscriptions: [],
        templateIds: ['tpl-rule'],
        createdAt: new Date().toISOString(),
        active: true
      }
    ],
    templates: builtinTemplates(),
    library: []
  }
}

/** Генерирует короткий уникальный идентификатор. */
export function newId(prefix: string): string {
  return `${prefix}-${randomBytes(5).toString('hex')}`
}

/** Читает хранилище подписок, создавая его при первом обращении. */
export function readSubStore(): SubStore {
  const file = subStorePath()
  if (!existsSync(file)) {
    const fresh = emptySubStore()
    writeSubStore(fresh)
    return fresh
  }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<SubStore>
    const store: SubStore = {
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
      templates:
        Array.isArray(parsed.templates) && parsed.templates.length
          ? parsed.templates
          : builtinTemplates(),
      library: Array.isArray(parsed.library) ? parsed.library : []
    }
    // Встроенные шаблоны всегда доступны: если пользователь удалил их,
    // возвращаем обратно, чтобы конфиг всегда можно было собрать.
    for (const tpl of builtinTemplates()) {
      if (!store.templates.some((t) => t.id === tpl.id)) {
        store.templates.push({ ...tpl })
      }
    }
    // Названия встроенных шаблонов тоже подтягиваем к текущему языку:
    // они не редактируются и в интерфейсе подменяются по id.
    let templatesRenamed = false
    for (const tpl of store.templates) {
      const keys = TEMPLATE_KEYS[tpl.id]
      if (!keys) continue
      const name = mt(keys.name)
      const description = mt(keys.desc)
      if (tpl.name !== name || tpl.description !== description) {
        tpl.name = name
        tpl.description = description
        templatesRenamed = true
      }
    }
    if (templatesRenamed) writeSubStore(store)
    if (!store.accounts.length) {
      store.accounts = emptySubStore().accounts
    }
    // Аккаунт по умолчанию создавался с русским именем: при смене языка
    // переименовываем его один раз, чтобы в интерфейсе не оставалось
    // чужой локали. Пользовательские имена не трогаем.
    const defaultName = mt('subs.defaultAccount')
    const defaultNames = ['Основной', 'Main', 'Default', '默认']
    let renamed = false
    for (const acc of store.accounts) {
      if (acc.id === 'acc-default' && defaultNames.includes(acc.name) && acc.name !== defaultName) {
        acc.name = defaultName
        renamed = true
      }
    }
    if (renamed) writeSubStore(store)
    if (!store.accounts.some((a) => a.active)) {
      store.accounts[0].active = true
    }
    return store
  } catch {
    return emptySubStore()
  }
}

/**
 * Сохраняет хранилище подписок атомарно: сначала во временный файл,
 * затем переименование. Так внезапное закрытие не оставит битый JSON.
 */
export function writeSubStore(store: SubStore): void {
  const file = subStorePath()
  mkdirSync(dataDir(), { recursive: true })
  const tmp = `${file}.${randomBytes(4).toString('hex')}.tmp`
  writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8')
  renameSync(tmp, file)
}

/**
 * Разбирает список ссылок вида `vless://…`, `vmess://…` и т.п.
 *
 * Поддерживаются: vless, vmess, trojan, ss, hysteria2, tuic.
 * Возвращает готовые ноды и предупреждения для нераспознанных строк.
 */
export function parseNodeLinks(input: string): { nodes: SubNode[]; warnings: string[] } {
  const nodes: SubNode[] = []
  const warnings: string[] = []

  for (const raw of input.split(/[\r\n]+/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue

    const scheme = line.slice(0, line.indexOf('://')).toLowerCase()
    if (!scheme) {
      warnings.push(mt('subs.errNoScheme', { line: line.slice(0, 40) }))
      continue
    }

    const supported: SubNodeType[] = [
      'vless',
      'vmess',
      'trojan',
      'ss',
      'hysteria2',
      'tuic',
      'wireguard',
      'http',
      'socks5'
    ]
    if (!supported.includes(scheme as SubNodeType)) {
      warnings.push(mt('subs.errProtocol', { scheme }))
      continue
    }

    nodes.push({
      id: newId('node'),
      name: `node-${nodes.length + 1}`,
      type: scheme as SubNodeType,
      url: line
    })
  }

  return { nodes, warnings }
}

/**
 * Подписка часто приходит одним файлом со ссылками. Пытаемся разобрать
 * её как base64-список ссылок; если не вышло — считаем, что это YAML
 * Clash и оставляем URL провайдера как есть.
 */
export function decodeSubscriptionBody(body: string): {
  nodes: SubNode[]
  warnings: string[]
} {
  const trimmed = body.trim()

  // YAML-конфиг Clash — используем провайдер напрямую.
  if (trimmed.startsWith('proxies:') || trimmed.startsWith('proxy-providers:')) {
    return {
      nodes: [],
      warnings: [mt('subs.errClash')]
    }
  }

  // Обычный список ссылок.
  if (/^[a-z0-9+]+:\/\//im.test(trimmed)) {
    return parseNodeLinks(trimmed)
  }

  // Иначе пробуем base64 (часто с переводами строк внутри).
  try {
    const compact = trimmed.replace(/\s+/g, '')
    const decoded = Buffer.from(compact, 'base64').toString('utf8')
    if (/^[a-z0-9+]+:\/\//im.test(decoded)) {
      return parseNodeLinks(decoded)
    }
  } catch {
    /* не base64 — падаем ниже */
  }

  return { nodes: [], warnings: [mt('subs.errFormat')] }
}

/**
 * Преобразует исходную ссылку в объект прокси формата Clash.
 *
 * Поддерживаются ss, trojan, vless и hysteria2 — самые массовые.
 * Остальные протоколы отдаём через `proxy-providers`, поэтому здесь
 * они возвращают null, а пользователь увидит предупреждение.
 */
function nodeToProxy(node: SubNode): Record<string, unknown> | null {
  try {
    const u = new URL(node.url)

    switch (node.type) {
      case 'ss': {
        // ss://base64(method:pass)@host:port#name
        const body = u.username ? `${u.username}:${u.password}` : u.hostname
        const raw = Buffer.from(body, 'base64').toString('utf8')
        const [method, password] = raw.split(':')
        if (!method || !password) return null
        return {
          name: node.name,
          type: 'ss',
          server: u.hostname,
          port: Number(u.port),
          cipher: method,
          password
        }
      }
      case 'trojan': {
        return {
          name: node.name,
          type: 'trojan',
          server: u.hostname,
          port: Number(u.port),
          password: u.username,
          sni: u.searchParams.get('sni') ?? u.hostname,
          'skip-cert-verify': u.searchParams.get('allowInsecure') === '1'
        }
      }
      case 'vless': {
        return {
          name: node.name,
          type: 'vless',
          server: u.hostname,
          port: Number(u.port),
          uuid: u.username,
          udp: true,
          tls:
            u.searchParams.get('security') === 'tls' ||
            u.searchParams.get('security') === 'reality',
          servername: u.searchParams.get('sni') ?? u.hostname,
          flow: u.searchParams.get('flow') ?? undefined,
          'reality-opts': u.searchParams.get('pbk')
            ? {
                'public-key': u.searchParams.get('pbk') ?? '',
                'short-id': u.searchParams.get('sid') ?? ''
              }
            : undefined
        }
      }
      case 'hysteria2': {
        return {
          name: node.name,
          type: 'hysteria2',
          server: u.hostname,
          port: Number(u.port),
          password: u.username,
          sni: u.searchParams.get('sni') ?? u.hostname,
          obfs: u.searchParams.get('obfs') ?? undefined
        }
      }
      default:
        return null
    }
  } catch {
    return null
  }
}

/** Имя группы для ключа провайдера. */
function subNameFor(providerKey: string, subscriptions: SubSubscription[]): string {
  const id = providerKey.replace(/^sub-/, '')
  return subscriptions.find((s) => s.id === id)?.name ?? providerKey
}

/**
 * Собирает готовый YAML-конфиг Mihomo из шаблона и набора подписок.
 *
 * Правила шаблона попадают в блок `rules`, а группы провайдеров — в
 * `proxy-groups`. Сами ноды кладутся в `proxies`, если это не удалось
 * разобрать (тогда подписчик использует proxy-provider).
 */
export function renderTemplate(
  template: SubTemplate,
  subscriptions: SubSubscription[]
): SubRenderResult {
  const warnings: string[] = []
  const proxies: Record<string, unknown>[] = []
  const providers: Record<string, unknown> = {}
  const groups: Record<string, unknown>[] = []

  for (const sub of subscriptions) {
    if (sub.url) {
      const key = `sub-${sub.id}`
      providers[key] = {
        type: 'http',
        url: sub.url,
        path: `./providers/${key}.yaml`,
        interval: 3600,
        'health-check': {
          enable: true,
          url: 'https://www.gstatic.com/generate_204',
          interval: 300
        }
      }
      groups.push({
        type: 'select',
        name: sub.name,
        use: [key]
      })
    }

    for (const node of sub.nodes) {
      const parsed = nodeToProxy(node)
      if (parsed) proxies.push(parsed)
      else warnings.push(mt('subs.errNode', { name: node.name, type: node.type }))
    }
  }

  const useProviders = Object.keys(providers).length > 0
  const providerNames = Object.keys(providers).map((k) => subNameFor(k, subscriptions))
  const proxyNames = proxies.map((p) => p.name as string)

  groups.unshift({
    type: 'select',
    name: template.proxyGroup,
    proxies:
      proxyNames.length > 0
        ? ['AUTO', 'DIRECT', ...proxyNames]
        : providerNames.length > 0
          ? ['AUTO', 'DIRECT', ...providerNames]
          : ['DIRECT']
  })
  groups.unshift({
    type: 'url-test',
    name: 'AUTO',
    proxies: proxyNames.length > 0 ? proxyNames : providerNames.length > 0 ? providerNames : ['DIRECT'],
    url: 'https://www.gstatic.com/generate_204',
    interval: 300,
    tolerance: 50
  })

  const config: Record<string, unknown> = {
    'mixed-port': 7890,
    'allow-lan': false,
    mode: 'rule',
    'log-level': 'info',
    'external-controller': '127.0.0.1:9090',
    dns: {
      enable: true,
      ipv6: false,
      'enhanced-mode': 'fake-ip',
      'fake-ip-range': '198.18.0.1/16',
      nameserver: ['1.1.1.1', '8.8.8.8'],
      fallback: ['https://1.1.1.1/dns-query', 'https://dns.google/dns-query']
    },
    'proxy-groups': groups,
    rules: template.rules
  }

  if (proxies.length) config.proxies = proxies
  if (useProviders) config['proxy-providers'] = providers

  if (template.extraOptions) {
    // Дополнительные опции шаблона — сырой YAML, вставляется как есть.
    try {
      const extra = yaml.load(template.extraOptions)
      if (extra && typeof extra === 'object') {
        Object.assign(config, extra)
      }
    } catch (e) {
      warnings.push(
        mt('subs.errTemplateOptions', { error: e instanceof Error ? e.message : String(e) })
      )
    }
  }

  return {
    yaml: yaml.dump(config, { lineWidth: 120, noRefs: true }),
    nodeCount: proxies.length + providerNames.length,
    warnings
  }
}

// ---- Операции над аккаунтами ----

/** Возвращает аккаунт по идентификатору. */
export function getAccount(store: SubStore, id: string): SubAccount | undefined {
  return store.accounts.find((a) => a.id === id)
}

/** Создаёт новый аккаунт и сохраняет хранилище. */
export function createAccount(name: string, templateIds: string[] = ['tpl-rule']): SubAccount {
  const store = readSubStore()
  const account: SubAccount = {
    id: newId('acc'),
    name: name.trim() || mt('subs.defaultAccountNew'),
    subscriptions: [],
    templateIds,
    createdAt: new Date().toISOString()
  }
  store.accounts.push(account)
  writeSubStore(store)
  return account
}

/** Удаляет аккаунт (активным становится первый оставшийся). */
export function deleteAccount(id: string): boolean {
  const store = readSubStore()
  const before = store.accounts.length
  store.accounts = store.accounts.filter((a) => a.id !== id)
  if (store.accounts.length === before) return false
  if (!store.accounts.some((a) => a.active) && store.accounts.length) {
    store.accounts[0].active = true
  }
  writeSubStore(store)
  return true
}

/** Делает аккаунт активным. */
export function selectAccount(id: string): boolean {
  const store = readSubStore()
  if (!store.accounts.some((a) => a.id === id)) return false
  for (const a of store.accounts) a.active = a.id === id
  writeSubStore(store)
  return true
}

/** Переименовывает аккаунт. */
export function renameAccount(id: string, name: string): boolean {
  const store = readSubStore()
  const acc = getAccount(store, id)
  if (!acc) return false
  acc.name = name.trim() || acc.name
  writeSubStore(store)
  return true
}

/** Привязывает шаблон к аккаунту (переключатель). */
export function toggleAccountTemplate(accountId: string, templateId: string): boolean {
  const store = readSubStore()
  const acc = getAccount(store, accountId)
  if (!acc) return false
  const idx = acc.templateIds.indexOf(templateId)
  if (idx >= 0) acc.templateIds.splice(idx, 1)
  else acc.templateIds.push(templateId)
  writeSubStore(store)
  return true
}

/** Добавляет подписку в аккаунт (или обновляет существующую по URL). */
export function addSubscription(
  accountId: string,
  name: string,
  url: string,
  nodes: SubNode[] = []
): SubSubscription | null {
  const store = readSubStore()
  const acc = getAccount(store, accountId)
  if (!acc) return null
 const cleanUrl = url.trim()
 if (cleanUrl && !isHttpSubscriptionUrl(cleanUrl)) {
 throw new Error(mt('subs.errUrlInvalid'))
 }


  const existing = acc.subscriptions.find((s) => s.url === cleanUrl && cleanUrl)
  if (existing) {
    existing.name = name.trim() || existing.name
    existing.nodeCount = existing.nodes.length + nodes.length
    if (nodes.length) existing.nodes.push(...nodes)
    writeSubStore(store)
    return existing
  }

  const sub: SubSubscription = {
    id: newId('sub'),
    name: name.trim() || mt('subs.defaultSubscription'),
 url: cleanUrl,
    nodeCount: nodes.length,
    updatedAt: new Date().toISOString(),
    nodes
  }
  acc.subscriptions.push(sub)
  store.library.push({ ...sub, nodes: [] })
  writeSubStore(store)
  return sub
}

/** Удаляет подписку из аккаунта. */
export function removeSubscription(accountId: string, subId: string): boolean {
  const store = readSubStore()
  const acc = getAccount(store, accountId)
  if (!acc) return false
  const before = acc.subscriptions.length
  acc.subscriptions = acc.subscriptions.filter((s) => s.id !== subId)
  if (acc.subscriptions.length === before) return false
  writeSubStore(store)
  return true
}

/**
 * Обновляет подписку: скачивает её содержимое и заменяет список нод.
 *
 * Поддерживаются два формата: список ссылок (в т.ч. base64) и
 * Clash-YAML. Второй случай оставляет URL провайдера, а ноды тянет
 * сам клиент — поэтому здесь он просто помечается как обновлённый.
 */
export async function refreshSubscription(
  accountId: string,
  subId: string
): Promise<{ ok: boolean; message?: string; nodeCount?: number }> {
  const store = readSubStore()
  const acc = getAccount(store, accountId)
  if (!acc) return { ok: false, message: mt('subs.errAccountMissing') }
  const sub = acc.subscriptions.find((s) => s.id === subId)
  if (!sub) return { ok: false, message: mt('subs.errSubMissing') }
  if (!sub.url) return { ok: false, message: mt('subs.errNoUrl') }
 if (!isHttpSubscriptionUrl(sub.url)) return { ok: false, message: mt('subs.errUrlInvalid') }

  try {
    const res = await fetch(sub.url, {
      headers: { 'User-Agent': 'clash.meta' },
      signal: AbortSignal.timeout(15000)
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
 if (!isHttpSubscriptionUrl(res.url)) {
 await res.body?.cancel()
 throw new Error(mt('subs.errUrlInvalid'))
 }
 const body = await readSubscriptionText(res)
    const { nodes, warnings } = decodeSubscriptionBody(body)

    sub.nodes = nodes
    sub.nodeCount = nodes.length
    sub.updatedAt = new Date().toISOString()
    sub.error = warnings.length ? warnings[0] : undefined
    writeSubStore(store)

    return { ok: true, nodeCount: nodes.length, message: warnings[0] }
  } catch (e) {
    sub.error = e instanceof Error ? e.message : String(e)
    writeSubStore(store)
    return { ok: false, message: sub.error }
  }
}

/** Собирает готовый YAML по аккаунту и первому его шаблону. */
export function renderAccount(accountId: string): SubRenderResult | null {
  const store = readSubStore()
  const acc = getAccount(store, accountId)
  if (!acc) return null

  const template =
    store.templates.find((t) => acc.templateIds.includes(t.id)) ?? store.templates[0]
  if (!template) return { yaml: '', nodeCount: 0, warnings: [mt('subs.errNoTemplates')] }

  return renderTemplate(template, acc.subscriptions)
}

/** Создаёт новый шаблон. */
export function createTemplate(
  name: string,
  description: string,
  rules: string[],
  proxyGroup = 'PROXY'
): SubTemplate {
  const store = readSubStore()
  const tpl: SubTemplate = {
    id: newId('tpl'),
    name: name.trim() || mt('subs.defaultTemplate'),
    description: description.trim(),
    proxyGroup,
    rules: rules.length ? rules : ['MATCH,PROXY']
  }
  store.templates.push(tpl)
  writeSubStore(store)
  return tpl
}

/** Удаляет пользовательский шаблон (встроенные удалить нельзя). */
export function deleteTemplate(templateId: string): boolean {
  const store = readSubStore()
  const tpl = store.templates.find((t) => t.id === templateId)
  if (!tpl || tpl.builtin) return false
  store.templates = store.templates.filter((t) => t.id !== templateId)
  for (const acc of store.accounts) {
    acc.templateIds = acc.templateIds.filter((id) => id !== templateId)
  }
  writeSubStore(store)
  return true
}
