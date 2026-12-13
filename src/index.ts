import { handleApi } from './api';
import { handleUpdate } from './bot';
import { connectBot } from './botlink';
import { withConfig } from './config';
import { runCron } from './cron';
import { tg } from './telegram';
import type { Env, TgUpdate } from './types';

// Если адрес воркера поменялся (сменили имя на workers.dev или подключили домен),
// при первом открытии панели по новому адресу бот сам переподключается к нему.
let syncedHook = '';
async function syncWebhook(env: Env, url: URL): Promise<void> {
  if (!env.BOT_TOKEN || !env.WEBHOOK_SECRET) return;
  if (url.protocol !== 'https:' || /^(localhost|127\.|0\.0\.0\.0)/.test(url.hostname)) return;
  const want = `${url.origin}/webhook`;
  const mark = `${want}|${env.BOT_TOKEN.slice(-6)}`;
  if (syncedHook === mark) return;
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'webhook_url'").first<{ value: string }>();
  if (row?.value === want) { syncedHook = mark; return; }
  const info = await tg(env, 'getWebhookInfo', {});
  if (info.ok && info.result?.url !== want) {
    const r = await tg(env, 'setWebhook', { url: want, secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message'] });
    if (!r.ok) return;
  }
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('webhook_url', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(want).run();
  syncedHook = mark;
}

export default {
  async fetch(req: Request, rawEnv: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);

    // Пауза: бот молчит, панель не работает, данные и секреты на месте
    if (rawEnv.PAUSED === '1') {
      if (url.pathname === '/webhook') return new Response('ok');
      const msg = 'Бот выключен. Включить: npm run on';
      if (url.pathname.startsWith('/api/')) return Response.json({ error: msg }, { status: 503 });
      return new Response(msg, { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }

    const known = url.pathname.startsWith('/api/') || url.pathname === '/webhook' || url.pathname === '/setup';
    if (!known) return new Response('Not found', { status: 404 });
    // Ключи из панели (Настройки) поверх секретов Cloudflare
    const env = await withConfig(rawEnv);

    // API веб-панели
    if (url.pathname.startsWith('/api/')) {
      ctx.waitUntil(syncWebhook(env, url).catch((e) => console.error('syncWebhook failed', e)));
      return handleApi(req, env);
    }

    // Сюда Telegram присылает сообщения
    if (url.pathname === '/webhook') {
      if (req.method !== 'POST' || req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) {
        return new Response('forbidden', { status: 403 });
      }
      if (!env.BOT_TOKEN) return new Response('ok'); // бот отвязан
      const update = (await req.json()) as TgUpdate;
      // Отвечаем Telegram сразу, а сообщение обрабатываем в фоне
      ctx.waitUntil(handleUpdate(update, env).catch((e) => console.error('handleUpdate failed', e)));
      return new Response('ok');
    }

    // Старый способ настройки: https://<worker>/setup?key=<WEBHOOK_SECRET>. Теперь проще — Настройки в панели.
    if (!env.WEBHOOK_SECRET || url.searchParams.get('key') !== env.WEBHOOK_SECRET) {
      return new Response('forbidden', { status: 403 });
    }
    const r = await connectBot(env, url.origin, env.BOT_TOKEN, { dropPending: true });
    return Response.json(r);
  },

  async scheduled(_event: ScheduledController, rawEnv: Env, ctx: ExecutionContext): Promise<void> {
    if (rawEnv.PAUSED === '1') return;
    ctx.waitUntil(withConfig(rawEnv).then(runCron));
  },
} satisfies ExportedHandler<Env>;
