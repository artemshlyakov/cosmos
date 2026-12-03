# Заявки с сайта в Telegram

Сайт отправляет заявку на воркер, воркер рассылает её всем, кто написал боту `/start`.
Токен бота хранится только в секретах воркера, в код сайта он не попадает.

## Установка (один раз, нужен бесплатный аккаунт Cloudflare и Node.js)

```bash
cd worker
npx wrangler login
npx wrangler kv namespace create SUBS
```

Скопируйте выданный `id` в `wrangler.toml` вместо `PASTE_KV_ID_HERE`. Затем:

```bash
npx wrangler secret put BOT_TOKEN
npx wrangler secret put WEBHOOK_SECRET
npx wrangler deploy
```

`BOT_TOKEN` — токен от @BotFather, `WEBHOOK_SECRET` — любая длинная случайная строка (латиница и цифры).
После деплоя Wrangler покажет адрес вида `https://cosmos-leads.<аккаунт>.workers.dev`.

## Подключение бота к воркеру

Подставьте свои значения и выполните один раз:

```bash
curl "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" -d "url=https://cosmos-leads.<аккаунт>.workers.dev/tg" -d "secret_token=<WEBHOOK_SECRET>"
```

После этого каждый, кто напишет боту `/start`, автоматически попадает в список получателей. `/stop` отключает уведомления.
Те, кто писал `/start` до установки вебхука, не сохранились: им нужно написать `/start` ещё раз.

## Подключение сайта

В `main.js` укажите адрес воркера:

```js
const ENDPOINT = 'https://cosmos-leads.<аккаунт>.workers.dev/lead';
```

Когда сайт будет на своём домене, в `wrangler.toml` замените `ALLOW_ORIGIN` на этот домен и выполните `npx wrangler deploy`.
