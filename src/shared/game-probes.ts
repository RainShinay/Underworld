/**
 * Резервная карта публичных адресов игровых сервисов.
 *
 * Каталог приходит с API вместе с адресом для замера. Если сервер старее
 * клиента и адреса не прислал, замер с ПК всё равно работает по этой карте.
 * Значения совпадают с probe в Underworld-API и обновляются вместе с ним.
 */
export const GAME_PROBE_FALLBACK: Record<string, { host: string; port: number }> = {
  cs2: { host: 'steamcommunity.com', port: 443 },
  dota2: { host: 'steamcommunity.com', port: 443 },
  valorant: { host: 'valorant.com', port: 443 },
  fortnite: { host: 'epicgames.com', port: 443 },
  apex: { host: 'ea.com', port: 443 },
  minecraft: { host: 'mc.hypixel.net', port: 25565 },
  roblox: { host: 'www.roblox.com', port: 443 },
  gta: { host: 'socialclub.rockstargames.com', port: 443 },
  tarkov: { host: 'www.escapefromtarkov.com', port: 443 },
  warface: { host: 'wf.mail.ru', port: 443 },
  lol: { host: 'www.leagueoflegends.com', port: 443 },
  pubg: { host: 'www.pubg.com', port: 443 },
  overwatch: { host: 'overwatch.blizzard.com', port: 443 },
  cod: { host: 'www.callofduty.com', port: 443 },
  r6: { host: 'www.ubisoft.com', port: 443 },
  rust: { host: 'rust.facepunch.com', port: 443 },
  wot: { host: 'worldoftanks.com', port: 443 },
  destiny2: { host: 'www.bungie.net', port: 443 },
  rocketleague: { host: 'www.rocketleague.com', port: 443 },
  dbd: { host: 'deadbydaylight.com', port: 443 },
  helldivers2: { host: 'www.arrowheadgamestudios.com', port: 443 },
  diablo4: { host: 'diablo4.blizzard.com', port: 443 },
  wow: { host: 'worldofwarcraft.blizzard.com', port: 443 },
  ffxiv: { host: 'www.finalfantasyxiv.com', port: 443 },
  poe2: { host: 'www.pathofexile.com', port: 443 },
  arenabreakout: { host: 'www.arenabreakout.com', port: 443 },
  crossfire: { host: 'crossfire.z8games.com', port: 443 },
  mobilelegends: { host: 'www.mobilelegends.com', port: 443 },
  freefire: { host: 'ff.garena.com', port: 443 },
  genshin: { host: 'genshin.hoyoverse.com', port: 443 },
  honkai: { host: 'hsr.hoyoverse.com', port: 443 },
  eafc: { host: 'www.ea.com', port: 443 },
  bf: { host: 'www.battlefield.com', port: 443 },
  halo: { host: 'www.halowaypoint.com', port: 443 },
  splitgate2: { host: 'www.splitgate.com', port: 443 },
  tf2: { host: 'www.teamfortress.com', port: 443 },
  amongus: { host: 'www.innersloth.com', port: 443 },
  terraria: { host: 'terraria.org', port: 443 },
  stardew: { host: 'www.stardewvalley.net', port: 443 },
  warframe: { host: 'www.warframe.com', port: 443 },
  warzone: { host: 'www.callofduty.com', port: 443 },
  steam: { host: 'store.steampowered.com', port: 443 },
}

export function gameProbeFallback(gameId: string): { host: string; port: number } | null {
  return GAME_PROBE_FALLBACK[String(gameId ?? '').trim().toLowerCase()] ?? null
}
