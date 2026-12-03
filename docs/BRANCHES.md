# Ветки: dev и stable

## Модель

| Ветка | Роль | Что разрешено |
|---|---|---|
| `dev` | интеграция разработки | любые изменения, эксперименты, превью-деплой |
| `master` | stable / production | только прошедшие CI изменения, слияние из `dev` |
| `v*` (тег) | публичный релиз | тег ставится только на коммит из `master` |

`dev` — рабочая ветка. `master` — публичная stable-ветка. Прямые коммиты в
`master` запрещены, кроме аварийного исправления, которое сразу проходит CI.

## Поток изменений

1. Работа идёт в `dev`.
2. CI (`.github/workflows/ci.yml`) проверяет typecheck, тесты лицензий, API и
   сборку бандла на каждый push и pull request.
3. После зелёного CI создаётся PR `dev → master`.
4. После слияния в `master` владелец ставит тег `vX.Y.Z`.
5. `.github/workflows/release.yml` собирает установщик, portable-архив,
   `latest.yml` и `SHA256SUMS.txt`, затем публикует их в GitHub Releases.
6. Тег на коммит вне `master` отклоняется проверкой release workflow.

## Сайт

- Ветка `dev` — превью-деплой Vercel со своим URL.
- Ветка `master` — production-деплой `https://underworld-nu.vercel.app`.
- Публичная ссылка на скачивание и `sha256` заполняются в `config.js`
  только после проверки установщика.
- Vercel → Project → Settings → Git: Production Branch = `master`, все
  остальные ветки получают Preview Deployment.

## Telegram-бот

- `dev` — тестовый бот и тестовый токен.
- `master` — production-бот; деплой только после зелёного CI.
- `UNDERWORLD_ADMIN_TOKEN`, токен BotFather и `.env` никогда не коммитятся.

## Локальная настройка

Если ветки ещё не созданы:

```powershell
git switch -c dev
git push -u origin dev
git switch master
git push origin master
```

Защита ветки `master` в GitHub: require pull request, require status check
`Typecheck, tests and bundle`, запретить force-push и удаление.
