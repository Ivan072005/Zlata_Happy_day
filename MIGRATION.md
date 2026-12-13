# Переезд на другой GitHub и другой Cloudflare

Все команды — в CMD из папки проекта (`cd /d D:\Zlata_Happy_day`).

## 1. Код → новый GitHub
1. На новом GitHub: **New repository** → **Private**, ничего не добавлять.
2. `git remote set-url origin https://github.com/НОВЫЙ_АККАУНТ/zlata_happy_day.git`
3. `git push -u origin main` (войти в НОВЫЙ GitHub, если спросит).

## 2. Старый Cloudflare: пауза и копия базы
1. `npm run off` — бот на паузе, чтобы данные не менялись во время переезда.
2. `npx wrangler d1 export english-bot --remote --output=backup.sql`
   `backup.sql` — ученики, расписание, оплаты. Не отправлять никому, на GitHub не попадёт (.gitignore).

## 3. Вход в новый Cloudflare
1. `npx wrangler logout`
2. `npx wrangler login` — войти в НОВЫЙ аккаунт.
3. `npx wrangler whoami` — проверить.

## 4. Новая база
1. `npx wrangler d1 create english-bot` → скопировать новый `database_id`.
2. В `wrangler.toml` заменить старый `database_id` на новый.
3. `npx wrangler d1 execute english-bot --remote --file=backup.sql`
   (schema.sql отдельно НЕ запускать — таблицы уже в копии)

## 5. Секреты и запуск
1. `npx wrangler secret put BOT_TOKEN` (токен из @BotFather, бот тот же)
2. `npx wrangler secret put GEMINI_API_KEY`
3. `npx wrangler secret put ADMIN_PASSWORD`
4. `npx wrangler secret put WEBHOOK_SECRET` (новая длинная строка из латиницы и цифр)
5. `npm run deploy` → новый адрес `https://english-bot.НОВОЕ_ИМЯ.workers.dev`
6. Открыть новый адрес, войти паролем — бот сам переключится на новый адрес.
7. Проверить учеников, расписание, оплаты; написать боту в Telegram.
8. `git commit -am "New Cloudflare database"` и `git push`

## 6. Выключить старое
1. Старый Cloudflare → Workers & Pages → english-bot → Settings → Delete
   (иначе напоминания будут уходить дважды).
2. Через пару дней — старую базу: Storage & Databases → D1 → english-bot → Delete.
3. Удалить `backup.sql` из папки (или убрать в надёжное место).
4. На телефоне Златы: удалить старый значок, открыть новый адрес, «Добавить на главный экран».
