import { checkPassword, clearSessionCookie, hashPassword, hasPassword, isAuthed, makeSessionCookie } from './auth';
import { connectBot, disconnectBot } from './botlink';
import { setConfig } from './config';
import * as db from './db';
import { lessonStatus, notifyLessonOpen, wordsUsed } from './lessons';
import { allocate, balance, ensureWeek, mergeDuplicateStudents, getTemplate, getWeek, norm, parse, removeFromSchedules, resetWeek, saveTemplate, saveWeek, type ClassRow } from './schedule';
import { absorbDebts, migrateMarks, paymentWithFreeSlot, studentPrice, summary, SUMMARY_SQL } from './marks';
import { classKey, ledger, migrateLedger } from './ledger';
import { tg } from './telegram';
import { addWeeks, endOfKyivDay, isWeekKey, kyivToMs, slotMs, weekKeyOf, weekRange } from './time';
import { LEVELS, type Env, type Lesson, type Student } from './types';

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const json = (data: unknown, init: ResponseInit = {}) => Response.json(data, init);
const DAY = 24 * 3600 * 1000;

/** Баланс ученика s.id на момент ?1: оплачено − стоимость проведённых уроков. */
const BALANCE = `((SELECT COALESCE(SUM(amount), 0) FROM payments p WHERE p.student_id = s.id) -
  (SELECT COALESCE(SUM(price), 0) FROM classes c WHERE c.student_id = s.id AND c.status = 'planned' AND c.starts_at <= ?1))`;

// ───────── Проверка входных данных ─────────

function str(v: unknown, max: number, required = false): string | null {
  if (v === undefined || v === null || v === '') {
    if (required) throw new HttpError(400, 'Заполни обязательные поля');
    return null;
  }
  if (typeof v !== 'string') throw new HttpError(400, 'Неверный формат данных');
  const s = v.trim();
  if (required && !s) throw new HttpError(400, 'Заполни обязательные поля');
  return s.slice(0, max) || null;
}

function int(v: unknown, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, 'Неверное число');
  return Math.round(n);
}

function level(v: unknown): string {
  if (typeof v !== 'string' || !(LEVELS as readonly string[]).includes(v)) throw new HttpError(400, 'Неверный уровень');
  return v;
}

// ───────── Ссылки ─────────

async function botUsername(env: Env): Promise<string | null> {
  const s = await db.getSettings(env);
  if (s.bot_username) return s.bot_username;
  const me = await tg(env, 'getMe', {});
  if (me.ok && me.result?.username) {
    await db.setSetting(env, 'bot_username', me.result.username);
    return me.result.username;
  }
  return null;
}

async function inviteLink(env: Env, code: string | null): Promise<string | null> {
  if (!code) return null;
  const bot = await botUsername(env);
  return bot ? `https://t.me/${bot}?start=${code}` : null;
}

// ───────── Роутер ─────────

type Handler = (env: Env, req: Request, params: string[], body: any) => Promise<Response>;
const routes: [string, RegExp, Handler][] = [];
const route = (method: string, path: string, h: Handler) =>
  routes.push([method, new RegExp(`^${path.replace(/:id/g, '(\\d+)')}$`), h]);

/** Небольшие обновления структуры базы (выполняются один раз после обновления, сами). */
let migrated = false;
async function migrate(env: Env) {
  if (migrated) return;
  await migrateMarks(env);
  await migrateLedger(env);
  await mergeDuplicateStudents(env);
  migrated = true;
}

export async function handleApi(req: Request, env: Env): Promise<Response> {
  await migrate(env);
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, '') || '/';

  try {
    if (req.method !== 'GET' && !(req.headers.get('content-type') ?? '').includes('application/json')) {
      throw new HttpError(415, 'Нужен JSON');
    }
    const body: any = req.method === 'GET' || req.method === 'DELETE' ? {} : await req.json().catch(() => ({}));

    if (req.method === 'GET' && path === '/status') {
      return json({ needs_password: !hasPassword(env) });
    }
    if (req.method === 'POST' && path === '/login') {
      if (!hasPassword(env)) {
        // Первый вход: введённый пароль становится паролем панели
        const pw = String(body.password ?? '');
        if (pw.length < 6) throw new HttpError(400, 'Придумай пароль подлиннее — хотя бы 6 символов');
        const h = await hashPassword(pw);
        await setConfig(env, 'admin_pw_hash', h);
        return json({ ok: true, created: true }, { headers: { 'set-cookie': await makeSessionCookie({ ...env, ADMIN_PW_HASH: h }) } });
      }
      if (!(await checkPassword(env, String(body.password ?? '')))) {
        await new Promise((r) => setTimeout(r, 1000));
        throw new HttpError(401, 'Неверный пароль');
      }
      return json({ ok: true }, { headers: { 'set-cookie': await makeSessionCookie(env) } });
    }
    if (req.method === 'POST' && path === '/logout') {
      return json({ ok: true }, { headers: { 'set-cookie': clearSessionCookie() } });
    }

    if (!(await isAuthed(env, req))) throw new HttpError(401, 'Нужно войти');

    for (const [method, re, handler] of routes) {
      const m = method === req.method && path.match(re);
      if (m) return await handler(env, req, m.slice(1), body);
    }
    throw new HttpError(404, 'Не найдено');
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, { status: e.status });
    console.error('API error', e);
    return json({ error: 'Ошибка сервера' }, { status: 500 });
  }
}

route('GET', '/me', async () => json({ ok: true }));

// ───────── Главная ─────────

const LESSON_SELECT = `SELECT l.*, t.title AS topic_title, t.vocab AS topic_vocab, st.name AS student_name,
  (SELECT COUNT(*) FROM messages m JOIN sessions x ON x.id = m.session_id WHERE x.lesson_id = l.id AND m.role = 'user') AS messages,
  (SELECT score FROM sessions x WHERE x.lesson_id = l.id AND x.score IS NOT NULL ORDER BY x.id DESC LIMIT 1) AS score
  FROM lessons l LEFT JOIN topics t ON t.id = l.topic_id JOIN students st ON st.id = l.student_id`;

type LessonRow = Lesson & { topic_title: string | null; topic_vocab: string | null; student_name: string; messages: number; score: number | null };

const withStatus = (rows: LessonRow[], t = Date.now()) => rows.map((l) => ({ ...l, status: lessonStatus(l, l.messages, t) }));

route('GET', '/dashboard', async (env) => {
  const t = Date.now();
  const week = weekKeyOf(t);
  await ensureWeek(env, week);
  const [, we] = weekRange(week);
  const [open, upcoming, recent, recentLessons, counts, debts, today, weekClasses, monthPaid] = await Promise.all([
    env.DB.prepare(`${LESSON_SELECT} WHERE l.opens_at <= ?1 AND l.closes_at > ?1 AND st.archived = 0 ORDER BY l.closes_at`).bind(t).all<LessonRow>(),
    env.DB.prepare(`${LESSON_SELECT} WHERE l.opens_at > ?1 AND l.opens_at < ?2 AND st.archived = 0 ORDER BY l.opens_at LIMIT 30`)
      .bind(t, t + 2 * DAY)
      .all<LessonRow>(),
    env.DB.prepare(
      `SELECT x.id, x.student_id, x.finished_at, x.score, x.level, st.name AS student_name, t.title AS topic_title,
        (SELECT COUNT(*) FROM messages m WHERE m.session_id = x.id AND m.role = 'user') AS messages
       FROM sessions x JOIN students st ON st.id = x.student_id LEFT JOIN topics t ON t.id = x.topic_id
       WHERE x.feedback IS NOT NULL ORDER BY x.finished_at DESC LIMIT 10`,
    ).all(),
    env.DB.prepare(`${LESSON_SELECT} WHERE l.closes_at <= ?1 AND l.closes_at > ?2 ORDER BY l.closes_at DESC LIMIT 15`)
      .bind(t, t - 2 * DAY)
      .all<LessonRow>(),
    env.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM students WHERE archived = 0) AS students,
              (SELECT COUNT(*) FROM students WHERE archived = 0 AND tg_id IS NOT NULL) AS linked,
              (SELECT COUNT(*) FROM messages WHERE role = 'user' AND created_at >= ?1) AS messages_7d,
              (SELECT COUNT(DISTINCT student_id) FROM messages WHERE role = 'user' AND created_at >= ?1) AS active_7d`,
    )
      .bind(t - 7 * DAY)
      .first(),
    ledger(env),
    env.DB.prepare(
      `SELECT c.*, s.name AS student_name FROM classes c JOIN students s ON s.id = c.student_id
       WHERE c.starts_at >= ?1 AND c.starts_at < ?2 ORDER BY c.starts_at`,
    )
      .bind(t - 3 * 3600 * 1000, we)
      .all<ClassRow & { student_name: string }>(),
    env.DB.prepare("SELECT student_id, price, id FROM classes WHERE week = ? AND status = 'planned'").bind(week).all<{ student_id: number; price: number; id: number }>(),
    env.DB.prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE paid_at >= ?').bind(t - 30 * DAY).first<{ total: number }>(),
  ]);
  const todayEnd = endOfKyivDay(t);
  const upcomingClasses = today.results.filter((c) => c.ends_at > t);
  const names = await env.DB.prepare('SELECT id, name FROM students WHERE archived = 0').all<{ id: number; name: string }>();
  const debtList = names.results
    .map((n) => ({ id: n.id, name: n.name, ...(debts.students.get(n.id) ?? { debt_count: 0, debt_sum: 0 }) }))
    .filter((x) => x.debt_count > 0)
    .sort((a, b) => b.debt_sum - a.debt_sum);
  return json({
    open: withStatus(open.results, t),
    upcoming: withStatus(upcoming.results, t),
    recent_lessons: withStatus(recentLessons.results, t),
    recent_feedback: recent.results,
    debts: debtList,
    classes_next: upcomingClasses.slice(0, 12).map((c) => ({ ...c, today: c.starts_at < todayEnd })),
    week: {
      key: week,
      lessons: weekClasses.results.length,
      expected: weekClasses.results.reduce((a, c) => a + c.price, 0),
    },
    paid_30d: monthPaid?.total ?? 0,
    counts,
  });
});

// ───────── Ученики ─────────

route('GET', '/students', async (env) => {
  const t = Date.now();
  const { results } = await env.DB.prepare(
    `SELECT s.id, s.name, s.level, s.note, s.archived, s.tg_id IS NOT NULL AS linked, s.tg_username,
       (SELECT MAX(created_at) FROM messages m WHERE m.student_id = s.id AND m.role = 'user') AS last_active,
       (SELECT COUNT(*) FROM messages m WHERE m.student_id = s.id AND m.role = 'user' AND m.created_at >= ?1) AS messages_7d,
       (SELECT ROUND(AVG(score), 1) FROM sessions x WHERE x.student_id = s.id AND x.score IS NOT NULL) AS avg_score,
       (SELECT COUNT(*) FROM lessons l WHERE l.student_id = s.id AND l.opens_at <= ?2 AND l.closes_at > ?2) AS open_lessons,
       (SELECT MIN(opens_at) FROM lessons l WHERE l.student_id = s.id AND l.opens_at > ?2) AS next_lesson_at,

       (SELECT MIN(starts_at) FROM classes c WHERE c.student_id = s.id AND c.status = 'planned' AND c.starts_at > ?2) AS next_class_at
     FROM students s ORDER BY s.archived, s.name COLLATE NOCASE`,
  )
    .bind(t - 7 * DAY, t)
    .all();
  const lg = await ledger(env);
  return json({
    students: (results as any[]).map((r) => {
      const x = lg.students.get(r.id);
      return { ...r, prepaid: x?.prepaid ?? 0, debt_count: x?.debt_count ?? 0, debt_sum: x?.debt_sum ?? 0 };
    }),
  });
});

route('POST', '/students', async (env, _req, _p, body) => {
  const lvl = level(body.level ?? 'B1');
  const names: string[] = Array.isArray(body.names)
    ? body.names.map((n: unknown) => str(n, 80)).filter(Boolean)
    : [str(body.name, 80, true)!];
  if (!names.length) throw new HttpError(400, 'Добавь хотя бы одно имя');
  if (names.length > 100) throw new HttpError(400, 'Не больше 100 за раз');
  const note = str(body.note, 500);
  // Одного ученика создаём без ссылки (её генерируют кнопкой), списком — сразу со ссылками
  const bulk = Array.isArray(body.names);
  const created: { id: number; name: string; invite_link: string | null }[] = [];
  for (const name of names) {
    const code = bulk ? db.randomCode() : null;
    const res = await env.DB.prepare('INSERT INTO students (name, note, level, invite_code, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(name, bulk ? null : note, lvl, code, Date.now())
      .run();
    created.push({ id: Number(res.meta.last_row_id), name, invite_link: await inviteLink(env, code) });
  }
  return json({ ids: created.map((c) => c.id), students: created });
});

route('GET', '/students/:id', async (env, _req, [id]) => {
  const s = await db.getStudent(env, Number(id));
  if (!s) throw new HttpError(404, 'Ученик не найден');
  const t = Date.now();

  const [lessons, sessions, texts, agg] = await Promise.all([
    env.DB.prepare(`${LESSON_SELECT} WHERE l.student_id = ? ORDER BY l.opens_at DESC LIMIT 200`).bind(s.id).all<LessonRow>(),
    env.DB.prepare(
      `SELECT x.id, x.lesson_id, x.started_at, x.finished_at, x.score, x.level, x.feedback IS NOT NULL AS has_feedback, t.title AS topic_title,
         (SELECT COUNT(*) FROM messages m WHERE m.session_id = x.id AND m.role = 'user') AS messages
       FROM sessions x LEFT JOIN topics t ON t.id = x.topic_id WHERE x.student_id = ? ORDER BY x.id DESC LIMIT 100`,
    )
      .bind(s.id)
      .all<{ id: number; score: number | null; finished_at: number | null; started_at: number; messages: number }>(),
    env.DB.prepare(
      `SELECT x.lesson_id, m.content FROM messages m JOIN sessions x ON x.id = m.session_id
       WHERE x.student_id = ? AND m.role = 'user' AND x.lesson_id IS NOT NULL`,
    )
      .bind(s.id)
      .all<{ lesson_id: number; content: string }>(),
    env.DB.prepare(
      `SELECT COUNT(*) AS messages, MAX(created_at) AS last_active,
         (SELECT COUNT(*) FROM messages WHERE student_id = ?1 AND role = 'user' AND created_at >= ?2) AS messages_7d
       FROM messages WHERE student_id = ?1 AND role = 'user'`,
    )
      .bind(s.id, t - 7 * DAY)
      .first<{ messages: number; last_active: number | null; messages_7d: number }>(),
  ]);

  const byLesson = new Map<number, string[]>();
  for (const r of texts.results) {
    if (!byLesson.has(r.lesson_id)) byLesson.set(r.lesson_id, []);
    byLesson.get(r.lesson_id)!.push(r.content);
  }
  const ls = withStatus(lessons.results, t).map((l) => ({ ...l, words: wordsUsed(l.topic_vocab, byLesson.get(l.id) ?? []) }));

  const past = ls.filter((l) => l.status !== 'upcoming' && l.status !== 'open');
  const scored = sessions.results.filter((x) => x.score !== null);
  const allWords = ls.flatMap((l) => (l.status === 'upcoming' ? [] : l.words));

  // Финансы: отметки «как в заметках» + уроки из расписания (без автоматического подсчёта оплаты)
  await ensureWeek(env, weekKeyOf(t));
  const [classes, payments, sum, price] = await Promise.all([
    env.DB.prepare("SELECT * FROM classes WHERE student_id = ? AND status = 'planned' ORDER BY starts_at DESC LIMIT 40").bind(s.id).all<ClassRow>(),
    env.DB.prepare(
      'SELECT p.*, (SELECT COUNT(*) FROM lesson_marks m WHERE m.payment_id = p.id) AS used FROM payments p WHERE student_id = ? ORDER BY paid_at DESC, id DESC LIMIT 100',
    )
      .bind(s.id)
      .all(),
    ledger(env, { studentIds: [s.id] }),
    studentPrice(env, s.id),
  ]);
  const lgS = sum.students.get(s.id);
  const paidIds = new Set([...sum.status.values()].map((v) => v.payment_id).filter((x) => x !== null));

  return json({
    finance: {
      prepaid: lgS?.prepaid ?? 0,
      debt_count: lgS?.debt_count ?? 0,
      debt_sum: lgS?.debt_sum ?? 0,
      debt_dates: lgS?.debt_dates ?? [],
      debt_cancel: lgS?.debt_cancel ?? [],
      price: lgS?.price || price,
      classes: classes.results,
      // пакеты + оплаты за уроки, которых больше нет (урок перенесли) — их видно и можно убрать
      payments: (payments.results as any[]).filter((p) => !p.class_key || !paidIds.has(p.id)),
    },
    student: { ...s, invite_code: undefined, invite_link: await inviteLink(env, s.invite_code) },
    stats: {
      lessons_done: past.filter((l) => l.status === 'done').length,
      lessons_partial: past.filter((l) => l.status === 'partial').length,
      lessons_missed: past.filter((l) => l.status === 'missed').length,
      lessons_total: past.length,

      messages: agg?.messages ?? 0,
      messages_7d: agg?.messages_7d ?? 0,
      last_active: agg?.last_active ?? null,
      conversations: sessions.results.length,
      avg_score: scored.length ? Math.round((scored.reduce((a, x) => a + x.score!, 0) / scored.length) * 10) / 10 : null,
      scores: scored
        .slice(0, 15)
        .reverse()
        .map((x) => ({ at: x.finished_at ?? x.started_at, score: x.score })),
      words_used: allWords.filter((w) => w.used).length,
      words_total: allWords.length,
    },
    lessons: ls,
    sessions: sessions.results,
  });
});

route('PATCH', '/students/:id', async (env, _req, [id], body) => {
  const s = await db.getStudent(env, Number(id));
  if (!s) throw new HttpError(404, 'Ученик не найден');
  const upd: Partial<Student> = {};
  if ('name' in body) upd.name = str(body.name, 80, true)!;
  if ('note' in body) upd.note = str(body.note, 500);
  if ('level' in body) upd.level = level(body.level);
  if ('corrections' in body) upd.corrections = body.corrections === 'inline' ? 'inline' : 'end';
  if ('free_practice' in body) upd.free_practice = body.free_practice ? 1 : 0;
  if ('archived' in body) upd.archived = body.archived ? 1 : 0;
  const keys = Object.keys(upd);
  if (keys.length) {
    await env.DB.prepare(`UPDATE students SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .bind(...keys.map((k) => (upd as any)[k]), s.id)
      .run();
  }
  return json({ ok: true });
});

/** Удалить учеников: всё про них и их часы в графиках (часы становятся свободными). */
async function deleteStudents(env: Env, ids: number[]) {
  if (!ids.length) return 0;
  const ph = ids.map(() => '?').join(',');
  const { results } = await env.DB.prepare(`SELECT id, name FROM students WHERE id IN (${ph})`).bind(...ids).all<{ id: number; name: string }>();
  if (!results.length) return 0;
  const found = results.map((r) => r.id);
  const fph = found.map(() => '?').join(',');
  await env.DB.batch(
    ['messages', 'sessions', 'lessons', 'classes', 'payments', 'lesson_marks', 'past_lessons'].map((t) =>
      env.DB.prepare(`DELETE FROM ${t} WHERE student_id IN (${fph})`).bind(...found),
    ),
  );
  for (const id of found) await env.DB.prepare("DELETE FROM cancel_charges WHERE class_key LIKE ? || '|%'").bind(id).run();
  // Убрать из графиков раньше, чем удалить учеников (иначе пересборка создаст их заново)
  await env.DB.prepare(`DELETE FROM students WHERE id IN (${fph})`).bind(...found).run();
  const others = await env.DB.prepare('SELECT name FROM students').all<{ name: string }>();
  const still = new Set(others.results.map((o) => norm(o.name)));
  await removeFromSchedules(env, results.map((r) => r.name).filter((n) => !still.has(norm(n))));
  return found.length;
}

route('POST', '/students/delete', async (env, _req, _p, body) => {
  const ids = (Array.isArray(body.ids) ? body.ids : []).map((x: unknown) => int(x, 1, 1e9)).slice(0, 500);
  return json({ deleted: await deleteStudents(env, ids) });
});

route('DELETE', '/students/:id', async (env, _req, [id]) => {
  await deleteStudents(env, [Number(id)]);
  return json({ ok: true });
});

/** Сгенерировать новую ссылку-приглашение. Если Telegram уже привязан — отвязывает его. */
route('POST', '/students/:id/invite', async (env, _req, [id]) => {
  const s = await db.getStudent(env, Number(id));
  if (!s) throw new HttpError(404, 'Ученик не найден');
  const code = db.randomCode();
  await env.DB.prepare(
    'UPDATE students SET invite_code = ?, tg_id = NULL, tg_username = NULL, tg_name = NULL, linked_at = NULL, current_session = NULL WHERE id = ?',
  )
    .bind(code, s.id)
    .run();
  const link = await inviteLink(env, code);
  if (!link) throw new HttpError(500, 'Бот не подключён. Подключи его в Настройках → «Telegram-бот»');
  return json({ invite_link: link });
});

// ───────── Темы ─────────

route('GET', '/topics', async (env) => {
  const { results } = await env.DB.prepare(
    `SELECT t.*, (SELECT COUNT(*) FROM lessons l WHERE l.topic_id = t.id) AS lessons FROM topics t ORDER BY t.active DESC, t.title COLLATE NOCASE`,
  ).all();
  return json({ topics: results });
});

route('POST', '/topics', async (env, _req, _p, body) => {
  const res = await env.DB.prepare('INSERT INTO topics (title, scenario, vocab, created_at) VALUES (?, ?, ?, ?)')
    .bind(str(body.title, 80, true), str(body.scenario, 2000, true), str(body.vocab, 500), Date.now())
    .run();
  return json({ id: Number(res.meta.last_row_id) });
});

route('PATCH', '/topics/:id', async (env, _req, [id], body) => {
  await env.DB.prepare('UPDATE topics SET title = ?, scenario = ?, vocab = ?, active = ? WHERE id = ?')
    .bind(str(body.title, 80, true), str(body.scenario, 2000, true), str(body.vocab, 500), body.active === false ? 0 : 1, Number(id))
    .run();
  return json({ ok: true });
});

route('DELETE', '/topics/:id', async (env, _req, [id]) => {
  const used = await db.count(env, 'SELECT COUNT(*) AS n FROM lessons WHERE topic_id = ?', Number(id));
  if (used) {
    await env.DB.prepare('UPDATE topics SET active = 0 WHERE id = ?').bind(Number(id)).run();
    return json({ hidden: true });
  }
  await env.DB.prepare('DELETE FROM topics WHERE id = ?').bind(Number(id)).run();
  return json({ deleted: true });
});

// ───────── Занятия ─────────

function lessonFields(body: any) {
  const opens = int(body.opens_at, 0, 1e14);
  const closes = int(body.closes_at, 0, 1e14);
  if (closes <= opens) throw new HttpError(400, 'Время окончания должно быть позже начала');
  if (closes - opens > 31 * DAY) throw new HttpError(400, 'Занятие не может длиться больше месяца');
  return {
    topic_id: body.topic_id ? int(body.topic_id, 1, 1e9) : null,
    level: body.level ? level(body.level) : null,
    instructions: str(body.instructions, 1000),
    opens_at: opens,
    closes_at: closes,
    min_messages: int(body.min_messages ?? 10, 1, 200),
  };
}

route('POST', '/lessons', async (env, _req, _p, body) => {
  const student = await db.getStudent(env, int(body.student_id, 1, 1e9));
  if (!student) throw new HttpError(404, 'Ученик не найден');
  const f = lessonFields(body);
  const repeat = int(body.repeat_weeks ?? 0, 0, 20);
  const t = Date.now();
  const settings = await db.getSettings(env);

  const ids: number[] = [];
  for (let i = 0; i <= repeat; i++) {
    const opens = f.opens_at + i * 7 * DAY;
    const closes = f.closes_at + i * 7 * DAY;
    const res = await env.DB.prepare(
      `INSERT INTO lessons (student_id, topic_id, level, instructions, opens_at, closes_at, min_messages, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(student.id, f.topic_id, f.level, f.instructions, opens, closes, f.min_messages, t)
      .run();
    ids.push(Number(res.meta.last_row_id));
  }

  // Если занятие уже открыто — сразу уведомляем ученика
  if (f.opens_at <= t && f.closes_at > t) {
    await env.DB.prepare('UPDATE lessons SET notified = 1 WHERE id = ?').bind(ids[0]).run();
    const lesson = await db.getLesson(env, ids[0]);
    if (lesson && settings.notify_lesson_open) await notifyLessonOpen(env, student, lesson);
  }
  return json({ ids });
});

route('PATCH', '/lessons/:id', async (env, _req, [id], body) => {
  const lesson = await db.getLesson(env, Number(id));
  if (!lesson) throw new HttpError(404, 'Занятие не найдено');
  const f = lessonFields(body);
  const notified = f.opens_at > Date.now() ? 0 : lesson.notified;
  await env.DB.prepare(
    'UPDATE lessons SET topic_id = ?, level = ?, instructions = ?, opens_at = ?, closes_at = ?, min_messages = ?, notified = ? WHERE id = ?',
  )
    .bind(f.topic_id, f.level, f.instructions, f.opens_at, f.closes_at, f.min_messages, notified, lesson.id)
    .run();
  return json({ ok: true });
});

route('DELETE', '/lessons/:id', async (env, _req, [id]) => {
  await env.DB.prepare('DELETE FROM lessons WHERE id = ?').bind(Number(id)).run();
  return json({ ok: true });
});

// ───────── Постоянный график и уроки ─────────

route('GET', '/template', async (env) => {
  const tpl = await getTemplate(env);
  return json({ text: tpl?.text ?? '', updated_at: tpl?.created_at ?? null });
});

route('PUT', '/template', async (env, _req, _p, body) => {
  const text = str(body.text, 20000) ?? '';
  const { errors } = parse(text);
  if (errors.length) return json({ error: `Есть ошибки в строках: ${errors.map((e) => e.line).join(', ')}`, errors }, { status: 400 });
  // Кого убрали из постоянного графика (были в старом, нет в новом)
  const names = (t: string) => new Set(parse(t).items.filter((i) => i.kind === 'lesson' && i.name).map((i) => norm(i.name!)));
  const old = await getTemplate(env);
  const now = names(text);
  const removed = old ? [...names(old.text)].filter((n) => !now.has(n)) : [];
  const res = await saveTemplate(env, text, body.apply === 'next' ? 'next' : 'this');
  // «Удалить везде»: убранные из графика ученики удаляются из всех недель, оплат и списка учеников
  let deleted = 0;
  if (body.remove_missing && removed.length) {
    const { results } = await env.DB.prepare('SELECT id, name FROM students').all<{ id: number; name: string }>();
    deleted = await deleteStudents(env, results.filter((r) => removed.includes(norm(r.name))).map((r) => r.id));
  }
  return json({ ...res, deleted });
});

route('GET', '/week', async (env, req) => {
  const url = new URL(req.url);
  const week = url.searchParams.get('week') || weekKeyOf(Date.now());
  if (!isWeekKey(week)) throw new HttpError(400, 'Неверная неделя');
  const wt = await getWeek(env, week);
  const [, end] = weekRange(week);
  const { results } = await env.DB.prepare(
    `SELECT c.*, s.name AS student_name FROM classes c JOIN students s ON s.id = c.student_id WHERE c.week = ? ORDER BY c.starts_at`,
  )
    .bind(week)
    .all<ClassRow & { student_name: string }>();

  const lg = await ledger(env, { studentIds: [...new Set(results.map((c) => c.student_id))] });
  // Строки текста недели + оплата для уроков (сопоставляем по имени и времени)
  const byKey = new Map(results.map((c) => [`${norm(c.student_name)}|${c.starts_at}`, c]));
  const items = wt
    ? parse(wt.text).items.map((it) => {
        if (it.kind !== 'lesson' || !it.name) return it;
        const c = byKey.get(`${norm(it.name)}|${slotMs(week, it.day, it.start)}`);
        const st = c ? lg.status.get(classKey(c.student_id, c.starts_at)) : null;
        const k = c ? classKey(c.student_id, c.starts_at) : '';
        return {
          ...it,
          class_id: c?.id ?? null,
          student_id: c?.student_id ?? null,
          starts_at: c?.starts_at ?? null,
          pay: st?.pay ?? null,
          charge: !!(c && lg.charged.has(k)), // отменён, но платный
        };
      })
    : [];
  const planned = results.filter((c) => c.status === 'planned');
  const tpl = await getTemplate(env);
  return json({
    week,
    prev: addWeeks(week, -1),
    next: addWeeks(week, 1),
    current: weekKeyOf(Date.now()),
    has_template: !!tpl,
    // кто в какой час по постоянному графику — чтобы понять, какая это «София»
    tpl_names: tpl ? parse(tpl.text).items.filter((i) => i.kind === 'lesson' && !i.cancelled).map((i) => ({ day: i.day, start: i.start, name: i.name, price: i.price })) : [],
    text: wt?.text ?? '',
    edited: !!wt?.edited,
    updated_at: wt?.updated_at ?? null,
    items,
    totals: {
      lessons: planned.length,
      expected: planned.reduce((a, c) => a + c.price, 0),
      cancelled: results.length - planned.length,
    },
  });
});

route('PUT', '/week', async (env, _req, _p, body) => {
  if (!isWeekKey(body.week)) throw new HttpError(400, 'Неверная неделя');
  const text = str(body.text, 20000) ?? '';
  const { errors } = parse(text);
  if (errors.length) return json({ error: `Есть ошибки в строках: ${errors.map((e) => e.line).join(', ')}`, errors }, { status: 400 });
  return json(await saveWeek(env, body.week, text));
});

route('POST', '/week/reset', async (env, _req, _p, body) => {
  if (!isWeekKey(body.week)) throw new HttpError(400, 'Неверная неделя');
  await resetWeek(env, body.week);
  return json({ ok: true });
});

// ───────── Оплаты ─────────

/** Отчёт за период (для печати / PDF): уроки по дням, статусы оплаты, поступления денег. */
route('GET', '/report', async (env, req) => {
  const url = new URL(req.url);
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const fromS = url.searchParams.get('from') ?? '', toS = url.searchParams.get('to') ?? '';
  if (!iso.test(fromS) || !iso.test(toS) || fromS > toS) throw new HttpError(400, 'Неверный период');
  const sid = Number(url.searchParams.get('student')) || 0;
  const [fy, fm, fd] = fromS.split('-').map(Number);
  const [ty, tm, td] = toS.split('-').map(Number);
  const from = kyivToMs(fy, fm, fd), to = kyivToMs(ty, tm, td + 1);
  // недели периода должны быть созданы (не дальше месяца вперёд)
  for (let w = weekKeyOf(from), n = 0; w <= weekKeyOf(Math.min(to - 1, Date.now() + 35 * 864e5)) && n < 60; w = addWeeks(w, 1), n++) await ensureWeek(env, w);
  const f = sid ? ' AND c.student_id = ?' : '';
  const { results: classes } = await env.DB.prepare(
    `SELECT c.student_id, c.starts_at, c.ends_at, c.price, c.status, s.name FROM classes c JOIN students s ON s.id = c.student_id
     WHERE c.starts_at >= ? AND c.starts_at < ?${f} ORDER BY c.starts_at, s.name`,
  )
    .bind(...(sid ? [from, to, sid] : [from, to]))
    .all<{ student_id: number; starts_at: number; ends_at: number; price: number; status: string; name: string }>();
  const { results: pays } = await env.DB.prepare(
    `SELECT p.id, p.student_id, p.amount, p.lessons, p.class_key, p.note, p.paid_at, s.name FROM payments p JOIN students s ON s.id = p.student_id
     WHERE p.paid_at >= ? AND p.paid_at < ?${sid ? ' AND p.student_id = ?' : ''} ORDER BY p.paid_at, p.id`,
  )
    .bind(...(sid ? [from, to, sid] : [from, to]))
    .all<{ id: number; student_id: number; amount: number; lessons: number | null; class_key: string | null; note: string | null; paid_at: number; name: string }>();
  const lg = await ledger(env, sid ? { studentIds: [sid] } : {});
  const lessons = classes.map((c) => {
    const k = classKey(c.student_id, c.starts_at);
    return { ...c, pay: lg.status.get(k)?.pay ?? null, charge: lg.charged.has(k) };
  });
  const ids = [...new Set([...lessons.map((l) => l.student_id), ...pays.map((p) => p.student_id)])];
  const totals = ids.map((id) => {
    const x = lg.students.get(id);
    return { student_id: id, debt_count: x?.debt_count ?? 0, debt_sum: x?.debt_sum ?? 0, prepaid: x?.prepaid ?? 0 };
  });
  return json({ from: fromS, to: toS, lessons, payments: pays, totals, now: Date.now() });
});

/** Оплаты: кто сколько не оплатил (с датами) и у кого уроки наперёд. */
route('GET', '/payments-board', async (env) => {
  const [studs, pays, lg] = await Promise.all([
    env.DB.prepare('SELECT id, name FROM students WHERE archived = 0 ORDER BY name COLLATE NOCASE').all<{ id: number; name: string }>(),
    env.DB.prepare('SELECT id, student_id, amount, lessons, note, paid_at FROM payments WHERE class_key IS NULL ORDER BY paid_at DESC, id DESC').all<{
      id: number; student_id: number; amount: number; lessons: number | null; note: string | null; paid_at: number;
    }>(),
    ledger(env),
  ]);
  const out = studs.results.map((st) => {
    const x = lg.students.get(st.id);
    return {
      id: st.id,
      name: st.name,
      price: x?.price ?? 0,
      debt_count: x?.debt_count ?? 0,
      debt_sum: x?.debt_sum ?? 0,
      debt_dates: x?.debt_dates ?? [],
      debt_cancel: x?.debt_cancel ?? [],
      prepaid: x?.prepaid ?? 0,
      packs: x?.packs ?? [],
      packages: pays.results.filter((p) => p.student_id === st.id),
    };
  });
  const hid = await env.DB.prepare("SELECT value FROM settings WHERE key = 'hidden_packs'").first<{ value: string }>();
  let hidden: number[] = [];
  try { hidden = JSON.parse(hid?.value ?? '[]'); } catch { /* пусто */ }
  return json({ students: out, pay_from: lg.payFrom || null, hidden_packs: hidden });
});

/** Убрать закончившийся пакет из «Оплат» (оплата остаётся, уроки — оплачены). hide = false — вернуть. */
route('POST', '/packs/hide', async (env, _req, _p, body) => {
  const id = int(body.payment_id, 1, 1e12);
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'hidden_packs'").first<{ value: string }>();
  let list: number[] = [];
  try { list = JSON.parse(row?.value ?? '[]'); } catch { /* пусто */ }
  list = list.filter((x) => x !== id);
  if (body.hide !== false) list.push(id);
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('hidden_packs', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(JSON.stringify(list.slice(-500))).run();
  return json({ ok: true });
});

/** Вернуть учёт оплат «с самого начала» (отменить «Очистить»). */
route('POST', '/pay-from/reset', async (env) => {
  await env.DB.prepare("DELETE FROM settings WHERE key = 'pay_from'").run();
  return json({ ok: true });
});

/** «✓ Оплатил(а)» на уроке: оплата ровно за этот урок (или снять её). */
route('POST', '/lesson-pay', async (env, _req, _p, body) => {
  const sid = int(body.student_id, 1, 1e9);
  const startsAt = int(body.starts_at, 0, 1e14);
  const key = classKey(sid, startsAt);
  // Отменённый урок: charge = true → «должен оплатить», false → «без оплаты» (снимает и оплату)
  if (typeof body.charge === 'boolean') {
    await env.DB.prepare(body.charge ? 'INSERT OR IGNORE INTO cancel_charges (class_key, created_at) VALUES (?, ?)' : 'DELETE FROM cancel_charges WHERE class_key = ?')
      .bind(...(body.charge ? [key, Date.now()] : [key]))
      .run();
    if (!body.charge) await env.DB.prepare('DELETE FROM payments WHERE class_key = ?').bind(key).run();
    if (body.paid === undefined) return json({ ok: true });
  }
  if (body.paid === false) {
    await env.DB.prepare('DELETE FROM payments WHERE class_key = ?').bind(key).run();
    return json({ ok: true });
  }
  const c = await env.DB.prepare("SELECT price FROM classes WHERE student_id = ? AND starts_at = ? AND status IN ('planned', 'cancelled')").bind(sid, startsAt).first<{ price: number }>();
  if (!c) throw new HttpError(404, 'Урок не найден');
  const exists = await env.DB.prepare('SELECT id FROM payments WHERE class_key = ?').bind(key).first();
  if (!exists) {
    await env.DB.prepare('INSERT INTO payments (student_id, amount, lessons, lesson_price, class_key, paid_at, created_at) VALUES (?, ?, 1, ?, ?, ?, ?)')
      .bind(sid, c.price, c.price || null, key, Date.now(), Date.now())
      .run();
  }
  return json({ ok: true });
});

/**
 * Перенос из бумажных заметок: «оплачено N уроков, прошли такие-то даты» и «долг за такие-то даты».
 * Даты, которые уже есть в панели (урок в расписании), не дублируются — их закроет пакет.
 */
route('POST', '/import-notes', async (env, _req, _p, body) => {
  const items = Array.isArray(body.items) ? body.items.slice(0, 200) : [];
  const now = Date.now();
  const out: { name: string; lessons: number; past: number; in_panel: number }[] = [];
  const isoOk = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  for (const it of items) {
    let sid = it.student_id ? int(it.student_id, 1, 1e9) : 0;
    const name = str(it.name, 80);
    if (!sid) {
      if (!name) continue;
      const ex = await env.DB.prepare('SELECT id FROM students WHERE name = ?').bind(name).first<{ id: number }>();
      sid = ex?.id ?? Number((await env.DB.prepare("INSERT INTO students (name, level, created_at) VALUES (?, 'B1', ?)").bind(name, now).run()).meta.last_row_id);
    }
    const price = it.price ? int(it.price, 0, 1e6) : 0;
    const lessons = it.lessons ? int(it.lessons, 0, 500) : 0;
    const used: string[] = (Array.isArray(it.used) ? it.used : []).filter(isoOk).slice(0, 300);
    const debts: string[] = (Array.isArray(it.debts) ? it.debts : []).filter(isoOk).slice(0, 300);
    let pastN = 0, inPanel = 0;
    const taken = new Set<number>();
    const place = async (iso: string, closeDirect: boolean, n: number) => {
      const [y, m, d] = iso.split('-').map(Number);
      const from = kyivToMs(y, m, d), to = kyivToMs(y, m, d + 1);
      const { results } = await env.DB.prepare(
        "SELECT starts_at FROM classes WHERE student_id = ? AND starts_at >= ? AND starts_at < ? AND status IN ('planned', 'cancelled') ORDER BY starts_at",
      ).bind(sid, from, to).all<{ starts_at: number }>();
      const c = results.find((r) => !taken.has(r.starts_at));
      if (c) {
        // урок уже есть в панели: по заметкам он из пакета — убрать отдельную отметку «✓ Оплатил(а)»
        taken.add(c.starts_at);
        if (closeDirect) await env.DB.prepare('DELETE FROM payments WHERE class_key = ?').bind(classKey(sid, c.starts_at)).run();
        inPanel++;
        return;
      }
      await env.DB.prepare('INSERT INTO past_lessons (student_id, at, price, created_at) VALUES (?, ?, ?, ?)')
        .bind(sid, kyivToMs(y, m, d, 12, n), price, now)
        .run();
      pastN++;
    };
    let n = 0;
    for (const iso of used) await place(iso, lessons > 0, n++);
    for (const iso of debts) await place(iso, false, n++);
    // «✓ Оплатил(а)» на уроках в расписании — по заметкам это уроки из пакета: пусть их закроет пакет
    if (lessons > 0 && it.absorb !== false) {
      const { results } = await env.DB.prepare('SELECT class_key FROM payments WHERE student_id = ? AND class_key IS NOT NULL').bind(sid).all<{ class_key: string }>();
      for (const r of results) {
        const startsAt = Number(r.class_key.split('|')[1]);
        const c = await env.DB.prepare('SELECT status FROM classes WHERE student_id = ? AND starts_at = ?').bind(sid, startsAt).first<{ status: string }>();
        if (!c) continue;
        if (c.status === 'cancelled') await env.DB.prepare('INSERT OR IGNORE INTO cancel_charges (class_key, created_at) VALUES (?, ?)').bind(r.class_key, now).run();
        await env.DB.prepare('DELETE FROM payments WHERE class_key = ?').bind(r.class_key).run();
      }
    }
    if (lessons > 0) {
      const first = used.length ? used.slice().sort()[0] : null;
      const paidAt = first ? (([y, m, d]) => kyivToMs(y, m, d, 9))(first.split('-').map(Number)) : now;
      await env.DB.prepare('INSERT INTO payments (student_id, amount, lessons, lesson_price, note, paid_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(sid, lessons * price || lessons, lessons, price || null, 'из заметок', paidAt, now)
        .run();
    }
    out.push({ name: name ?? String(sid), lessons, past: pastN, in_panel: inPanel });
  }
  return json({ ok: true, items: out });
});

/** Убрать всё перенесённое из заметок у всех учеников (отметки «✓ оплачено» на уроках остаются). */
route('POST', '/import-notes/undo-all', async (env) => {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM past_lessons'),
    env.DB.prepare("DELETE FROM payments WHERE note = 'из заметок'"),
  ]);
  return json({ ok: true });
});

/** Убрать перенесённое из заметок у ученика. */
route('POST', '/import-notes/undo', async (env, _req, _p, body) => {
  const sid = int(body.student_id, 1, 1e9);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM past_lessons WHERE student_id = ?').bind(sid),
    env.DB.prepare("DELETE FROM payments WHERE student_id = ? AND note = 'из заметок'").bind(sid),
  ]);
  return json({ ok: true });
});

/**
 * Начать с чистого листа: стереть графики, недели, уроки, оплаты и учеников.
 * Ученики, которые уже подключили Telegram-бота, остаются (иначе их ссылки перестанут работать) — без уроков и оплат.
 */
route('POST', '/reset-all', async (env) => {
  const gone = "(SELECT id FROM students WHERE tg_id IS NULL)";
  await env.DB.batch([
    ...['messages', 'sessions', 'lessons'].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE student_id IN ${gone}`)),
    ...['templates', 'week_texts', 'class_weeks', 'classes', 'payments', 'lesson_marks', 'cancel_charges', 'past_lessons'].map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
    env.DB.prepare("DELETE FROM settings WHERE key = 'pay_from'"),
    env.DB.prepare('DELETE FROM students WHERE tg_id IS NULL'),
  ]);
  const left = await env.DB.prepare('SELECT COUNT(*) AS n FROM students').first<{ n: number }>();
  return json({ ok: true, kept: left?.n ?? 0 });
});

/** Стереть все оплаты и отметки (график и ученики остаются). */
route('POST', '/wipe-payments', async (env) => {
  // Стереть оплаты и начать учёт с этого момента — иначе все прошедшие уроки снова стали бы «не оплачено»
  await env.DB.batch([
    env.DB.prepare('DELETE FROM payments'),
    env.DB.prepare('DELETE FROM lesson_marks'),
    env.DB.prepare('DELETE FROM cancel_charges'),
    env.DB.prepare('DELETE FROM past_lessons'),
    env.DB.prepare("INSERT INTO settings (key, value) VALUES ('pay_from', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(String(Date.now())),
  ]);
  return json({ ok: true });
});

route('POST', '/payments', async (env, _req, _p, body) => {
  const student = await db.getStudent(env, int(body.student_id, 1, 1e9));
  if (!student) throw new HttpError(404, 'Ученик не найден');
  const amount = int(body.amount, 1, 1e7);
  const paidAt = body.paid_at ? int(body.paid_at, 0, 1e14) : Date.now();
  const lessonPrice = body.lesson_price ? int(body.lesson_price, 1, 1e6) : null;
  const lessons = body.lessons ? int(body.lessons, 0, 500) : lessonPrice ? Math.floor(amount / lessonPrice) : 0;
  const res = await env.DB.prepare(
    'INSERT INTO payments (student_id, amount, lessons, lesson_price, note, paid_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(student.id, amount, lessons, lessonPrice, str(body.note, 200), paidAt, Date.now())
    .run();
  const id = Number(res.meta.last_row_id);
  const x = (await ledger(env, { studentIds: [student.id] })).students.get(student.id);
  return json({ id, prepaid: x?.prepaid ?? 0, debt_count: x?.debt_count ?? 0 });
});

route('DELETE', '/payments/:id', async (env, _req, [id]) => {
  // Отметки этой оплаты превращаются в «не оплачено»
  await env.DB.batch([
    env.DB.prepare('UPDATE lesson_marks SET payment_id = NULL WHERE payment_id = ?').bind(Number(id)),
    env.DB.prepare('DELETE FROM payments WHERE id = ?').bind(Number(id)),
  ]);
  return json({ ok: true });
});

// ───────── Перенос оплат из заметок ─────────

/**
 * Перенос из заметок Златы. Панель сама разбирает текст и присылает готовую структуру:
 * для каждого ученика — «пакеты» (оплата: даты проведённых уроков + сколько ещё наперёд) и «долги» (даты без оплаты).
 */
route('POST', '/import-payments', async (env, _req, _p, body) => {
  const list = Array.isArray(body.students) ? body.students : [];
  if (!list.length || list.length > 200) throw new HttpError(400, 'Нечего переносить');
  const isDate = (d: unknown) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
  const now = Date.now();
  const all = await env.DB.prepare('SELECT id, name FROM students WHERE archived = 0').all<{ id: number; name: string }>();
  const byName = new Map(all.results.map((r) => [norm(r.name), r.id]));
  let created = 0, packages = 0, marks = 0, debts = 0;

  for (const st of list) {
    const name = str(st.name, 80, true)!;
    let sid = byName.get(norm(name));
    if (!sid) {
      const res = await env.DB.prepare("INSERT INTO students (name, level, created_at) VALUES (?, 'B1', ?)").bind(name, now).run();
      sid = Number(res.meta.last_row_id);
      byName.set(norm(name), sid);
      created++;
    }
    if (body.replace) {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM lesson_marks WHERE student_id = ?').bind(sid),
        env.DB.prepare('DELETE FROM payments WHERE student_id = ?').bind(sid),
      ]);
    }
    const price = await studentPrice(env, sid);
    for (const run of Array.isArray(st.runs) ? st.runs : []) {
      const dates: string[] = (Array.isArray(run.dates) ? run.dates : []).filter(isDate).slice(0, 200);
      if (run.type === 'debt') {
        for (const d of dates) {
          await env.DB.prepare('INSERT INTO lesson_marks (student_id, payment_id, date, price, created_at) VALUES (?, NULL, ?, ?, ?)')
            .bind(sid, d, price, now)
            .run();
          debts++;
        }
        continue;
      }
      const empty = Math.max(0, Math.min(200, Number(run.empty) || 0));
      const lessons = dates.length + empty;
      if (!lessons) continue;
      const paidAt = dates.length ? new Date(`${dates[0]}T12:00:00Z`).getTime() : now;
      const res = await env.DB.prepare(
        'INSERT INTO payments (student_id, amount, lessons, lesson_price, note, paid_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
        .bind(sid, lessons * price, lessons, price || null, 'из заметок', paidAt, now)
        .run();
      const pid = Number(res.meta.last_row_id);
      packages++;
      for (const d of dates) {
        await env.DB.prepare('INSERT INTO lesson_marks (student_id, payment_id, date, price, created_at) VALUES (?, ?, ?, ?, ?)')
          .bind(sid, pid, d, price, now)
          .run();
        marks++;
      }
    }
  }
  return json({ created, packages, marks, debts });
});

// ───────── Отметки уроков (кружки) ─────────

const dateStr = (v: unknown) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new HttpError(400, 'Неверная дата');
  return v;
};

/** Отметить урок: в указанный кружок оплаты, в первый свободный кружок, или в «не оплачено». */
route('POST', '/marks', async (env, _req, _p, body) => {
  const student = await db.getStudent(env, int(body.student_id, 1, 1e9));
  if (!student) throw new HttpError(404, 'Ученик не найден');
  const date = dateStr(body.date);
  let payment: { id: number; lesson_price: number | null } | null = null;
  if (body.debt) {
    payment = null;
  } else if (body.payment_id) {
    payment = await env.DB.prepare(
      `SELECT p.id, p.lesson_price FROM payments p WHERE p.id = ? AND p.student_id = ?
       AND COALESCE(p.lessons, 0) > (SELECT COUNT(*) FROM lesson_marks m WHERE m.payment_id = p.id)`,
    )
      .bind(int(body.payment_id, 1, 1e9), student.id)
      .first();
    if (!payment) throw new HttpError(400, 'В этой оплате все кружки уже заполнены');
  } else {
    payment = await paymentWithFreeSlot(env, student.id);
  }
  const price = payment?.lesson_price || (await studentPrice(env, student.id));
  await env.DB.prepare('INSERT INTO lesson_marks (student_id, payment_id, date, price, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(student.id, payment?.id ?? null, date, price, Date.now())
    .run();
  return json({ paid: !!payment, ...(await summary(env, student.id)) });
});

route('PATCH', '/marks/:id', async (env, _req, [id], body) => {
  await env.DB.prepare('UPDATE lesson_marks SET date = ? WHERE id = ?').bind(dateStr(body.date), Number(id)).run();
  return json({ ok: true });
});

route('DELETE', '/marks/:id', async (env, _req, [id]) => {
  await env.DB.prepare('DELETE FROM lesson_marks WHERE id = ?').bind(Number(id)).run();
  return json({ ok: true });
});

// ───────── Разговоры ─────────

route('GET', '/sessions/:id', async (env, _req, [id]) => {
  const session = await env.DB.prepare(
    `SELECT x.*, st.name AS student_name, t.title AS topic_title FROM sessions x
     JOIN students st ON st.id = x.student_id LEFT JOIN topics t ON t.id = x.topic_id WHERE x.id = ?`,
  )
    .bind(Number(id))
    .first();
  if (!session) throw new HttpError(404, 'Разговор не найден');
  const { results } = await env.DB.prepare('SELECT role, content, created_at FROM messages WHERE session_id = ? ORDER BY id')
    .bind(Number(id))
    .all();
  return json({ session, messages: results });
});

// ───────── Настройки ─────────

route('GET', '/settings', async (env) => {
  const s = await db.getSettings(env);
  let teacher: string | null = null;
  if (s.teacher_tg_id) teacher = `ID ${s.teacher_tg_id}`;
  return json({
    daily_limit: s.daily_limit,
    feedback_language: s.feedback_language,
    default_min_messages: s.default_min_messages,
    notify_feedback: s.notify_feedback,
    notify_lesson_open: s.notify_lesson_open,
    teacher_connected: !!s.teacher_tg_id,
    teacher,
    bot_username: await botUsername(env),
  });
});

// ───────── Бот, ключ ИИ, пароль — всё из панели ─────────

route('GET', '/connections', async (env) => {
  const s = await db.getSettings(env);
  return json({
    bot_connected: !!env.BOT_TOKEN,
    bot_username: env.BOT_TOKEN ? (s.bot_username ?? null) : null,
    gemini_set: !!env.GEMINI_API_KEY,
  });
});

route('POST', '/bot/connect', async (env, req, _p, body) => {
  const token = str(body.token, 200, true)!.trim();
  if (!/^\d{5,}:[\w-]{20,}$/.test(token)) throw new HttpError(400, 'Это не похоже на токен бота. Он выглядит так: 1234567890:AAH…');
  const origin = new URL(req.url).origin;
  if (env.BOT_TOKEN && env.BOT_TOKEN !== token) await tg(env, 'deleteWebhook', {}); // старый бот больше не пишет сюда
  const r = await connectBot(env, origin, token, { save: true });
  if (!r.ok) throw new HttpError(400, r.error);
  return json({ ok: true, bot_username: r.username });
});

route('POST', '/bot/disconnect', async (env) => {
  await disconnectBot(env);
  return json({ ok: true });
});

route('POST', '/gemini-key', async (env, _req, _p, body) => {
  const key = String(body.key ?? '').trim();
  if (key && key.length < 20) throw new HttpError(400, 'Ключ слишком короткий — скопируй его целиком');
  await setConfig(env, 'gemini_key', key || null);
  return json({ ok: true });
});

route('POST', '/password', async (env, _req, _p, body) => {
  const pw = String(body.password ?? '');
  if (pw.length < 6) throw new HttpError(400, 'Пароль — хотя бы 6 символов');
  const h = await hashPassword(pw);
  await setConfig(env, 'admin_pw_hash', h);
  // Старые входы на других устройствах сбрасываются, этому — новый
  return json({ ok: true }, { headers: { 'set-cookie': await makeSessionCookie({ ...env, ADMIN_PW_HASH: h }) } });
});

route('PATCH', '/settings', async (env, _req, _p, body) => {
  if ('daily_limit' in body) await db.setSetting(env, 'daily_limit', String(int(body.daily_limit, 1, 1000)));
  if ('default_min_messages' in body) await db.setSetting(env, 'default_min_messages', String(int(body.default_min_messages, 1, 200)));
  if ('feedback_language' in body) {
    const lang = str(body.feedback_language, 30, true)!;
    if (!['Russian', 'Ukrainian', 'English'].includes(lang)) throw new HttpError(400, 'Неизвестный язык');
    await db.setSetting(env, 'feedback_language', lang);
  }
  if ('notify_feedback' in body) await db.setSetting(env, 'notify_feedback', body.notify_feedback ? '1' : '0');
  if ('notify_lesson_open' in body) await db.setSetting(env, 'notify_lesson_open', body.notify_lesson_open ? '1' : '0');
  return json({ ok: true });
});

route('POST', '/settings/teacher-link', async (env) => {
  const code = db.randomCode(16);
  await db.setSetting(env, 'teacher_link_code', code);
  const bot = await botUsername(env);
  if (!bot) throw new HttpError(500, 'Не удалось узнать имя бота. Проверь BOT_TOKEN');
  return json({ link: `https://t.me/${bot}?start=teacher_${code}` });
});

route('DELETE', '/settings/teacher', async (env) => {
  await db.setSetting(env, 'teacher_tg_id', null);
  return json({ ok: true });
});
