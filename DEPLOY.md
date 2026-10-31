# Как запустить и поделиться SadParts Prices

Проект — это Node.js-приложение (Next.js). Одного HTML-файла недостаточно: нужны прайсы, API и запись заказов. Готовый пакет — **один ZIP**.

**Скачать из самой программы:** жёлтая кнопка «Скачать ZIP» в шапке, пункт меню «Скачать проект», или адрес `/download`. Файл качается как `sadparts-prices.zip` в папку «Загрузки».

Архив собирается так:

```bash
npm run pack
```

Файл появится в `dist/sadparts-prices.zip`. Его можно положить на Google Диск, Яндекс Диск, почту или флешку.

## Что внутри ZIP

Исходники, `Dockerfile`, шаблоны накладных, демо-прайс. `node_modules` в архив не входит — коллега ставит зависимости у себя (или собирает Docker-образ).

Нужны **Node.js 20+** и npm.

**Порты (чтобы npm и Docker не дрались):**

| Режим | Адрес |
|-------|--------|
| `npm run dev` | http://127.0.0.1:**8880** (Next внутри на 43218) |
| Docker / `npm start` / `start-windows.bat` | http://127.0.0.1:**888** |

Для облака у продакшна можно задать `PORT` (в compose по умолчанию 888).

---

## 1. Windows 11 (ваш случай)

Полная шпаргалка: **[WINDOWS.md](./WINDOWS.md)**.

1. Node.js 20 LTS, установщик **Windows 64-bit (.msi)**, галочка Add to PATH: https://nodejs.org
2. Правый клик по `sadparts-prices.zip` → **Извлечь всё** в `C:\SadParts` (не открывать zip двойным кликом и не запускать bat изнутри архива).
3. Внутри папки дважды кликните **`start-windows.bat`**.
4. В браузере на этом же ПК откроется http://127.0.0.1:888

Превью агента Cursor на `127.0.0.1:888` — это облако, не ваш Win11. Пока bat не запущен локально, обычный Chrome на компьютере ничего не покажет.

Если брандмауэр Windows спросит доступ — разрешите Node.js. SmartScreen: «Подробнее» → выполнить.

macOS / Linux: `npm install && npm run build && npm start`.

Режим разработки (без `build`): `npm run dev` → http://127.0.0.1:8880

Как отдельное окно Chrome: `npm run build` затем `npm run desktop`.

---

## 2. Свой сервер (VPS: Timeweb, Selectel, Beget, любой Ubuntu)

Самый прямой путь — Docker.

```bash
docker compose up -d --build
```

Сайт: `http://IP-сервера:888`. Папка `data/` на диске — прайсы, заказы, фото.

### Красивый домен вроде sadpartsLive.ru

Локально имя `sadpartsLive.ru` **само не появится** — нужен DNS или запись в `hosts`. Схема:

1. Купите/зарегистрируйте домен (REG.RU, Timeweb, Cloudflare…).
2. DNS **A-запись** → публичный IP VPS (где крутится Docker на 888).
3. На сервере nginx или Caddy: `proxy_pass http://127.0.0.1:888` + HTTPS (Certbot / авто-TLS Caddy).
4. Без белого IP / с домашнего ПК: [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) привязывает ваш домен к `http://127.0.0.1:888` без проброса портов.

Только для себя на одном ПК (не для интернета): в `C:\Windows\System32\drivers\etc\hosts` строка `127.0.0.1 sadpartslive.local` — браузер откроет имя, но HTTPS и «уникальная ссылка для клиентов» так не работают.

Без Docker:

```bash
sudo apt update
sudo apt install -y nodejs npm
# лучше Node 20 с https://github.com/nodesource/distributions
npm install
npm run build
PORT=888 npm start
```

Чтобы не падало после выхода из SSH, используйте systemd или `pm2 start scripts/start.mjs --name sadparts`.

Пробросьте порт 888 в файрволе или поставьте nginx:

```nginx
server {
  listen 80;
  server_name parts.example.ru;
  location / {
    proxy_pass http://127.0.0.1:888;
    proxy_set_header Host $host;
    client_max_body_size 80m;
  }
}
```

Потом HTTPS через Certbot (`certbot --nginx`).

---

## 3. Google — два рабочих варианта

### A. Поделиться файлом (самый простой)

1. Загрузите `sadparts-prices.zip` на **Google Диск**.
2. Правый клик → Открыть доступ → «Все, у кого есть ссылка».
3. Коллега скачивает ZIP и запускает как в пункте 1.

Это не «сайт в облаке», а передача программы. Google Sites / Google Drive **не хостят** Node.js.

### B. Сайт в Google Cloud Run (ссылка для коллег)

Нужен аккаунт Google Cloud (есть бесплатный пробный кредит).

1. Установите [Google Cloud SDK](https://cloud.google.com/sdk/docs/install).
2. В папке проекта:

```bash
gcloud auth login
gcloud config set project ВАШ_PROJECT_ID
gcloud run deploy sadparts-prices \
  --source . \
  --region europe-west1 \
  --allow-unauthenticated \
  --port 888 \
  --memory 1Gi \
  --cpu 1
```

Cloud Run соберёт Docker и выдаст URL вида `https://sadparts-prices-xxxxx.run.app`. Эту ссылку можно кинуть коллегам.

Ограничение: диск Cloud Run временный. После «засыпания» сервиса загруженные прайсы могут пропасть. Для постоянной работы лучше свой VPS с томом `data/` или Cloud Run + бакет/диск. Для демо коллегам Cloud Run обычно хватает.

---

## 4. Другие облака

| Куда | Как | Заметка |
|------|-----|---------|
| **Свой VPS + Docker** | `docker compose up -d` | Лучший вариант «навсегда» |
| **Google Cloud Run** | команда выше | Удобная https-ссылка |
| **Render / Fly.io / Railway** | Dockerfile, порт `PORT` | Как Cloud Run |
| **Vercel** | не рекомендуется | Нет постоянного диска под jsonl-прайсы |
| **Cloudflare Tunnel** | см. ниже | Быстро показать свой ПК без белого IP |
| **ngrok** | `ngrok http 888` | То же, нужна регистрация |

Быстрый туннель с вашего компьютера, пока программа запущена:

```bash
npx --yes cloudflared tunnel --url http://127.0.0.1:888
```

В терминале появится `https://….trycloudflare.com` — её можно скинуть коллеге. Работает, пока открыт туннель и запущен `npm start`.

---

## 5. Что сказать коллеге

> Скачай ZIP, поставь Node 20, в папке: `npm install && npm run build && npm start`, открой http://127.0.0.1:888  
> Либо: `docker compose up --build` и тот же адрес.

Ключи Росско и Telegram каждый вставляет в **Настройки** у себя. Боевые ключи в ZIP не кладите.

---

## 6. Почта прайсов — как зацепить ящик в проект

Закреплённый адрес: **`prajsy@sadparts.ru`**. Алиасы поставщиков: `prajsy+armtek@sadparts.ru` и так далее. Адрес зашит в код (`PINNED_PRICE_MAILBOX`), боевые секреты — только в `.env`.

| Переменная | Зачем |
|------------|--------|
| `PRICE_MAILBOX_ADDRESS` | Перекрыть адрес, если не `prajsy@sadparts.ru` |
| `PRICE_MAILBOX_SECRET` | Секрет webhook `POST /api/prices/email/inbound` |
| `PRICE_IMAP_HOST` / `PORT` / `USER` / `PASS` | Снять непрочитанные письма с того же ящика |
| `PRICE_IMAP_TLS` | `1` (по умолчанию) или `0` |

На VPS: скопируйте `.env.example` в `.env`, заполните, перезапустите контейнер (`docker compose up -d`). Compose прокидывает эти переменные в контейнер. Nginx уже должен пропускать тело до 80 МБ (`client_max_body_size 80m`) — прайсы тяжёлые.

Cloudflare Email Routing: правило «Send to webhook» → URL inbound + Bearer. Mailgun: Inbound Parse на тот же URL. Если провайдер умеет только IMAP — секрет webhook не обязателен, достаточно IMAP и кнопки/cron `fetch`.
