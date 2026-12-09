// Простая модель оплат:
//  • «✓ Оплатил(а)» на уроке → оплата ровно за этот урок (payments.class_key = "ученик|время урока");
//  • пакет «оплатила 8 наперёд» → оплата без class_key, её уроки сами закрывают прошедшие уроки по порядку;
//  • прошедший урок без оплаты → «не оплачено» (красный). Долги копятся сами.
import type { Env } from './types';
import { addWeeks, weekKeyOf } from './time';
import { ensureWeek } from './schedule';

export type LessonPay = 'paid' | 'package' | 'unpaid' | 'prepaid' | 'future' | 'early';

export interface StudentLedger {
  student_id: number;
  debt_count: number;
  debt_sum: number;
  debt_dates: number[];
  debt_cancel: number[]; // из них — отменённые, но платные уроки
  prepaid: number; // уроков наперёд (после закрытия прошедших)
  price: number;
  packs: Pack[]; // оплаты пакетом — «кружочки как в заметках»
}

/** Пакет: сколько уроков оплачено, какие уже прошли (даты) и какие ещё впереди. */
export interface Pack {
  id: number;
  lessons: number;
  amount: number;
  paid_at: number;
  held: number[]; // прошедшие уроки, закрытые этим пакетом
  planned: number[]; // будущие уроки из расписания, на которые он пойдёт
}

export const classKey = (studentId: number, startsAt: number) => `${studentId}|${startsAt}`;

export async function migrateLedger(env: Env) {
  try {
    await env.DB.prepare('ALTER TABLE payments ADD COLUMN class_key TEXT').run();
  } catch {
    // колонка уже есть
  }
  // Уроки из бумажных заметок, которых нет в панели (были до неё): прошли, их закрывает пакет или они — долг
  await env.DB.prepare(
    'CREATE TABLE IF NOT EXISTS past_lessons (id INTEGER PRIMARY KEY AUTOINCREMENT, student_id INTEGER NOT NULL, at INTEGER NOT NULL, price INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)',
  ).run();
  // Отменённые уроки, за которые всё равно платят (поздняя отмена)
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS cancel_charges (class_key TEXT PRIMARY KEY, created_at INTEGER NOT NULL)').run();
}

/** Посчитать статус оплаты каждого урока и сводку по ученикам. */
export async function ledger(env: Env, opts: { studentIds?: number[] } = {}) {
  const t = Date.now();
  // Уроки на месяц вперёд — чтобы «наперёд» распределялось и на будущие уроки
  for (let i = 0; i <= 4; i++) await ensureWeek(env, addWeeks(weekKeyOf(t), i));
  const filter = opts.studentIds?.length ? ` AND student_id IN (${opts.studentIds.map(() => '?').join(',')})` : '';
  const args = opts.studentIds ?? [];
  const [classes, pays, charges] = await Promise.all([
    env.DB.prepare(`SELECT student_id, starts_at, price, status FROM classes WHERE status IN ('planned', 'cancelled')${filter} ORDER BY starts_at, id`)
      .bind(...args)
      .all<{ student_id: number; starts_at: number; price: number; status: string }>(),
    env.DB.prepare(`SELECT id, student_id, amount, lessons, lesson_price, class_key, paid_at, note FROM payments WHERE 1 = 1${filter} ORDER BY paid_at, id`)
      .bind(...args)
      .all<{ id: number; student_id: number; amount: number; lessons: number | null; lesson_price: number | null; class_key: string | null; paid_at: number; note: string | null }>(),
    env.DB.prepare('SELECT class_key FROM cancel_charges').all<{ class_key: string }>(),
  ]);
  const past = await env.DB.prepare(`SELECT id, student_id, at, price FROM past_lessons WHERE 1 = 1${filter} ORDER BY at, id`)
    .bind(...args)
    .all<{ id: number; student_id: number; at: number; price: number }>();
  // Отменённый урок считается, только если за него заплатили или отметили «должен оплатить»
  const charged = new Set(charges.results.map((c) => c.class_key));
  const paidKeys = new Set(pays.results.map((p) => p.class_key).filter(Boolean));
  const cancelledKeys = new Set<string>();
  classes.results = classes.results.filter((c) => {
    if (c.status === 'planned') return true;
    const k = classKey(c.student_id, c.starts_at);
    if (!charged.has(k) && !paidKeys.has(k)) return false;
    cancelledKeys.add(k);
    return true;
  });

  // «Очистить оплаты» = начать учёт долгов с этого момента: неоплаченный урок до него не долг.
  // Но пакет такой урок всё равно тратит (урок был, а пакет оплачен), и «✓ Оплатил(а)» на нём видно.
  // Ученики, перенесённые «Из заметок» (это всегда после «Очистить»), считаются полностью:
  // их заметки — правда до переноса, а уроки после последней даты в заметках идут как обычно.
  const from = await env.DB.prepare("SELECT value FROM settings WHERE key = 'pay_from'").first<{ value: string | null }>();
  const payFrom = Number(from?.value ?? 0) || 0;
  const fromNotes = new Set<number>([
    ...past.results.map((x) => x.student_id),
    ...pays.results.filter((p) => p.note === 'из заметок').map((p) => p.student_id),
  ]);
  const earlyKeys = new Set(
    payFrom ? classes.results.filter((c) => c.starts_at < payFrom && !fromNotes.has(c.student_id)).map((c) => classKey(c.student_id, c.starts_at)) : [],
  );
  // уроки из заметок — как прошедшие уроки (ключ уникальный, в недели они не попадают)
  for (const x of past.results) classes.results.push({ student_id: x.student_id, starts_at: x.at, price: x.price, status: 'planned', past_id: x.id } as any);
  classes.results.sort((a, b) => a.starts_at - b.starts_at);
  const classKeys = new Set(classes.results.map((c) => classKey(c.student_id, c.starts_at)));
  const direct = new Map<string, number>(); // ключ урока → id оплаты
  const packsOf = new Map<number, Pack[]>(); // ученик → пакеты по порядку оплаты
  const lastPrice = new Map<number, number>();
  for (const p of pays.results) {
    if (p.class_key && classKeys.has(p.class_key)) direct.set(p.class_key, p.id);
    else {
      // оплата за урок, которого больше нет (урок перенесли/удалили), считается как пакет на 1 урок
      const n = p.class_key ? 1 : p.lessons ?? 0;
      if (n > 0) {
        if (!packsOf.has(p.student_id)) packsOf.set(p.student_id, []);
        packsOf.get(p.student_id)!.push({ id: p.id, lessons: n, amount: p.amount, paid_at: p.paid_at, held: [], planned: [] });
      }
    }
    if (p.lesson_price) lastPrice.set(p.student_id, p.lesson_price);
  }
  // Взять урок из первого пакета, где ещё есть место
  const take = (sid: number, ts: number, future: boolean) => {
    const pk = packsOf.get(sid)?.find((x) => x.held.length + x.planned.length < x.lessons);
    if (!pk) return false;
    (future ? pk.planned : pk.held).push(ts);
    return true;
  };

  const status = new Map<string, { pay: LessonPay; payment_id: number | null }>();
  const per = new Map<number, StudentLedger>();
  const get = (sid: number) => {
    if (!per.has(sid))
      per.set(sid, { student_id: sid, debt_count: 0, debt_sum: 0, debt_dates: [], debt_cancel: [], prepaid: 0, price: lastPrice.get(sid) ?? 0, packs: packsOf.get(sid) ?? [] });
    return per.get(sid)!;
  };
  // 1) прошедшие уроки
  for (const c of classes.results) {
    if (c.starts_at > t) continue;
    const k = classKey(c.student_id, c.starts_at);
    const s = get(c.student_id);
    if (direct.has(k)) status.set(k, { pay: 'paid', payment_id: direct.get(k)! });
    else if (take(c.student_id, c.starts_at, false)) {
      status.set(k, { pay: 'package', payment_id: null });
    } else if (earlyKeys.has(k)) {
      status.set(k, { pay: 'early', payment_id: null });
    } else {
      status.set(k, { pay: 'unpaid', payment_id: null });
      s.debt_count++;
      s.debt_sum += c.price;
      s.debt_dates.push(c.starts_at);
      if (cancelledKeys.has(k)) s.debt_cancel.push(c.starts_at);
    }
  }
  // 2) наперёд = что осталось в пакетах; будущие уроки, которые оно покроет
  for (const [sid, list] of packsOf) get(sid).prepaid = list.reduce((a, x) => a + x.lessons - x.held.length, 0);
  // Цена урока ученика: ближайший будущий урок, иначе последний прошедший, иначе из оплаты
  const futurePrice = new Map<number, number>();
  const heldPrice = new Map<number, number>();
  for (const c of classes.results) {
    if (cancelledKeys.has(classKey(c.student_id, c.starts_at))) continue; // цена — по настоящим урокам
    if (c.starts_at > t) { if (!futurePrice.has(c.student_id)) futurePrice.set(c.student_id, c.price); }
    else heldPrice.set(c.student_id, c.price);
  }
  for (const c of classes.results) {
    if (c.starts_at <= t) continue;
    const k = classKey(c.student_id, c.starts_at);
    get(c.student_id);
    if (direct.has(k)) status.set(k, { pay: 'paid', payment_id: direct.get(k)! });
    else if (take(c.student_id, c.starts_at, true)) {
      status.set(k, { pay: 'prepaid', payment_id: null });
    } else status.set(k, { pay: 'future', payment_id: null });
  }
  for (const s of per.values()) s.price = futurePrice.get(s.student_id) ?? heldPrice.get(s.student_id) ?? s.price;
  return { status, students: per, charged, payFrom };
}
