# Бесплатный тестовый деплой: Oracle Always Free

> **Это тестовый стенд, а не продакшен.** Oracle Cloud — зарубежный
> хостинг. Не принимайте здесь реальные платежи, не храните PII
> покупателей и не выдавайте платные ключи. Для коммерческого запуска
> API+SQLite должны быть на российском VPS; сайт может остаться статическим.

Схема для проверки без бюджета: **одна бесплатная ARM-виртуалка Oracle
Cloud** запускает готовый Docker Compose — статический сайт, API, SQLite и
Caddy с автоматическим TLS. Платный российский VPS позже подключается
переносом базы и DNS: тот же compose, тот же домен, без переписывания кода.

> Статус: схема подготовлена и описана, но **ещё не развёрнута**. Ниже — точные шаги, а не отчёт о работающем сервере.

## Почему именно так

| Вариант | Сайт | API + БД | Цена | Правки кода |
|---|---|---|---|---|
| **Oracle Always Free ARM** | Caddy | Node + SQLite на той же VM | 0 ₽ | нет |
| Cloudflare Pages | да | нет | 0 ₽ | нужен Workers/D1 или отдельный API |
| Render/Fly/Railway free | да | засыпает/пробный период | 0 ₽ | SQLite не переживает перезапуск |
| Платный VPS | да | да | ~5–10 $/мес | нет |

Главный критерий: не платить сейчас и не делать второй бэкенд. Oracle ARM поддерживает `node:24-alpine` и Caddy (multi-arch), поэтому текущий `deploy/docker-compose.yml` подходит как есть.

## Что даёт Always Free

- до 4 OCPU / 24 ГБ RAM Ampere A1 суммарно; для проекта достаточно **1 OCPU / 6 ГБ**;
- 200 ГБ блочного хранилища суммарно; 50 ГБ под систему и базу — с запасом;
- публичный IPv4 и 10 ТБ исходящего трафика в месяц;
- бесплатно, пока ресурсы в лимитах Always Free.

## Честные ограничения

- **Нужна банковская карта** для верификации. Обычно это временная проверка, но условия зависят от страны и банка.
- **Ёмкость ARM не гарантирована**: при создании можно получить `Out of host capacity`. Помогает смена availability domain, повтор через несколько часов или другой домашний регион.
- **Простой ресурс могут вернуть Oracle**: Always Free compute считается idle, если за 7 дней загрузка CPU/сети/памяти низкая. Для маленького API это реальный риск. Держите бэкапы и внешний uptime-монитор; для боевого продукта с SLA переезжайте на российский платный VPS.
- Нет SLA и поддержки уровня продакшена. Это старт для проверки спроса, а не «бесконечный бесплатный хостинг».
- Одна VM — одна точка отказа. Бэкап базы обязателен.

## 1. Создать VM

1. Зарегистрируйтесь на Oracle Cloud, выберите домашний регион (лучше ближе к аудитории).
2. Compute → Instances → Create instance.
3. Image: **Ubuntu 24.04** (ARM/aarch64). Shape: **VM.Standard.A1.Flex**, 1 OCPU, 6 ГБ RAM.
4. Boot volume: 50 ГБ. Публичный IPv4: assign.
5. SSH-ключ: сгенерируйте локально и сохраните приватную часть.
6. После создания запишите публичный IP.

## 2. Открыть порты

В VCN → Security Lists → Default Security List добавьте ingress:

- TCP 22 из вашего IP (не `0.0.0.0/0`, если можете);
- TCP 80 из `0.0.0.0/0`;
- TCP 443 из `0.0.0.0/0`.

На самой Ubuntu Oracle часто уже стоит REJECT в iptables. Проверьте:

~~~bash
sudo iptables -L INPUT --line-numbers
~~~

Вставьте разрешения **выше** REJECT (обычно позиция 6):

~~~bash
sudo apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y iptables-persistent
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
~~~

Не закрывайте SSH, пока не проверили новый вход в отдельном окне.

## 3. Домен DuckDNS

1. Войдите на [duckdns.org](https://www.duckdns.org/) через GitHub/Google.
2. Создайте поддомен, например `underworld-demo`.
3. Укажите IP виртуалки или обновите запись:

~~~bash
curl "https://www.duckdns.org/update?domains=underworld-demo&token=<TOKEN>&ip=<IP>"
dig +short underworld-demo.duckdns.org
~~~

Должен вернуться IP. DuckDNS бесплатен, но не даёт SLA; для постоянного продукта купите домен и оставьте ту же A-запись.

## 4. Docker

Официальный репозиторий Docker (не `curl | sh`):

~~~bash
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin git
sudo usermod -aG docker $USER
~~~

Выйдите и зайдите снова, проверьте `docker compose version`.

## 5. Код и секреты

Репозиторий может быть приватным. Тогда создайте на сервере read-only deploy key и добавьте его в GitHub → Settings → Deploy keys:

~~~bash
ssh-keygen -t ed25519 -C "underworld-deploy" -f ~/.ssh/underworld_deploy -N ""
cat ~/.ssh/underworld_deploy.pub
# GitHub: Deploy keys → Add deploy key (read-only)
git clone git@github.com:RainShinay/Underworld.git /opt/underworld
~~~

Если репозиторий публичный, достаточно `git clone https://github.com/RainShinay/Underworld.git`.

~~~bash
cd /opt/underworld/deploy
cp .env.example .env
openssl rand -hex 32   # ADMIN_TOKEN
openssl rand -hex 32   # LICENSE_KEY_PEPPER, отдельный секрет
mkdir -p data secrets
chmod 700 secrets
chmod 600 .env
sudo chown -R 1000:1000 data
~~~

Заполните `.env`:

~~~ini
SITE_DOMAIN=underworld-demo.duckdns.org
ACME_EMAIL=you@example.com
SITE_ORIGIN=https://underworld-demo.duckdns.org
ADMIN_TOKEN=<32+ random bytes>
LICENSE_KEY_PEPPER=<32+ random bytes, отдельно от ADMIN_TOKEN>
LICENSE_PRIVATE_KEY_PATH=/run/secrets/license-private.pem
~~~

Ключ Ed25519 для Pro положите в `deploy/secrets/license-private.pem` и выставьте `600`. Без него API работает, но выдача Pro-лицензий вернёт ошибку. `LICENSE_KEY_PEPPER` нужен для хешей ручных ключей; после первой выдачи не меняйте его. Никогда не коммитьте эти секреты.

## 6. Запуск

~~~bash
cd /opt/underworld/deploy
docker compose up -d --build
docker compose ps
docker compose logs -f caddy
curl -fsS https://underworld-demo.duckdns.org/api/health
~~~

Caddy сам получит сертификат. Если TLS не поднялся — проверьте, что 80/443 реально открыты снаружи и A-запись уже обновилась.

## 7. Первая проверка

~~~bash
curl -fsS -X POST https://underworld-demo.duckdns.org/api/auth/register \
  -H 'content-type: application/json' \
  -d '{"email":"you@example.com","password":"correct-horse-battery","name":"You","acceptTerms":true}'

curl -fsS https://underworld-demo.duckdns.org/api/admin/stats \
  -H "authorization: Bearer $ADMIN_TOKEN"
~~~

Проверьте сайт в браузере, регистрацию и вход в приложении с этим API. Не включайте телеметрию «для теста» без согласия.

## 7.1. Первый ключ Pro

1. Откройте `https://underworld-demo.duckdns.org/admin` и войдите с `ADMIN_TOKEN`.
2. В разделе «Ключи» выберите тариф, число устройств и нажмите «Выпустить».
3. Скопируйте ключ сразу: он показывается один раз. В базе остаются только
   хеш, префикс и last4.
4. Соберите установщик с этим API, иначе онлайн-активация не найдёт сервер:

```bash
UNDERWORLD_API_URL=https://underworld-demo.duckdns.org pnpm build:win
```

Ключ `UW-…` активируется в приложении, занимает слот и дальше проверяется
локально. Отзыв закрывает новые активации, но уже выданная лицензия живёт до
срока. Старые `UW1.…` — офлайн-fallback без слотов.

## 8. Бэкапы и мониторинг

Ежедневный онлайн-бэкап (cron, 04:00):

~~~bash
0 4 * * * cd /opt/underworld/deploy && docker compose exec -T api node scripts/backup.mjs >> /var/log/underworld-backup.log 2>&1
~~~

Раз в неделю копируйте `deploy/data/backups/` вне сервера (`scp`, restic, S3). Бэкап на том же диске не спасает от потери VM.

Мониторинг: бесплатный UptimeRobot/Healthchecks на `https://<домен>/api/health` раз в 5 минут. Это же частично показывает, что VM жива.

## 9. Обновление

~~~bash
cd /opt/underworld
git pull
cd deploy
docker compose exec -T api node scripts/backup.mjs
docker compose up -d --build
~~~

Перед обновлением — бэкап. Откат: вернуть предыдущий коммит/тег и пересобрать `api`; схема SQLite идемпотентна.

## 10. Переезд на платный VPS

1. За сутки уменьшите TTL A-записи до 300 секунд.
2. Поднимите Ubuntu 24.04 на новом VPS, повторите шаги 2, 4, 5.
3. Остановите API на Oracle, сделайте свежий бэкап и скопируйте:

~~~bash
cd /opt/underworld/deploy
docker compose exec -T api node scripts/backup.mjs
docker compose stop api
rsync -a data/ secrets/ .env user@new-vps:/opt/underworld/deploy/
~~~

4. На новом сервере: `chown -R 1000:1000 data`, затем `docker compose up -d --build`.
5. Переключите A-запись на новый IP. Старый сервер не выключайте 24–48 часов.
6. Проверьте `/api/health`, вход, регистрацию и выдачу лицензии.

Домен лучше не менять: адрес API зашит в настройках пользователей. Если меняете — предупредите и дайте инструкцию по обновлению `cloudApiUrl`.

## Если Oracle не даёт VM

Не подменяйте бесплатный API сомнительным хостингом с эфемерным диском. Временный план:

1. Сайт — Cloudflare Pages (папка `site/`, без API).
2. Приложение работает локально без аккаунта.
3. API и аккаунты ждут VPS; обещание «облако бесплатно навсегда» не публикуйте.

## Связанное

- [deploy/README.md](../README.md)
- [site/README.md](../../site/README.md)
- [Obsidian: Deployment](../../docs/obsidian/Underworld/05%20Deployment.md)