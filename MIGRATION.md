# Переезд: новый владелец ставит всё у себя

Новый владелец делает всё на СВОЁМ компьютере (Windows), Иван подсказывает по демонстрации экрана.
Бот, ключ ИИ и пароль задаются в панели (Настройки), команд с секретами нет.

---

## Шаг 0. Иван (до начала)
В CMD, папка `D:\Zlata_Happy_day`:
1. `git pull`
2. `npm run off` — старый сайт на паузу, чтобы данные не менялись.
3. `npx wrangler d1 export english-bot --remote --output=backup.sql`
4. Передать `backup.sql` новому владельцу **лично** (флешка / личное сообщение). Там ученики и оплаты — никуда не выкладывать.
5. github.com → репозиторий → **Settings → General → Danger Zone → Transfer ownership** → логин нового владельца.

## Шаг 1. Новый владелец: аккаунты (браузер)
1. **github.com** → Sign up. Сказать Ивану логин. Принять письмо о передаче репозитория (**Accept**).
2. **dash.cloudflare.com** → Sign up (тариф Free).

## Шаг 2. Установить программы (один раз)
1. **Node.js**: nodejs.org → кнопка **LTS** → установить, везде «Next».
2. **Git**: git-scm.com → Download for Windows → установить, везде «Next».
3. Перезагрузить компьютер (или хотя бы закрыть и открыть CMD).

## Шаг 3. Скачать проект
Открыть **CMD** (Пуск → написать `cmd` → Enter) и по одной команде:
1. `cd /d C:\`
2. `git clone https://github.com/ЛОГИН/zlata_happy_day.git`
   (откроется окно входа в GitHub — войти)
3. `cd zlata_happy_day`
4. `npm install`
5. Положить `backup.sql` от Ивана в папку `C:\zlata_happy_day`.

## Шаг 4. Cloudflare
1. `npx wrangler login` → в браузере войти в свой Cloudflare → **Allow**.
2. `npx wrangler d1 create english-bot` → в ответе будет строка `database_id = "…"`, скопировать.
3. `notepad wrangler.toml` → найти строку `database_id = "…"` → заменить на новую → сохранить (Ctrl+S), закрыть.
4. `npx wrangler d1 execute english-bot --remote --file=backup.sql` → на вопрос ответить `y`.
5. `npm run deploy`
   Если спросит про **workers.dev subdomain** — придумать имя латиницей (например `zlata-english`).
   В конце будет адрес сайта: `https://english-bot.ИМЯ.workers.dev`.
6. Удалить `backup.sql` из папки.

## Шаг 5. Сохранить изменения на свой GitHub
1. `git config --global user.name "Имя"`
2. `git config --global user.email "почта@от.гитхаба"`
3. `git commit -am "My Cloudflare database"`
4. `git push`

## Шаг 6. Первый вход на сайт
1. Открыть адрес сайта → придумать **пароль** (от 6 символов).
2. **Настройки → Telegram-бот → Подключить бота**:
   Telegram → **@BotFather** → `/newbot` → имя → ник (кончается на `bot`) → скопировать токен → вставить → «Подключить».
3. **Настройки → Ключ ИИ**: aistudio.google.com/apikey → Create API key → вставить → «Сохранить».
4. **Настройки → Мой Telegram → Подключить** — чтобы бот присылал разборы.
5. Ученикам — новые ссылки: **Ученики → ученик → ссылка**.
6. На телефоне: открыть адрес → «Добавить на главный экран».

## Шаг 7. Иван — убрать старое (когда у владельца всё работает)
1. Свой Cloudflare → Workers & Pages → english-bot → Settings → **Delete**.
2. Через пару дней: Storage & Databases → D1 → english-bot → **Delete**.
3. Удалить свой `backup.sql`.

---

## Потом: как обновлять (если появится новая версия кода)
В CMD: `cd /d C:\zlata_happy_day` → `git pull` → `npm run deploy`.
