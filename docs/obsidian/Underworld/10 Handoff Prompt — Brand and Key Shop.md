---
tags: [underworld, handoff, branding, keys]
updated: 2026-12-01
---

# Handoff Prompt — Brand and Key Shop

> Скопировать текст ниже целиком в новый чат. Он также лежит в буфере обмена
> после сессии 2026-12-01. Контекст репозитория — [[09 Current Handoff]],
> лицензии — [[03 Pro and Licensing]].

~~~text
I want to discuss and possibly work on: rebrand the Underworld U mark and wordmark, then design a real key creation and purchase system for the site.

Context:
- Product: Underworld, a Windows desktop network-control app (Electron + React) with a static marketing site and a small Node API.
- Repository: RainShinay/Underworld. Current branch: master. Latest commit: b94d3a9 (local diagnostics history, diagnostics guide, and handoff notes). The working tree should be clean except for untracked screenshot artifacts that must not be committed.
- Diagnostics history was just completed and pushed: the last 20 runs are stored locally, metadata is listed, full reports open by ID, and clearing is confirmed. It is intentionally free, not Pro-gated; Pro remains JSON report export. Do not regress or re-scope that feature.
- Branding today: the app's LogoMark is a stroked U whose stroke is hardcoded white; the sidebar wordmark sits next to it; the splash has its own wordmark. The site repeats an inline U in headers and footers, with a separate favicon and Windows icon/installer sources. The user's reference screenshot shows a rounded purple badge, a grey U, a multicolour UNDERWORLD wordmark, and a grey NETWORK CONTROL line. The user wants UNDERWORLD to fit the product palette and a new U that also fits everywhere, rather than adding another unrelated gradient.
- Key system today: the desktop app already has license status/activate/deactivate and an offline license. The server already has accounts, sessions, telemetry, admin stats, and license issuing. The site's purchase URL is deliberately empty; its README warns not to enable payment until a real provider and real key delivery exist. There is no storefront, checkout, webhook, or key-delivery flow yet.
- The marketing site is not deployed, and the canonical domain may be aspirational. Do not assume production hosting, DNS, or payment credentials exist.
- Installer and portable artifacts are stale and are not needed for this design task.

Before doing any implementation:
- Find the right repository from the current directory, a parent directory, or the usual workspace. Read the local agent/repo instructions first.
- Inspect the current logo component, theme tokens and accent system, sidebar/splash styles, every U-mark usage on the site, favicon and Windows icon pipeline, and the installer branding surfaces.
- Inspect the existing licensing flow end to end: desktop calls and offline signature verification, server routes and persistence, admin protection, pricing data, and the site purchase configuration.
- Re-check the live git state and recent commits. Do not assume the handoff notes are still exact.
- Decide whether combining a visual rebrand and a commerce backend in one change is wise. If not, propose a smaller sequence and say what should happen first. Identify any decision that genuinely needs the user: payment provider and currency, hosting/database, who may generate keys, key format, activation limit, expiry, account binding, refunds/chargebacks, delivery email, and webhook security.

Task:
- Branding: propose two or three coherent directions, then implement the chosen one once the user confirms. One palette should govern the badge, U, wordmark, secondary line, favicon, and app surfaces. The U must stay recognisable at 16 px and work on light/dark/accent-heavy backgrounds, in the compact/tiny layout, and with reduced motion. Replace hardcoded colours with theme-aware values where appropriate. Update the app, marketing site, favicon, and Windows icon/installer sources consistently, and note any asset that must be regenerated.
- Keys: design the complete flow before coding it: product/SKU, key generation, cryptographically random format, hashed storage, admin authorisation and audit, purchase, idempotent signed webhook, delivery, activation limits/expiry, revocation, refunds/chargebacks, rate limiting, and integration with the existing offline license. Never generate or validate paid keys only in the browser. The purchase URL must stay disabled until a real provider and real issuance exist. A sensible phase one may be admin key generation plus a key-check/activation path and an honest “coming soon” storefront, with the provider added only after credentials and decisions are available.
- Keep manual/free features untouched. Do not invent prices, payment success, customer accounts, or delivery behaviour.

Validation:
- Type checks and a production build.
- Live Electron or browser proof of the branding at normal, compact/tiny, and mobile widths, plus contrast in the main themes.
- Server tests for key generation, duplicate/replay webhook handling, activation limits, expiry, revocation, and unauthorised admin access.
- Explicitly separate what was tested from what remains a decision or an external dependency.

Output:
- Start with your review findings and recommendation, including whether this is over-scoped and what should be split.
- Then give the proposed plan or patch summary.
- If you edit code, keep changes scoped and report the exact proof you ran.
- Do not push, merge, close issues/PRs, label, or post public comments unless explicitly told.
~~~
