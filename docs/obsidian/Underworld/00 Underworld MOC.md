---
tags: [underworld, moc]
updated: 2026-12-01
---

# Underworld — карта проекта

> Спокойный контроль над соединением для Windows. Бесплатная база, честный Pro, облако только по желанию.

## Навигация

- [[01 Architecture]] — как устроены Electron, IPC, конфиг и сервер.
- [[02 Desktop UX]] — навигация, неон, аккаунт, доступность.
- [[03 Pro and Licensing]] — Ed25519, реальные Pro-функции, оплата.
- [[04 Accounts and Telemetry]] — API, consent, приватность, удаление.
- [[05 Deployment]] — Docker, Caddy, релизы, бэкапы.
- [[06 Marketing and Launch]] — как продвигать честно.
- [[07 Roadmap and Backlog]] — что дальше и что не делаем.
- [[08 Session Log]] — хронология изменений.
- [[09 Current Handoff]] — **читать первым в новом чате**: где остановились, что проверено, следующие шаги.
- [[10 Handoff Prompt — Brand and Key Shop]] — готовый промпт для ребрендинга и магазина ключей.
- [[adr/0001 Electron over Rust]] — почему не переписываем всё на Rust.
- [[adr/0002 Static site and zero-dependency API]] — почему сайт без сборки, а API без npm.

## Инварианты

1. Бесплатная база не деградирует ради Pro.
2. Нет фальшивых успехов: если сервер не настроен, UI говорит об этом.
3. Нет телеметрии без явного согласия; нет e-mail, IP, ключей и трафика в событиях.
4. Токен сессии живёт только в main-процессе и шифруется `safeStorage`.
5. Приватный ключ лицензий не попадает в репозиторий, образ и клиент.
6. CRLF в исходниках сохраняется; `.claude/`, `.continue/`, `graphify-out/` не трогаем.

## Быстрые ссылки

| Что | Где |
|---|---|
| Handoff | `docs/HANDOFF.md` |
| Roadmap | `docs/ROADMAP.md` |
| Deploy | `deploy/README.md` |
| Site | `site/README.md` |
| Сервер | `server/src/server.mjs` |
| Аккаунт UI | `src/renderer/src/pages/account.tsx` |
| Cloud | `src/main/core/cloud.ts` |
| Telemetry | `src/main/core/telemetry.ts` |
