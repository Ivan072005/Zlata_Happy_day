import { handleApi } from './api';
import { handleUpdate } from './bot';
import { runCron } from './cron';
import { tg } from './telegram';
import type { Env, TgUpdate } from './types';

// Если адрес воркера поменялся (сменили имя на workers.dev или подключили домен),
// при первом открытии панели по новому адресу бот сам переподключается к нему.
let syncedOrigin = '';
async function syncWebhook(env: Env, url: URL): Promise<void> {
  if (!env.BOT_TOKEN || !env.WEBHOOK_SECRET) return;
  if (url.protocol !== 'https:' || /^(localhost|127\.|0\.0\.0\.0)/.test(url.hostname)) return;
  const want = `${url.origin}/webhook`;
  if (syncedOrigin === want) return;
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'webhook_url'").first<{ value: string }>();
  if (row?.value === want) { syncedOrigin = want; return; }
  const info = await tg(env, 'getWebhookInfo', {});
  if (info.ok && info.result?.url !== want) {
    const r = await tg(env, 'setWebhook', { url: want, secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message'] });
    if (!r.ok) return;
  }
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('webhook_url', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(want).run();
  syncedOrigin = want;
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);

    // Пауза: бот молчит, панель не работает, данные и секреты на месте
    if (env.PAUSED === '1') {
      if (url.pathname === '/webhook') return new Response('ok');
      const msg = 'Бот выключен. Включить: npm run on';
      if (url.pathname.startsWith('/api/')) return Response.json({ error: msg }, { status: 503 });
      return new Response(msg, { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }

    // API веб-панели
    if (url.pathname.startsWith('/api/')) {
      ctx.waitUntil(syncWebhook(env, url).catch((e) => console.error('syncWebhook failed', e)));
      return handleApi(req, env);
    }

    // Сюда Telegram присылает сообщения
    if (req.method === 'POST' && url.pathname === '/webhook') {
      if (req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) {
        return new Response('forbidden', { status: 403 });
      }
      const update = (await req.json()) as TgUpdate;
      // Отвечаем Telegram сразу, а сообщение обрабатываем в фоне
      ctx.waitUntil(handleUpdate(update, env).catch((e) => console.error('handleUpdate failed', e)));
      return new Response('ok');
    }

    // Одноразовая настройка: открыть https://<worker>/setup?key=<WEBHOOK_SECRET>
    if (url.pathname === '/setup') {
      if (!env.WEBHOOK_SECRET || url.searchParams.get('key') !== env.WEBHOOK_SECRET) {
        return new Response('forbidden', { status: 403 });
      }
      const webhook = await tg(env, 'setWebhook', {
        url: `${url.origin}/webhook`,
        secret_token: env.WEBHOOK_SECRET,
        allowed_updates: ['message'],
        drop_pending_updates: true,
      });
      if (webhook.ok) {
        await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('webhook_url', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
          .bind(`${url.origin}/webhook`).run();
      }
      const commands = await tg(env, 'setMyCommands', {
        commands: [
          { command: 'lesson', description: 'Что сейчас открыто' },
          { command: 'finish', description: 'Закончить и получить разбор ошибок' },
          { command: 'help', description: 'Помощь' },
        ],
      });
      const me = await tg(env, 'getMe', {});
      if (me.ok) {
        await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('bot_username', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
          .bind(me.result.username)
          .run();
      }
      return Response.json({ webhook, commands, bot: me.result?.username ?? null });
    }

    return new Response('Not found', { status: 404 });
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    if (env.PAUSED === '1') return;
    ctx.waitUntil(runCron(env));
  },
} satisfies ExportedHandler<Env>;
