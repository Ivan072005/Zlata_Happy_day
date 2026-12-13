# Переезд на GitHub и Cloudflare другого человека

Новому владельцу ничего ставить не нужно — только браузер. Всё техническое делает Иван со своего компьютера.

## Часть 1. Новый владелец (только браузер, ~10 минут)
1. Зарегистрироваться на **github.com** (кнопка Sign up). Сказать Ивану свой логин GitHub.
2. Зарегистрироваться на **dash.cloudflare.com** (Sign up, тариф Free).
3. В Cloudflare: слева **Manage Account → Members → Invite**
   - email: почта Ивана от Cloudflare
   - роль: **Administrator**
   - Invite.
4. В Cloudflare открыть **Workers & Pages**: справа будет **Account ID** — скопировать и отправить Ивану.
   Если попросит выбрать имя (subdomain) — придумать любое, например `zlata-english`.
5. Когда придёт письмо от GitHub «transfer» (после шага Ивана) — нажать **Accept**.
6. Потом в этом репозитории: **Settings → Collaborators → Add people** → логин GitHub Ивана → Add.

Пароли новому владельцу никому сообщать не нужно.

## Часть 2. Иван (CMD, папка `D:\Zlata_Happy_day`)

### 2.1 Копия базы — ДО принятия приглашения в Cloudflare
1. `git pull`
2. `npm run off` — пауза, чтобы данные не менялись.
3. `npx wrangler d1 export english-bot --remote --output=backup.sql`
   (`backup.sql` — ученики и оплаты; никому не отправлять, на GitHub не попадёт)

### 2.2 GitHub
1. github.com → репозиторий → **Settings → Danger Zone → Transfer ownership** → логин нового владельца.
2. Новый владелец принимает (часть 1, шаги 5–6), Ивану приходит приглашение — **Accept**.
3. `git remote set-url origin https://github.com/НОВЫЙ_ЛОГИН/zlata_happy_day.git`

### 2.3 Cloudflare
1. Принять приглашение из письма Cloudflare.
2. В `wrangler.toml` под строкой `main = "src/index.ts"` добавить:
   `account_id = "ACCOUNT_ID_НОВОГО_ВЛАДЕЛЬЦА"`
3. `npx wrangler d1 create english-bot` → новый `database_id` → заменить в `wrangler.toml`.
4. `npx wrangler d1 execute english-bot --remote --file=backup.sql`
   (schema.sql отдельно НЕ запускать)
5. Секреты (по очереди, значение вводить когда спросит):
   - `npx wrangler secret put BOT_TOKEN` (бот тот же — токен из @BotFather)
   - `npx wrangler secret put GEMINI_API_KEY`
   - `npx wrangler secret put ADMIN_PASSWORD`
   - `npx wrangler secret put WEBHOOK_SECRET` (новая длинная строка)
6. `npm run deploy` → новый адрес `https://english-bot.ИМЯ.workers.dev`
7. Открыть новый адрес, войти паролем — бот сам переключится. Проверить учеников, расписание, оплаты, написать боту.
8. `git commit -am "Move to new Cloudflare account"` и `git push`

### 2.4 Старое выключить
1. Старый Cloudflare → Workers & Pages → english-bot → Settings → **Delete** (иначе напоминания уйдут дважды).
2. Через пару дней — старую базу D1 english-bot → Delete.
3. Удалить `backup.sql`.
4. На телефоне: удалить старый значок, открыть новый адрес, «Добавить на главный экран».

Обновления дальше Иван выкладывает как раньше: `git pull` → `npm run deploy` — уже в аккаунт нового владельца.
