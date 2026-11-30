# Security policy

## Supported versions

Security fixes target the latest 1.x release. Pre-release builds and modified forks are not supported.

## Reporting

Do not open a public issue for a vulnerability. Write to **hello@underworld.app** with:

- affected component (desktop / API / site);
- version and OS;
- reproduction steps or a minimal proof of concept;
- impact assessment.

Do not include private license keys, session tokens, passwords, personal data or third-party traffic. If a secret was exposed, rotate it first and say so in the report.

We aim to acknowledge reports within 5 business days. This is a small independent project; there is no bug bounty or guaranteed response time.

## Scope

In scope:

- signature bypass or privilege escalation in the desktop app;
- token leakage from the main process, renderer or logs;
- authentication/session flaws in the API;
- telemetry accepting PII or sending without consent;
- path traversal, injection or DoS in the API;
- supply-chain issues in shipped artifacts.

Out of scope:

- social engineering;
- denial of service requiring unbounded local resources;
- issues in Zapret, WARP+, Telegram WS Proxy or other upstream components (report upstream);
- missing code signing / SmartScreen warnings (known limitation, documented);
- findings that require a rooted or already-compromised machine.

## Safe harbor

Good-faith research that avoids privacy violations, data destruction and service disruption is welcome. Do not access other users' accounts or data.
