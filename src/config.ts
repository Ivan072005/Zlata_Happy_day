import type { Env } from './types';

/**
 * Ключи и пароль можно задать прямо в панели (Настройки), без команд wrangler.
 * Значения из панели (таблица settings) важнее секретов Cloudflare.
 * bot_token = '' в панели — бот отвязан, даже если секрет BOT_TOKEN задан.
 */
export async function withConfig(env: Env): Promise<Env> {
  const { results } = await env.DB.prepare(
    "SELECT key, value FROM settings WHERE key IN ('bot_token', 'gemini_key', 'webhook_secret', 'admin_pw_hash')",
  ).all<{ key: string; value: string | null }>();
  const m = new Map(results.map((r) => [r.key, r.value ?? '']));
  let secret = m.get('webhook_secret') || env.WEBHOOK_SECRET || '';
  if (!secret) {
    const b = crypto.getRandomValues(new Uint8Array(24));
    secret = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    await setConfig(env, 'webhook_secret', secret);
  }
  return {
    ...env,
    BOT_TOKEN: m.has('bot_token') ? m.get('bot_token')! : env.BOT_TOKEN || '',
    GEMINI_API_KEY: m.get('gemini_key') || env.GEMINI_API_KEY || '',
    WEBHOOK_SECRET: secret,
    ADMIN_PW_HASH: m.get('admin_pw_hash') || '',
  };
}

export async function setConfig(env: Env, key: string, value: string | null): Promise<void> {
  if (value === null) {
    await env.DB.prepare('DELETE FROM settings WHERE key = ?').bind(key).run();
    return;
  }
  await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind(key, value)
    .run();
}
