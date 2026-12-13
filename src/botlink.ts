import { setConfig } from './config';
import { tg } from './telegram';
import type { Env } from './types';

const COMMANDS = [
  { command: 'lesson', description: 'Что сейчас открыто' },
  { command: 'finish', description: 'Закончить и получить разбор ошибок' },
  { command: 'help', description: 'Помощь' },
];

/** Подключить бота с этим токеном к этому сайту: вебхук, команды, имя бота. */
export async function connectBot(env: Env, origin: string, token: string, opts: { save?: boolean; dropPending?: boolean } = {}) {
  const e = { ...env, BOT_TOKEN: token };
  const me = await tg(e, 'getMe', {});
  if (!me.ok || !me.result?.username) return { ok: false as const, error: 'Telegram не принял токен. Проверь, что скопировал его целиком из @BotFather.' };
  const hook = await tg(e, 'setWebhook', {
    url: `${origin}/webhook`,
    secret_token: env.WEBHOOK_SECRET,
    allowed_updates: ['message'],
    drop_pending_updates: !!opts.dropPending,
  });
  if (!hook.ok) return { ok: false as const, error: `Telegram: ${hook.description ?? 'не удалось подключить'}` };
  await tg(e, 'setMyCommands', { commands: COMMANDS });
  if (opts.save) await setConfig(env, 'bot_token', token);
  await setConfig(env, 'bot_username', me.result.username);
  await setConfig(env, 'webhook_url', `${origin}/webhook`);
  return { ok: true as const, username: me.result.username as string };
}

/** Отвязать бота от сайта: Telegram перестаёт слать сюда сообщения, токен стирается. */
export async function disconnectBot(env: Env) {
  if (env.BOT_TOKEN) await tg(env, 'deleteWebhook', {});
  await setConfig(env, 'bot_token', '');
  await setConfig(env, 'bot_username', null);
  await setConfig(env, 'webhook_url', null);
}
