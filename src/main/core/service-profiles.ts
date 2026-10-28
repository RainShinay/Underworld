/**
 * Service Profiles — pre-configured sets of domains and IP ranges
 * that restore access to popular services blocked/throttled in Russia.
 * Each profile contains everything needed: domains for hosts, IP ranges for zapret ipset.
 */

export const SERVICE_PROFILES: ServiceProfile[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    icon: '▶',
    description: 'YouTube, Google Video, стриминг',
    domains: [
      'youtube.com', 'www.youtube.com', 'm.youtube.com',
      'youtubei.googleapis.com', 'yt3.ggpht.com', 'ytimg.com',
      'i.ytimg.com', 'googlevideo.com', 'manifest.googlevideo.com',
      'redirector.googlevideo.com', 'googleusercontent.com',
      'lh3.googleusercontent.com', 'play.google.com',
      'youtube-ui.l.google.com'
    ],
    ipRanges: [
      '142.250.0.0/15', '172.217.0.0/16', '173.194.0.0/16',
      '216.58.192.0/19', '74.125.0.0/16', '108.177.0.0/17',
      '209.85.128.0/17', '64.233.160.0/19', '66.102.0.0/20'
    ],
    hostsMode: 'block'
  },
  {
    id: 'discord',
    name: 'Discord',
    icon: '💬',
    description: 'Discord — голос, текст, файлы',
    domains: [
      'discord.com', 'www.discord.com', 'discordapp.com',
      'www.discordapp.com', 'gateway.discord.gg', 'cdn.discordapp.com',
      'media.discordapp.net', 'images-ext-1.discordapp.net',
      'images-ext-2.discordapp.net', 'api.discord.com',
      'discord.gg', 'dl.discordapp.net', 'updates.discord.com'
    ],
    ipRanges: [
      '162.159.128.0/19', '162.159.192.0/18', '104.16.0.0/12',
      '172.64.0.0/13', '131.153.0.0/16', '35.190.0.0/16', '34.120.0.0/14'
    ],
    hostsMode: 'block'
  },
  {
    id: 'spotify',
    name: 'Spotify',
    icon: '🎵',
    description: 'Spotify — музыка и подкасты',
    domains: [
      'spotify.com', 'open.spotify.com', 'api.spotify.com',
      'audio4-fa.scdn.co', 'audio4-ak-spotify-com.akamaized.net',
      'spclient.wg.spotify.com', 'login5.spotify.com',
      'auth-cdn.spotify.com', 'scdn.co', 'i.scdn.co', 't.scdn.co',
      'gae2-spclient.spotify.com', 'gew1-spclient.spotify.com',
      'accounts.spotify.com', 'xpui.app.spotify.com',
      'api-partner.spotify.com', 'download.spotify.com', 'open.scdn.co'
    ],
    ipRanges: [
      '35.186.224.0/19', '34.117.0.0/16', '35.199.144.0/20',
      '35.186.192.0/18', '104.199.240.0/20', '104.154.128.0/17',
      '35.227.192.0/18'
    ],
    hostsMode: 'block'
  },
  {
    id: 'instagram',
    name: 'Instagram',
    icon: '📷',
    description: 'Instagram — фото и видео',
    domains: [
      'instagram.com', 'www.instagram.com', 'api.instagram.com',
      'graph.instagram.com', 'scontent.cdninstagram.com',
      'video-arn2-2.cdninstagram.com', 'i.instagram.com',
      'cdninstagram.com', 'static.cdninstagram.com'
    ],
    ipRanges: [
      '31.13.24.0/21', '31.13.64.0/18', '157.240.0.0/17',
      '179.60.192.0/22', '185.60.216.0/22', '66.220.144.0/20',
      '69.63.176.0/20', '74.119.76.0/22', '173.252.64.0/18'
    ],
    hostsMode: 'block'
  },
  {
    id: 'twitter',
    name: 'X / Twitter',
    icon: '𝕏',
    description: 'Twitter / X — микроблоги',
    domains: [
      'twitter.com', 'www.twitter.com', 'api.twitter.com',
      'abs.twimg.com', 'pbs.twimg.com', 'video.twimg.com',
      't.co', 'x.com', 'www.x.com', 'api.x.com',
      'ton.twimg.com', 'syndication.twitter.com',
      'platform.twitter.com', 'cdn.syndication.twimg.com'
    ],
    ipRanges: [
      '104.244.40.0/21', '199.59.148.0/22', '199.96.56.0/21',
      '202.160.128.0/22', '209.237.192.0/19', '69.195.160.0/19'
    ],
    hostsMode: 'block'
  },
  {
    id: 'facebook',
    name: 'Facebook',
    icon: '👤',
    description: 'Facebook / Meta — соцсеть',
    domains: [
      'facebook.com', 'www.facebook.com', 'm.facebook.com',
      'graph.facebook.com', 'connect.facebook.net',
      'static.xx.fbcdn.net', 'scontent.xx.fbcdn.net',
      'video.xx.fbcdn.net', 'edge-chat.facebook.com',
      'star.c10r.facebook.com', 'mqtt-mini.facebook.com',
      'api.facebook.com', 'business.facebook.com'
    ],
    ipRanges: [
      '31.13.24.0/21', '31.13.64.0/18', '157.240.0.0/17',
      '179.60.192.0/22', '185.60.216.0/22', '66.220.144.0/20',
      '69.63.176.0/20', '74.119.76.0/22', '173.252.64.0/18'
    ],
    hostsMode: 'block'
  },
  {
    id: 'twitch',
    name: 'Twitch',
    icon: '🎮',
    description: 'Twitch — игровые трансляции',
    domains: [
      'twitch.tv', 'www.twitch.tv', 'm.twitch.tv',
      'api.twitch.tv', 'gql.twitch.tv', 'irc-ws.chat.twitch.tv',
      'pubsub-edge.twitch.tv', 'static-cdn.jtvnw.net',
      'vod-secure.twitch.tv', 'clips-media-assets2.twitch.tv',
      'passport.twitch.tv', 'id.twitch.tv'
    ],
    ipRanges: [
      '151.101.0.0/16', '146.75.0.0/17', '199.232.0.0/16',
      '23.160.0.0/24', '52.223.192.0/20', '52.223.208.0/20',
      '13.248.128.0/17', '76.223.0.0/17'
    ],
    hostsMode: 'block'
  },
  {
    id: 'netflix',
    name: 'Netflix',
    icon: '🎬',
    description: 'Netflix — фильмы и сериалы',
    domains: [
      'netflix.com', 'www.netflix.com', 'api-global.netflix.com',
      'assets.nflxext.com', 'codex.nflxext.com', 'nrdp.nccp.netflix.com',
      'oca-api.netflix.com', 'ichnaea.netflix.com',
      'beacon.netflix.com', 'customerevents.netflix.com',
      'nflxvideo.net', 'nflximg.net', 'nflxso.net'
    ],
    ipRanges: [
      '54.74.0.0/15', '54.76.0.0/15', '54.213.0.0/16',
      '34.208.0.0/12', '52.88.0.0/15', '44.224.0.0/16',
      '35.160.0.0/13', '52.24.0.0/14', '52.32.0.0/14'
    ],
    hostsMode: 'block'
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    icon: '🎶',
    description: 'TikTok — короткие видео',
    domains: [
      'tiktok.com', 'www.tiktok.com', 'tiktokcdn.com',
      'api16-normal-c-useast1a.tiktokv.com',
      'api16-normal-c-alisg.tiktokv.com', 'api22-normal-c-alisg.tiktokv.com',
      'lf16-effectcdn.byteeffecttos-g.com', 'p16-sign-va.tiktokcdn.com',
      'v16-webapp-prime.us.tiktok.com', 'v16-tiktokcdn-com.akamaized.net',
      'mon-va.byteoversea.com', 'mcs-va.tiktokv.com',
      'sf16-website-login.neutral.ttwstatic.com'
    ],
    ipRanges: [
      '34.96.128.0/17', '34.102.128.0/17', '35.241.0.0/16',
      '34.98.64.0/18', '34.107.0.0/16', '34.111.0.0/16',
      '34.120.0.0/16', '34.149.0.0/16'
    ],
    hostsMode: 'block'
  },
  {
    id: 'telegram',
    name: 'Telegram',
    icon: '✈️',
    description: 'Telegram — мессенджер',
    domains: [
      'telegram.org', 'web.telegram.org', 'api.telegram.org',
      'core.telegram.org', 'desktop.telegram.org',
      'venus.web.telegram.org', 'pluto.web.telegram.org',
      'flora.web.telegram.org', 'vesta.web.telegram.org',
      'tdesktop.telegram.org', 'updates.tdesktop.com',
      'telesco.pe', 't.me', 'telegram.me'
    ],
    ipRanges: [
      '91.108.4.0/22', '91.108.8.0/22', '91.108.12.0/22',
      '91.108.16.0/22', '91.108.20.0/22', '91.108.56.0/22',
      '95.161.64.0/20', '149.154.160.0/20', '185.76.151.0/24'
    ],
    hostsMode: 'block'
  },
  {
    id: 'steam',
    name: 'Steam',
    icon: '🎯',
    description: 'Steam — игры и магазин',
    domains: [
      'steampowered.com', 'store.steampowered.com', 'api.steampowered.com',
      'steamcommunity.com', 'steam-chat.com', 'steamcontent.com',
      'steamstatic.com', 'cdn.akamai.steamstatic.com',
      'cdn.cloudflare.steamstatic.com', 'media.steampowered.com',
      'community.cloudflare.steamstatic.com', 'avatars.cloudflare.steamstatic.com',
      'steamusercontent-a.akamaihd.net', 'steamuserimages-a.akamaihd.net'
    ],
    ipRanges: [
      '96.68.0.0/14', '23.48.0.0/14', '23.192.0.0/11',
      '23.32.0.0/11', '104.64.0.0/10', '184.24.0.0/13',
      '2.16.0.0/13', '92.122.0.0/15', '95.100.0.0/15'
    ],
    hostsMode: 'block'
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare CDN',
    icon: '☁️',
    description: 'Cloudflare — CDN для многих сервисов',
    domains: [
      'cloudflare.com', 'cdnjs.cloudflare.com', 'ajax.cloudflare.com',
      'unpkg.com', 'cdn.jsdelivr.net', 'workers.cloudflare.com'
    ],
    ipRanges: [
      '104.16.0.0/12', '172.64.0.0/13', '131.0.72.0/22',
      '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22',
      '198.41.128.0/17', '141.101.64.0/18'
    ],
    hostsMode: 'block'
  }
]

export function getServiceProfiles(): ServiceProfile[] {
  return SERVICE_PROFILES
}

export function getServiceProfileById(id: ServiceProfileId): ServiceProfile | undefined {
  return SERVICE_PROFILES.find((p) => p.id === id)
}

/**
 * Get all domains from selected profiles for hosts entries
 */
export function getDomainsForProfiles(profileIds: ServiceProfileId[]): string[] {
  const domains = new Set<string>()
  for (const id of profileIds) {
    const profile = getServiceProfileById(id)
    if (profile) {
      for (const d of profile.domains) {
        domains.add(d)
      }
    }
  }
  return Array.from(domains)
}

/**
 * Get all IP ranges from selected profiles for zapret ipset
 */
export function getIpRangesForProfiles(profileIds: ServiceProfileId[]): string[] {
  const ranges = new Set<string>()
  for (const id of profileIds) {
    const profile = getServiceProfileById(id)
    if (profile) {
      for (const r of profile.ipRanges) {
        ranges.add(r)
      }
    }
  }
  return Array.from(ranges)
}