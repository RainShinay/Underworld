# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Stack

Native Android: Kotlin + Jetpack Compose, Material 3. Chosen for a real Android
client (VpnService, foreground services, keystore) instead of wrapping the
Electron renderer in a WebView. Decision delegated by the user's request
"начнём делать андроид версию"; the Windows app stays Electron.

## Users

Russian-speaking owners of Underworld Pro who bought a key on Windows and want
to see the license, activate it on an Android phone, and release or block a
device without opening the desktop app. Secondary: the seller, testing the
account/licensing path before Android network features exist.

## Product Purpose

Version 0.1 is an honest Android companion: sign in, claim a key, activate it on
this phone, inspect expiry and device slots, deactivate or block devices, and
check that the API is reachable. It does not tunnel, filter, or proxy traffic
yet. Success means a buyer can manage the same license from a phone and sees no
fake VPN or payment state.

## Positioning

The Android app uses the same account and `UW2` license authority as the
Windows app; a slot is a slot on either platform. It is not a separate store or
a marketing shell.

## Operating Context

- Licenses are sold manually through Telegram; there is no in-app purchase.
- The API is a small Node service with SQLite; it is not deployed yet.
- Builds without `UNDERWORLD_API_URL` must show "сервер не настроен" instead of
  pretending to connect.
- Android 8.0+ (minSdk 26). Russian first; dates and errors in Russian.
- The site and legal documents are not live yet; do not link to dead pages.

## Capabilities and Constraints

Implemented in 0.1: login/register, session restore, license list, key claim,
device activation, device deactivation/blocking, account summary, API health.
Explicitly absent: WARP, Zapret, Telegram WS proxy, hosts editing, payments,
push notifications, password reset. Do not add fake toggles for absent features.
No root. No offline license verification in 0.1; activation is online and the
signed `UW2` payload is kept only as an opaque future artifact. Device id is
the Android ID sent only as `installId`, hashed server-side and never logged.

## Brand Commitments

Name `Underworld`, Mesh mark (triangle with three nodes), near-black surfaces,
lime accent `#B8F36B`, restrained monochrome UI, uppercase wide-tracked
wordmark. The Android app extends the existing identity; it does not rebrand it.

## Evidence on Hand

`README.md`, `docs/HANDOFF.md`, `docs/RELEASE.md`, `src/renderer/src/assets/main.css`,
`src/renderer/src/components/logo.tsx`, `server/src/server.mjs`. There is no
deployed API, live domain, customer testimonial, or Android release yet.

## Product Principles

1. Tell the truth about what the build can do; a disabled or absent feature is
   better than a convincing fake.
2. One account, one license, visible device slots; every destructive device
   action is confirmed and explained.
3. The phone is a companion, not a second source of license truth.
4. Russian-first, plain language, no hidden network changes.
5. Keep secrets and full keys out of logs and persistent plaintext.

## Accessibility & Inclusion

Material 3 touch targets of at least 48 dp, scalable `sp` typography, TalkBack
labels on icon-only actions, and a dark scheme with contrast checked for body
text and accent-on-dark. No motion is required to understand state.
