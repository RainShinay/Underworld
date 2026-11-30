---
tags: [underworld, pro, licensing]
---

# Pro и лицензии

## Что реально даёт Pro

1. Автовыбор WARP endpoint по RTT (`warp-auto`).
2. Экспорт диагностики в JSON без ключей и конфига (`diagnostics-export`).

Обе проверяются в main через `requirePro()`. Правка `config.yaml` или UI-гейта не даёт доступ: `PRO_REQUIRED`.

Базовые функции — TG WS, Zapret, WARP, hosts, диагностика, ручной endpoint — бесплатны без ограничения времени.

## Формат ключа

~~~text
UW1.<base64url(payload)>.<base64url(signature)>
payload: {v, plan:"pro", email, issuedAt, expiresAt, features[]}
signature: Ed25519 over raw JSON bytes
~~~

- Публичный ключ вшит в `src/main/core/license.ts`.
- Приватный ключ: `C:\Users\Pusha\.underworld-secrets\license-private.pem`, вне git.
- Проверка: подпись → срок → поддерживаемая версия. Ошибки: `LICENSE_INVALID`, `LICENSE_EXPIRED`, `LICENSE_MISSING`, `LICENSE_UNSUPPORTED`.
- Активация/деактивация: `license:status`, `license:activate`, `license:deactivate`.
- Демо-ключ: `C:\Users\Pusha\.underworld-secrets\demo-license.txt`.

## Выдача

`POST /api/admin/licenses` (Bearer admin token) принимает `email`, `days` 1–3650, `features[]`. Ответ — готовый ключ и payload. Без `LICENSE_PRIVATE_KEY_PATH` сервер отвечает `503 LICENSE_KEY_MISSING`, а не подписывает временным ключом.

## Тарифы сайта

Free, Pro месяц, Pro год, Pro навсегда. Цены ориентировочные; оплата не подключена. Кнопки честно показывают «скоро» / «оплата не подключена», а не имитируют успех.

После подключения провайдера нужно:

- проверить, что платёж прошёл, до выдачи ключа;
- хранить заказ и e-mail в базе продавца (не в анонимной телеметрии);
- выдавать ключ идемпотентно (повторный вебхук не должен создавать второй);
- добавить возвраты/оферту и налоговые документы;
- не обещать «пожизненный» Pro без экономической модели: сейчас это цена до запуска, формулировка «обновления 1.x».

## Ограничения

- Нет автоматической привязки к аккаунту: лицензия переносится вручную.
- Нет онлайн-деактивации на другом устройстве; защита — подпись и срок, не DRM.
- Нет биллинга, вебхуков и возвратов в коде.
- `features` — рекомендация; клиент проверяет конкретные флаги.

## Связанное

- [[04 Accounts and Telemetry]]
- [[05 Deployment]]
- [[07 Roadmap and Backlog]]
