// Панель преподавателя. Без сборки и зависимостей: обычный JS.
import { parseSchedule, DAY_NAMES, DAY_SHORT, formatLine, dayIndex } from '/parser.js';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
const STATUS = {
  upcoming: ['Запланировано', ''],
  open: ['Открыто', 'blue'],
  done: ['Выполнено', 'green'],
  partial: ['Частично', 'amber'],
  missed: ['Пропущено', 'red'],
};
const DAY = 24 * 3600 * 1000;

// ───────── Иконки ─────────
const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.5 3.3-5.5 6.5-5.5s5.9 2 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .7 3.2 2.5 3.5 5.2"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M8 7h8M8 11h6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  share: '<path d="M12 3v13M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  chevronL: '<path d="M15 18l-6-6 6-6"/>',
  wallet: '<path d="M4 7a2 2 0 0 1 2-2h12v4"/><path d="M4 7v11a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2Z"/><circle cx="16" cy="14.5" r="1.3"/>',
  chevronR: '<path d="M9 6l6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  telegram: '<path d="M21.5 4.5 2.8 11.7c-.9.4-.9 1.6 0 1.9l4.6 1.5 1.8 5.6c.2.7 1.1.9 1.6.4l2.6-2.4 4.6 3.4c.6.4 1.4.1 1.6-.6l3.2-15.5c.2-.9-.6-1.6-1.4-1.3Z"/><path d="m7.4 15 10-7.5-7.6 9"/>',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

// ───────── Утилиты ─────────
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const initials = (name) =>
  String(name || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
const plural = (n, one, few, many) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many;
};

function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}
function dayLabel(ts) {
  const d = new Date(ts), today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const diff = Math.floor((ts - start) / DAY);
  if (diff === 0) return 'сегодня';
  if (diff === 1) return 'завтра';
  if (diff === -1) return 'вчера';
  return d.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' });
}
const fmtWhen = (ts) => `${dayLabel(ts)}, ${fmtTime(ts)}`;
function fmtRange(a, b) {
  return dayLabel(a) === dayLabel(b) ? `${fmtWhen(a)}–${fmtTime(b)}` : `${fmtWhen(a)} — ${fmtWhen(b)}`;
}
function fmtAgo(ts) {
  if (!ts) return 'ещё не писал(а)';
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'только что';
  if (m < 60) return `${m} мин назад`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ч назад`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} ${plural(d, 'день', 'дня', 'дней')} назад`;
  return new Date(ts).toLocaleDateString('ru-RU');
}
function toLocalInput(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
const fromLocalInput = (v) => new Date(v).getTime();
function md(text) {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, '$1<i>$2</i>');
}
const statusBadge = (s) => `<span class="badge ${STATUS[s][1]}">${STATUS[s][0]}</span>`;

let toastTimer;
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  toast('Скопировано ✓');
}

// ───────── API ─────────
class AuthError extends Error {}
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : method === 'GET' ? undefined : '{}',
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login') {
    renderLogin();
    throw new AuthError();
  }
  if (!res.ok) throw new Error(data.error || 'Ошибка');
  return data;
}

// Кэш тем и настроек (нужны в формах)
const cache = {};
async function getTopics(force) {
  if (!cache.topics || force) cache.topics = (await api('/topics')).topics;
  return cache.topics;
}
async function getSettings(force) {
  if (!cache.settings || force) cache.settings = await api('/settings');
  return cache.settings;
}

// ───────── Каркас ─────────
function setHeader({ title, back, action }) {
  $('#title').textContent = title;
  document.title = `${title} · English Bot`;
  const b = $('#back');
  b.hidden = !back;
  b.innerHTML = icon('back');
  b.onclick = () => (location.hash = back);
  $('#appbar-action').innerHTML = action ?? '';
}

function setFab(label, onClick) {
  $('.fab')?.remove();
  if (!label) return;
  const fab = document.createElement('button');
  fab.className = 'fab';
  fab.innerHTML = `${icon('plus')}<span>${esc(label)}</span>`;
  fab.onclick = onClick;
  document.body.append(fab);
}

function loading() {
  $('#view').innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
}

/** Нижняя шторка. Возвращает элемент и функцию закрытия. */
function sheet(title, html) {
  const bd = document.createElement('div');
  bd.className = 'sheet-backdrop';
  bd.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sheet-handle"></div>
    <div class="sheet-head"><h3>${esc(title)}</h3><button class="icon-btn" data-close aria-label="Закрыть">${icon('close')}</button></div>
    <div class="sheet-body">${html}</div></div>`;
  const close = () => {
    bd.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => e.key === 'Escape' && close();
  bd.addEventListener('click', (e) => {
    if (e.target === bd || e.target.closest('[data-close]')) close();
  });
  document.addEventListener('keydown', onKey);
  document.body.append(bd);
  return { el: bd, close };
}

/** Обработка формы с блокировкой кнопки и показом ошибок. */
function onSubmit(form, handler) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('[type=submit]');
    if (btn) btn.disabled = true;
    try {
      await handler(Object.fromEntries(new FormData(form)));
    } catch (err) {
      if (!(err instanceof AuthError)) toast(err.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

// ───────── Роутер ─────────
const routes = [
  [/^#?\/?$/, pageHome, 'home'],
  [/^#\/schedule(?:\/(\d{4}-\d{2}-\d{2}))?$/, pageSchedule, 'schedule'],
  [/^#\/template$/, pageTemplate, 'schedule'],
  [/^#\/week-text\/(\d{4}-\d{2}-\d{2})$/, pageWeekText, 'schedule'],
  [/^#\/students$/, pageStudents, 'students'],
  [/^#\/students\/(\d+)$/, pageStudent, 'students'],
  [/^#\/sessions\/(\d+)$/, pageSession, 'students'],
  [/^#\/topics$/, pageTopics, 'settings'],
  [/^#\/payments$/, pagePayments, 'payments'],
  [/^#\/import-notes$/, pageImportNotes, 'payments'],
  [/^#\/report$/, pageReport, 'payments'],
  [/^#\/settings$/, pageSettings, 'settings'],
];

let lastHash = null;
async function render() {
  document.body.classList.remove('logged-out');
  // Та же страница (отметили оплату, отменили урок…) — остаёмся на том же месте, без прыжка наверх
  const same = (location.hash || '#/') === lastHash;
  const keepY = same ? window.scrollY : 0;
  lastHash = location.hash || '#/';
  $('#appbar').hidden = false;
  $('#tabbar').hidden = false;
  $$('.sheet-backdrop').forEach((el) => el.remove());
  const hash = location.hash || '#/';
  for (const [re, page, tab] of routes) {
    const m = hash.match(re);
    if (!m) continue;
    $$('#tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
    setFab(null);
    $('#view').onclick = null;
    if (same) $('#view').style.minHeight = $('#view').offsetHeight + 'px'; // не схлопывать страницу, пока грузится
    else loading();
    try {
      await page(...m.slice(1));
    } catch (err) {
      if (!(err instanceof AuthError)) {
        $('#view').innerHTML = `<div class="empty"><div class="emoji">⚠️</div>${esc(err.message)}</div>`;
      }
    }
    $('#view').style.minHeight = '';
    window.scrollTo(0, keepY);
    return;
  }
  location.hash = '#/';
}

// ───────── Вход ─────────
async function renderLogin() {
  $('#appbar').hidden = true;
  $('#tabbar').hidden = true;
  setFab(null);
  let first = false;
  try { first = !!(await api('/status')).needs_password; } catch { /* обычный вход */ }
  $('#view').innerHTML = `<div class="login"><form class="card" id="login-form">
    <img src="/icon.svg" alt="">
    <h2>English Bot</h2>
    <p>${first ? 'Первый вход: придумай пароль для панели. Запомни его — он понадобится на каждом устройстве.' : 'Панель преподавателя'}</p>
    <label class="field"><span>${first ? 'Новый пароль (от 6 символов)' : 'Пароль'}</span>
      <input class="input" type="password" name="password" autocomplete="${first ? 'new-password' : 'current-password'}" required autofocus></label>
    <div class="error-text" id="login-error" hidden></div>
    <button class="btn block big" type="submit">${first ? 'Сохранить пароль и войти' : 'Войти'}</button>
  </form></div>`;
  onSubmit($('#login-form'), async ({ password }) => {
    try {
      await api('/login', { method: 'POST', body: { password } });
      render();
    } catch (e) {
      const el = $('#login-error');
      el.hidden = false;
      el.textContent = e.message;
    }
  });
}

// ───────── Главная ─────────
function lessonRow(l, { showStudent = true } = {}) {
  const pct = Math.min(100, Math.round((l.messages / l.min_messages) * 100));
  const title = showStudent ? esc(l.student_name) : esc(l.topic_title ?? 'Свободная тема');
  const sub = showStudent ? `${esc(l.topic_title ?? 'Свободная тема')} · ${fmtRange(l.opens_at, l.closes_at)}` : fmtRange(l.opens_at, l.closes_at);
  return `<div class="row" data-lesson="${l.id}" data-student="${l.student_id}">
    ${showStudent ? `<div class="avatar">${esc(initials(l.student_name))}</div>` : ''}
    <div class="row-main">
      <div class="row-title">${title}</div>
      <div class="row-sub">${sub}</div>
      ${l.status === 'upcoming' ? '' : `<div class="progress ${l.status === 'done' ? 'green' : ''}"><div style="width:${pct}%"></div></div>`}
    </div>
    <div class="row-end">${statusBadge(l.status)}<span>${l.status === 'upcoming' ? '' : `${l.messages}/${l.min_messages}`}${l.score != null ? ` · ${l.score}/10` : ''}</span>
</div>
  </div>`;
}

async function pageHome() {
  setHeader({ title: 'Главная' });
  const [d, settings] = await Promise.all([api('/dashboard'), getSettings(true)]);
  const c = d.counts;
  const hour = new Date().getHours();
  const hello = hour < 5 ? 'Доброй ночи' : hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';

  let html = `<div class="hello"><h2>${hello} 👋</h2><p>${new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>`;

  if (!settings.teacher_connected) {
    html += `<a class="banner" href="#/settings"><span style="font-size:22px">🔔</span><span class="grow"><b>Подключи свой Telegram</b>, чтобы получать разборы учеников и уведомления</span>${icon('back').replace('M15 18l-6-6 6-6', 'M9 6l6 6-6 6')}</a>`;
  }

  html += `<div class="stats three mt">
    <div class="stat"><div class="stat-value">${c.linked}<span class="muted" style="font-size:15px">/${c.students}</span></div><div class="stat-label">учеников подключено</div></div>
    <div class="stat"><div class="stat-value">${c.active_7d}</div><div class="stat-label">занимались за неделю</div></div>
    <div class="stat"><div class="stat-value">${c.messages_7d}</div><div class="stat-label">сообщений за неделю</div></div>
  </div>`;

  const w = d.week;
  html += `<a class="card mt money-week" href="#/schedule">
      <div class="small muted">Эта неделя · ${w.lessons} ${plural(w.lessons, 'урок', 'урока', 'уроков')}</div>
      <div class="money-big">${money(w.expected)} <span class="muted">по расписанию</span></div>
      <div class="small muted">за 30 дней внесено оплат: ${money(d.paid_30d)}</div></a>`;

  if (d.classes_next.length) {
    html += `<div class="section-title">Ближайшие уроки <a class="link-btn" href="#/schedule">Расписание →</a></div>
      <div class="list">${d.classes_next.map((c) => classRow(c, { showDay: true })).join('')}</div>`;
  }
  if (d.debts.length) {
    const total = d.debts.reduce((a, x) => a + x.debt_sum, 0);
    html += `<div class="section-title">Долги · ${money(total)} <a class="link-btn" href="#/payments">Все оплаты →</a></div><div class="list">${d.debts
      .map(
        (x) => `<a class="row" href="#/payments"><div class="avatar">${esc(initials(x.name))}</div>
        <div class="row-main"><div class="row-title">${esc(x.name)}</div></div>
        <div class="row-end"><span class="badge red">${lessonsWord(x.debt_count)} · ${money(x.debt_sum)}</span></div></a>`,
      )
      .join('')}</div>`;
  }
  if (d.open.length || d.upcoming.length) html += `<div class="section-title" style="margin-top:28px">🤖 Практика с ботом</div>`;
  if (d.open.length) html += `<div class="small muted" style="margin:0 4px 6px">Сейчас открыто</div><div class="list">${d.open.map((l) => lessonRow(l)).join('')}</div>`;

  if (d.upcoming.length) {
    html += `<div class="small muted" style="margin:12px 4px 6px">Скоро</div><div class="list">${d.upcoming.map((l) => lessonRow(l)).join('')}</div>`;
  }
  if (d.recent_lessons.length) {
    html += `<div class="section-title">Практика: недавно закончились</div><div class="list">${d.recent_lessons.map((l) => lessonRow(l)).join('')}</div>`;
  }
  if (d.recent_feedback.length) {
    html += `<div class="section-title">Последние разборы</div><div class="list">${d.recent_feedback
      .map(
        (s) => `<a class="row" href="#/sessions/${s.id}">
        <div class="avatar">${esc(initials(s.student_name))}</div>
        <div class="row-main"><div class="row-title">${esc(s.student_name)}</div>
        <div class="row-sub">${esc(s.topic_title ?? 'Свободная тема')} · ${s.messages} сообщ. · ${fmtAgo(s.finished_at)}</div></div>
        <div class="row-end">${s.score != null ? `<span class="badge ${s.score >= 7 ? 'green' : s.score >= 5 ? 'amber' : 'red'}">${s.score}/10</span>` : ''}</div></a>`,
      )
      .join('')}</div>`;
  }
  if (!c.students) {
    html += `<div class="card empty mt"><div class="emoji">👋</div>Начни с добавления учеников<div class="mt"><a class="btn" href="#/students">Перейти к ученикам</a></div></div>`;
  }

  $('#view').innerHTML = html;
  const all = [...d.open, ...d.upcoming, ...d.recent_lessons];
  $$('#view [data-lesson]').forEach((el) => (el.onclick = () => openLessonDetails(null, all.find((l) => l.id === Number(el.dataset.lesson)))));
  $$('#view [data-class]').forEach((el) => (el.onclick = () => (location.hash = `#/schedule/${d.classes_next.find((c) => c.id === Number(el.dataset.class)).week}`)));
}

// ───────── Ученики ─────────
async function pageStudents() {
  const { students } = await api('/students');
  setHeader({ title: 'Ученики', action: students.length ? `<button class="btn ghost" style="min-height:38px;padding:6px 12px" id="sel-toggle">Удалить…</button>` : '' });
  setFab('Ученик', openAddStudent);

  const row = (s) => {
    let sub;
    if (!s.linked) sub = '<span class="dot gray"></span> Telegram не подключён';
    else if (s.open_lessons) sub = '<span class="dot blue"></span> Занятие открыто';
    else if (s.next_lesson_at) sub = `<span class="dot green"></span> Занятие ${fmtWhen(s.next_lesson_at)}`;
    else sub = `<span class="dot green"></span> ${fmtAgo(s.last_active)}`;
    return `<a class="row" href="#/students/${s.id}" data-name="${esc(s.name.toLowerCase())}" data-id="${s.id}">
      <span class="sel-box" aria-hidden="true"></span>
      <div class="avatar">${esc(initials(s.name))}</div>
      <div class="row-main"><div class="row-title">${esc(s.name)}</div>
      <div class="row-sub" style="display:flex;align-items:center;gap:6px">${sub}</div></div>
      <div class="row-end"><span class="badge accent">${s.level}</span>${s.debt_count ? `<span class="badge red">не опл. ${s.debt_count}</span>` : s.prepaid ? `<span class="badge green">наперёд ${s.prepaid}</span>` : s.avg_score != null ? `<span>⌀ ${s.avg_score}</span>` : ''}</div></a>`;
  };

  const active = students.filter((s) => !s.archived);
  const archived = students.filter((s) => s.archived);
  if (!students.length) {
    $('#view').innerHTML = `<div class="card empty"><div class="emoji">🧑‍🎓</div>Пока нет учеников.<br>Нажми «+ Ученик», чтобы добавить первого.</div>`;
    return;
  }
  $('#view').innerHTML = `
    <label class="search">${icon('search')}<input class="input" type="search" placeholder="Поиск по имени" id="q" autocomplete="off"></label>
    <div class="list" id="list">${active.map(row).join('') || '<div class="empty">Нет активных учеников</div>'}</div>
    ${archived.length ? `<div class="section-title">Архив</div><div class="list">${archived.map(row).join('')}</div>` : ''}
    <p class="muted small" style="text-align:center">${active.length} ${plural(active.length, 'ученик', 'ученика', 'учеников')}</p>`;
  $('#q').oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    $$('#view [data-name]').forEach((el) => (el.hidden = q && !el.dataset.name.includes(q)));
  };

  // Режим удаления: отметить учеников галочками → «Удалить выбранных»
  const picked = new Set();
  let selecting = false;
  const bar = document.createElement('div');
  bar.className = 'sel-bar';
  bar.hidden = true;
  bar.innerHTML = `<button class="btn ghost" data-sel="cancel">Отмена</button><button class="btn danger" data-sel="go" disabled>Удалить</button>`;
  $('#view').append(bar);
  const sync = () => {
    $$('#view [data-id]').forEach((r) => r.classList.toggle('picked', picked.has(Number(r.dataset.id))));
    const go = $('[data-sel=go]', bar);
    go.disabled = !picked.size;
    go.textContent = picked.size ? `Удалить (${picked.size})` : 'Удалить';
  };
  const setSelecting = (on) => {
    selecting = on;
    picked.clear();
    $('#view').classList.toggle('selecting', on);
    bar.hidden = !on;
    $('.fab')?.toggleAttribute('hidden', on);
    const t = $('#sel-toggle');
    if (t) t.textContent = on ? 'Отмена' : 'Удалить…';
    sync();
  };
  $('#sel-toggle')?.addEventListener('click', () => setSelecting(!selecting));
  $('#view').onclick = async (e) => {
    const sel = e.target.closest('[data-sel]')?.dataset.sel;
    if (sel === 'cancel') return setSelecting(false);
    if (sel === 'go') {
      const names = students.filter((x) => picked.has(x.id)).map((x) => x.name);
      if (!confirm(`Удалить ${picked.size === 1 ? names[0] : `${picked.size} ${plural(picked.size, 'ученика', 'учеников', 'учеников')}`}?\n\nИх часы в графике станут свободными, оплаты и история удалятся. Это нельзя отменить.`)) return;
      try {
        const r = await api('/students/delete', { method: 'POST', body: { ids: [...picked] } });
        toast(`Удалено: ${r.deleted}`);
        render();
      } catch (err) {
        if (!(err instanceof AuthError)) toast(err.message);
      }
      return;
    }
    if (!selecting) return;
    const row = e.target.closest('[data-id]');
    if (!row) return;
    e.preventDefault();
    const id = Number(row.dataset.id);
    picked.has(id) ? picked.delete(id) : picked.add(id);
    sync();
  };
}

function levelOptions(selected, extra = '') {
  return extra + LEVELS.map((l) => `<option value="${l}" ${l === selected ? 'selected' : ''}>${l}</option>`).join('');
}

function openAddStudent() {
  const { el, close } = sheet(
    'Новый ученик',
    `<div class="segmented"><button class="on" data-mode="one">Один</button><button data-mode="many">Списком</button></div>
    <form id="f-one">
      <label class="field"><span>Имя и фамилия</span><input class="input" name="name" required maxlength="80" placeholder="Маша Коваленко" autocomplete="off"></label>
      <label class="field"><span>Уровень</span><select class="input" name="level">${levelOptions('B1')}</select></label>
      <label class="field"><span>Заметка (видишь только ты)</span><textarea class="input" name="note" maxlength="500" placeholder="Например: готовится к IELTS, слабое место — времена"></textarea></label>
      <button class="btn block big" type="submit">Добавить</button>
    </form>
    <form id="f-many" hidden>
      <label class="field"><span>Имена — каждое с новой строки</span><textarea class="input" name="names" rows="8" required placeholder="Маша Коваленко&#10;Иван Петренко&#10;..."></textarea></label>
      <label class="field"><span>Уровень для всех</span><select class="input" name="level">${levelOptions('B1')}</select></label>
      <button class="btn block big" type="submit">Добавить всех</button>
    </form>`,
  );
  $$('.segmented button', el).forEach(
    (b) =>
      (b.onclick = () => {
        $$('.segmented button', el).forEach((x) => x.classList.toggle('on', x === b));
        $('#f-one', el).hidden = b.dataset.mode !== 'one';
        $('#f-many', el).hidden = b.dataset.mode !== 'many';
      }),
  );
  onSubmit($('#f-one', el), async (v) => {
    const { ids } = await api('/students', { method: 'POST', body: v });
    close();
    location.hash = `#/students/${ids[0]}`;
  });
  onSubmit($('#f-many', el), async (v) => {
    const names = v.names.split('\n').map((s) => s.trim()).filter(Boolean);
    const { students } = await api('/students', { method: 'POST', body: { names, level: v.level } });
    close();
    render();
    const text = students.map((s) => `${s.name}: ${s.invite_link ?? '—'}`).join('\n');
    const r = sheet(
      `Добавлено: ${students.length}`,
      `<p style="margin-top:0">Личные ссылки для каждого ученика. Отправь каждому его ссылку — она одноразовая.</p>
      <div class="list">${students
        .map((s) => `<div class="row" data-link="${esc(s.invite_link ?? '')}"><div class="row-main"><div class="row-title">${esc(s.name)}</div>
        <div class="row-sub">${esc(s.invite_link ?? 'ссылка будет, когда подключишь бота в Настройках')}</div></div><div class="row-end">${icon('copy')}</div></div>`)
        .join('')}</div>
      <button class="btn block big mt" data-copy-all>${icon('copy')} Копировать всё</button>`,
    );
    r.el.addEventListener('click', (e) => {
      const row = e.target.closest('[data-link]');
      if (row?.dataset.link) copyText(row.dataset.link);
      if (e.target.closest('[data-copy-all]')) copyText(text);
    });
  });
}

// ───────── Карточка ученика ─────────
function sparkline(scores) {
  if (scores.length < 2) return '';
  const w = 300, h = 56, pad = 6;
  const x = (i) => pad + (i * (w - 2 * pad)) / (scores.length - 1);
  const y = (v) => h - pad - (v / 10) * (h - 2 * pad);
  const pts = scores.map((s, i) => `${x(i).toFixed(1)},${y(s.score).toFixed(1)}`).join(' ');
  const last = scores[scores.length - 1];
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Динамика оценок">
    <line x1="${pad}" x2="${w - pad}" y1="${y(5)}" y2="${y(5)}" stroke="var(--border)" stroke-dasharray="3 4"/>
    <polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    <circle cx="${x(scores.length - 1)}" cy="${y(last.score)}" r="4" fill="var(--accent)"/>
  </svg>`;
}

function inviteBlock(s) {
  if (s.tg_id) {
    return `<div class="tg-linked">${icon('telegram')}<div style="flex:1">Telegram подключён
        <small>${esc(s.tg_name ?? '')}${s.tg_username ? ` · @${esc(s.tg_username)}` : ''} · с ${new Date(s.linked_at).toLocaleDateString('ru-RU')}</small></div></div>
      <button class="link-btn mt" data-action="relink">🔗 Сгенерировать новую ссылку (отвязать текущий Telegram)</button>`;
  }
  if (!s.invite_link) {
    return `<div class="invite"><b>Ученик ещё не подключён.</b>
      <p class="small muted" style="margin:4px 0 12px">Сгенерируй личную ссылку и отправь её ученику — он откроет её в Telegram, и его аккаунт привяжется к этой карточке.</p>
      <button class="btn block big" data-action="generate">${icon('link')} Сгенерировать ссылку</button></div>`;
  }
  return `<div class="invite"><b>Личная ссылка ученика</b>
    <div class="small muted">Одноразовая: после открытия ученик будет привязан к этой карточке.</div>
    <div class="invite-link">${esc(s.invite_link)}</div>
    <div class="btn-row">
      <button class="btn" data-action="copy">${icon('copy')} Копировать</button>
      ${navigator.share ? `<button class="btn secondary" data-action="share">${icon('share')} Отправить</button>` : ''}
    </div>
    <button class="link-btn mt" data-action="generate">↻ Сгенерировать новую</button></div>`;
}

async function pageStudent(id) {
  const data = await api(`/students/${id}`);
  const { student: s, stats, lessons, sessions } = data;
  setHeader({ title: s.name, back: '#/students' });
  setFab('Оплата', () => openPaymentSheet(s, data.finance));

  const now = Date.now();
  const current = lessons.filter((l) => l.closes_at > now).sort((a, b) => a.opens_at - b.opens_at);
  const past = lessons.filter((l) => l.closes_at <= now);
  const inviteText = () => `Привет, ${s.name.split(' ')[0]}! 👋\nВот твоя ссылка для практики английского с ботом:\n${s.invite_link}`;

  const wordsPct = stats.words_total ? Math.round((stats.words_used / stats.words_total) * 100) : null;

  $('#view').innerHTML = `
    <div class="card">
      <div class="profile">
        <div class="avatar lg">${esc(initials(s.name))}</div>
        <div style="min-width:0"><h2>${esc(s.name)}</h2>
          <div class="meta"><span class="badge accent">${s.level}</span>
          ${s.corrections === 'inline' ? '<span class="badge">✏️ исправления сразу</span>' : ''}
          ${s.free_practice ? '<span class="badge green">свободная практика</span>' : ''}
          ${s.archived ? '<span class="badge red">в архиве</span>' : ''}
</div>
        </div>
      </div>
      ${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}
      ${inviteBlock(s)}
    </div>

    ${financeBlock(data.finance)}

    <div class="section-title">Статистика практики с ботом</div>
    <div class="stats four">
      <div class="stat"><div class="stat-value">${stats.lessons_done}<span class="muted" style="font-size:15px">/${stats.lessons_total}</span></div><div class="stat-label">занятий выполнено</div></div>
      <div class="stat"><div class="stat-value">${stats.avg_score ?? '—'}</div><div class="stat-label">средняя оценка</div></div>
      <div class="stat"><div class="stat-value">${stats.messages_7d}</div><div class="stat-label">сообщений за 7 дней</div></div>
      <div class="stat"><div class="stat-value" style="font-size:16px;padding:4px 0">${fmtAgo(stats.last_active)}</div><div class="stat-label">последняя активность</div></div>
    </div>
    ${
      stats.scores.length > 1 || stats.words_total || stats.lessons_missed
        ? `<div class="card mt">
      ${stats.scores.length > 1 ? `<div class="small muted">Оценки за последние ${stats.scores.length} разговоров</div>${sparkline(stats.scores)}` : ''}
      <div class="small muted mt" style="display:flex;gap:14px;flex-wrap:wrap">
        <span>💬 Всего сообщений: <b>${stats.messages}</b></span>
        <span>🗣 Разговоров: <b>${stats.conversations}</b></span>
        ${wordsPct !== null ? `<span>📚 Слова из тем: <b>${stats.words_used}/${stats.words_total}</b> (${wordsPct}%)</span>` : ''}
        ${stats.lessons_partial ? `<span>🟡 Частично: <b>${stats.lessons_partial}</b></span>` : ''}
        ${stats.lessons_missed ? `<span>🔴 Пропущено: <b>${stats.lessons_missed}</b></span>` : ''}
      </div></div>`
        : ''
    }

    <div class="section-title">🤖 Практика с ботом <button class="link-btn" data-action="add-lesson">+ Открыть</button></div>
    ${
      current.length
        ? `<div class="list">${current.map((l) => lessonRow(l, { showStudent: false })).join('')}</div>`
        : `<div class="card empty"><div class="emoji">🤖</div>Практика не назначена.<br>Пока её нет, ${s.free_practice ? 'ученик может только свободно практиковаться' : 'ученик не может общаться с ботом'}.</div>`
    }

    ${past.length ? `<div class="section-title">Прошедшая практика</div><div class="list">${past.map((l) => lessonRow(l, { showStudent: false })).join('')}</div>` : ''}

    ${
      sessions.length
        ? `<div class="section-title">Разговоры</div><div class="list">${sessions
            .slice(0, 30)
            .map(
              (x) => `<a class="row" href="#/sessions/${x.id}">
          <div class="row-main"><div class="row-title">${esc(x.topic_title ?? 'Свободная тема')}</div>
          <div class="row-sub">${fmtWhen(x.started_at)} · ${x.messages} сообщ. · ${x.level}${x.finished_at ? '' : ' · идёт сейчас'}</div></div>
          <div class="row-end">${x.score != null ? `<span class="badge ${x.score >= 7 ? 'green' : x.score >= 5 ? 'amber' : 'red'}">${x.score}/10</span>` : x.finished_at ? '' : '<span class="badge blue">идёт</span>'}</div></a>`,
            )
            .join('')}</div>`
        : ''
    }

    <div class="section-title">Настройки ученика</div>
    <form class="card" id="f-student">
      <label class="field"><span>Имя</span><input class="input" name="name" value="${esc(s.name)}" required maxlength="80"></label>
      <div class="grid-2">
        <label class="field"><span>Уровень</span><select class="input" name="level">${levelOptions(s.level)}</select></label>
        <label class="field"><span>Исправлять ошибки</span><select class="input" name="corrections">
          <option value="end" ${s.corrections === 'end' ? 'selected' : ''}>В конце разговора</option>
          <option value="inline" ${s.corrections === 'inline' ? 'selected' : ''}>Сразу, в каждом ответе</option></select></label>
      </div>
      <div class="switch-row" style="padding-top:0"><div><b>Свободная практика</b><small>Можно общаться с ботом на любую тему, когда нет занятий</small></div>
        <label class="switch"><input type="checkbox" name="free_practice" ${s.free_practice ? 'checked' : ''}><span></span></label></div>
      <label class="field mt"><span>Заметка</span><textarea class="input" name="note" maxlength="500">${esc(s.note ?? '')}</textarea></label>
      <button class="btn block" type="submit">Сохранить</button>
    </form>

    <div class="btn-row mt">
      <button class="btn ghost" data-action="archive">${s.archived ? 'Вернуть из архива' : 'В архив'}</button>
      <button class="btn danger" data-action="delete">Удалить</button>
    </div>
    <p class="small muted">В архиве ученик не может пользоваться ботом, но вся статистика сохраняется. Удаление стирает всё безвозвратно.</p>`;

  const v = $('#view');
  const generate = async (confirmText) => {
    if (confirmText && !confirm(confirmText)) return;
    const r = await api(`/students/${s.id}/invite`, { method: 'POST' });
    toast('Ссылка готова ✓');
    await render();
    return r;
  };
  v.onclick = async (e) => {
    const a = e.target.closest('[data-action]')?.dataset.action;
    const row = e.target.closest('[data-lesson]');
    try {
      if (a === 'generate') await generate(s.invite_link ? 'Старая ссылка перестанет работать. Создать новую?' : null);
      else if (a === 'relink') await generate(`Telegram ученика будет отвязан, и ${s.name} не сможет пользоваться ботом, пока не откроет новую ссылку. Продолжить?`);
      else if (a === 'copy') await copyText(inviteText());
      else if (a === 'share') await navigator.share({ text: inviteText() }).catch(() => {});
      else if (a === 'add-lesson') openLessonForm(s);
      else if (a === 'add-payment') openPaymentSheet(s, data.finance);
      else if (a === 'del-payment') {
        if (!confirm('Убрать эту оплату? Закрашенные в ней уроки перейдут в «не оплачено».')) return;
        await api(`/payments/${e.target.closest('[data-id]').dataset.id}`, { method: 'DELETE' });
        toast('Оплата удалена');
        render();
      } else if (e.target.closest('[data-class]')) {
        const c = data.finance.classes.find((x) => x.id === Number(e.target.closest('[data-class]').dataset.class));
        location.hash = `#/schedule/${c.week}`;
      }
      else if (a === 'archive') {
        await api(`/students/${s.id}`, { method: 'PATCH', body: { archived: !s.archived } });
        toast(s.archived ? 'Ученик возвращён' : 'Перемещён в архив');
        render();
      } else if (a === 'delete') {
        if (!confirm(`Удалить ${s.name}?\n\nЕго часы в графике станут свободными, оплаты и история удалятся. Это нельзя отменить.`)) return;
        await api(`/students/${s.id}`, { method: 'DELETE' });
        toast('Удалено');
        location.hash = '#/students';
      } else if (row) {
        openLessonDetails(s, lessons.find((l) => l.id === Number(row.dataset.lesson)), sessions);
      }
    } catch (err) {
      if (!(err instanceof AuthError)) toast(err.message);
    }
  };
  onSubmit($('#f-student'), async (f) => {
    await api(`/students/${s.id}`, {
      method: 'PATCH',
      body: { name: f.name, level: f.level, corrections: f.corrections, note: f.note, free_practice: !!f.free_practice },
    });
    toast('Сохранено ✓');
    render();
  });
}

// ───────── Занятия ─────────
async function openLessonForm(student, lesson = null, defaults = {}) {
  const [topics, settings, students] = await Promise.all([
    getTopics(),
    getSettings(),
    student ? Promise.resolve(null) : api('/students').then((r) => r.students.filter((s) => !s.archived)),
  ]);
  if (students && !students.length) {
    toast('Сначала добавь ученика');
    location.hash = '#/students';
    return;
  }
  const active = topics.filter((t) => t.active || t.id === lesson?.topic_id);
  const now = Date.now();
  const roundUp = (ts) => Math.ceil(ts / (5 * 60000)) * 5 * 60000;
  const start = lesson ? lesson.opens_at : defaults.opens ?? roundUp(now);
  const end = lesson ? lesson.closes_at : start + 3600000;
  const levelLabel = (lvl) => `Как у ученика${lvl ? ` (${lvl})` : ''}`;

  const { el, close } = sheet(
    lesson ? 'Изменить занятие' : student ? `Занятие для ${student.name}` : 'Новое занятие',
    `<form id="f-lesson">
      ${
        students
          ? `<label class="field"><span>Ученик</span><select class="input" name="student_id" required>
          ${students.map((s) => `<option value="${s.id}" data-level="${s.level}">${esc(s.name)} · ${s.level}</option>`).join('')}
        </select></label>`
          : ''
      }
      <label class="field"><span>Тема</span><select class="input" name="topic_id">
        ${active.map((t) => `<option value="${t.id}" ${t.id === lesson?.topic_id ? 'selected' : ''}>${esc(t.title)}</option>`).join('')}
        <option value="" ${lesson && !lesson.topic_id ? 'selected' : ''}>💬 Свободная тема</option>
      </select><small>Свои темы можно добавить во вкладке «Темы»</small></label>

      <label class="field"><span>Уровень общения</span><select class="input" name="level">
        ${levelOptions(lesson?.level, `<option value="" ${!lesson?.level ? 'selected' : ''} data-own>${levelLabel(student?.level ?? students?.[0]?.level)}</option>`)}
      </select></label>

      <div class="field"><span>Когда ученик может общаться с ботом</span>
        <div class="chips" id="presets">
          <button type="button" class="chip" data-p="now1">Сейчас · 1 час</button>
          <button type="button" class="chip" data-p="today">Сейчас · до конца дня</button>
          <button type="button" class="chip" data-p="tomorrow">Завтра 18:00–19:00</button>
          <button type="button" class="chip" data-p="week">Неделя</button>
        </div>
        <div class="dates">
          <label class="field" style="margin:0"><span>Начало</span><input class="input" type="datetime-local" name="opens" value="${toLocalInput(start)}" required></label>
          <label class="field" style="margin:0"><span>Конец</span><input class="input" type="datetime-local" name="closes" value="${toLocalInput(end)}" required></label>
        </div>
      </div>

      ${
        lesson
          ? ''
          : `<label class="field"><span>Повторять</span><select class="input" name="repeat">
        <option value="1">Не повторять</option><option value="2">Каждую неделю · 2 раза</option>
        <option value="4">Каждую неделю · 4 раза</option><option value="8">Каждую неделю · 8 раз</option>
        <option value="12">Каждую неделю · 12 раз</option></select></label>`
      }

      <label class="field"><span>Цель: минимум сообщений для зачёта</span>
        <input class="input" type="number" name="min_messages" min="1" max="200" value="${lesson?.min_messages ?? settings.default_min_messages}" required></label>

      <label class="field"><span>Указания для ИИ (необязательно)</span>
        <textarea class="input" name="instructions" maxlength="1000" placeholder="Например: тренируем Past Simple — спрашивай про прошлые выходные и поездки">${esc(lesson?.instructions ?? '')}</textarea></label>

      <button class="btn block big" type="submit">${lesson ? 'Сохранить' : 'Назначить занятие'}</button>
    </form>`,
  );

  const studentSel = $('[name=student_id]', el);
  if (studentSel) {
    studentSel.onchange = () => ($('[data-own]', el).textContent = levelLabel(studentSel.selectedOptions[0].dataset.level));
  }

  const opens = $('[name=opens]', el), closes = $('[name=closes]', el);
  $('#presets', el).onclick = (e) => {
    const p = e.target.closest('[data-p]')?.dataset.p;
    if (!p) return;
    $$('#presets .chip', el).forEach((c) => c.classList.toggle('on', c.dataset.p === p));
    const n = Date.now(), d = new Date();
    let a = n, b;
    if (p === 'now1') b = n + 3600000;
    if (p === 'today') b = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59).getTime();
    if (p === 'tomorrow') {
      a = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 18, 0).getTime();
      b = a + 3600000;
    }
    if (p === 'week') b = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7, 23, 59).getTime();
    opens.value = toLocalInput(a);
    closes.value = toLocalInput(b);
  };

  onSubmit($('#f-lesson', el), async (f) => {
    const body = {
      student_id: student ? student.id : Number(f.student_id),
      topic_id: f.topic_id ? Number(f.topic_id) : null,
      level: f.level || null,
      opens_at: fromLocalInput(f.opens),
      closes_at: fromLocalInput(f.closes),
      min_messages: Number(f.min_messages),
      instructions: f.instructions,
      repeat_weeks: f.repeat ? Number(f.repeat) - 1 : 0,
    };
    if (lesson) await api(`/lessons/${lesson.id}`, { method: 'PATCH', body });
    else await api('/lessons', { method: 'POST', body });
    close();
    toast(lesson ? 'Сохранено ✓' : body.repeat_weeks ? `Назначено ${body.repeat_weeks + 1} занятий ✓` : 'Занятие назначено ✓');
    render();
  });
}

/** Подробности занятия. student и sessions есть, когда открыто из карточки ученика. */
function openLessonDetails(student, l, sessions = null) {
  if (!l) return;
  const pct = Math.min(100, Math.round((l.messages / l.min_messages) * 100));
  const conv = sessions ? sessions.filter((x) => x.lesson_id === l.id) : [];
  const { el, close } = sheet(
    l.topic_title ?? 'Свободная тема',
    `<div class="card">
      ${student ? '' : `<a class="row" style="padding:0 0 12px;min-height:0;border-bottom:1px solid var(--border);margin-bottom:12px" href="#/students/${l.student_id}">
        <div class="avatar">${esc(initials(l.student_name))}</div><div class="row-main"><div class="row-title">${esc(l.student_name)}</div>
        <div class="row-sub">Открыть карточку ученика →</div></div></a>`}
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">${statusBadge(l.status)}<span class="small muted">${l.level ?? student?.level ?? 'уровень ученика'}</span></div>
      <div class="mt">${icon('calendar').replace('<svg', '<svg style="display:inline;width:16px;height:16px;vertical-align:-3px;margin-right:4px"')}${fmtRange(l.opens_at, l.closes_at)}</div>
      <div class="mt small muted">Сообщений: <b>${l.messages}</b> из ${l.min_messages}${l.score != null ? ` · Оценка: <b>${l.score}/10</b>` : ''}</div>
      <div class="progress ${l.status === 'done' ? 'green' : ''}"><div style="width:${pct}%"></div></div>
      ${l.instructions ? `<div class="note">🤖 ${esc(l.instructions)}</div>` : ''}
    </div>
    ${
      l.words?.length
        ? `<div class="section-title">Слова темы</div><div class="card"><div class="words">${l.words
            .map((w) => `<span class="badge ${w.used ? 'green' : ''}">${w.used ? '✓' : '·'} ${esc(w.word)}</span>`)
            .join('')}</div>
            <div class="small muted mt">Зелёные — ученик использовал в разговоре</div></div>`
        : ''
    }
    ${
      conv.length
        ? `<div class="section-title">Разговоры</div><div class="list">${conv
            .map(
              (x) => `<a class="row" href="#/sessions/${x.id}"><div class="row-main"><div class="row-title">${fmtWhen(x.started_at)}</div>
            <div class="row-sub">${x.messages} сообщ.${x.has_feedback ? ' · есть разбор' : ''}</div></div>
            <div class="row-end">${x.score != null ? `${x.score}/10` : ''}</div></a>`,
            )
            .join('')}</div>`
        : ''
    }
    <div class="btn-row mt">
      <button class="btn secondary" data-a="edit">Изменить</button>
      <button class="btn danger" data-a="delete">Удалить</button>
    </div>`,
  );
  el.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (e.target.closest('a.row')) close();
    try {
      if (a === 'edit') {
        close();
        const st = student ?? (await api(`/students/${l.student_id}`)).student;
        openLessonForm(st, l);
      }
      if (a === 'delete' && confirm('Удалить занятие?')) {
        await api(`/lessons/${l.id}`, { method: 'DELETE' });
        close();
        toast('Занятие удалено');
        render();
      }
    } catch (err) {
      if (!(err instanceof AuthError)) toast(err.message);
    }
  });
}

// ───────── Деньги ─────────
const money = (n) => `${Math.round(n).toLocaleString('ru-RU')} ₴`;

function payBadge(c) {
  if (c.status === 'cancelled') return '<span class="badge">отменён</span>';
  if (!c.pay || c.pay.state === 'unpaid') return `<span class="badge ${c.starts_at <= Date.now() ? 'red' : ''}">₴ не оплачено</span>`;
  if (c.pay.state === 'partial') return `<span class="badge amber">частично ${c.pay.covered}/${c.price}</span>`;
  return '<span class="badge green">✓ оплачено</span>';
}

function classRow(c, { showDay = false, showStudent = true } = {}) {
  const cancelled = c.status === 'cancelled';
  return `<div class="row sched ${cancelled ? 'cancelled' : ''}" data-class="${c.id}">
    <div class="sched-time"><b>${fmtTime(c.starts_at)}</b><span>${showDay ? dayLabel(c.starts_at) : fmtTime(c.ends_at)}</span></div>
    <div class="row-main"><div class="row-title">${showStudent ? esc(c.student_name) : dayLabel(c.starts_at)}</div>
      <div class="row-sub">${money(c.price)}${c.manual ? ' · разовый' : ''}${c.note ? ` · ${esc(c.note)}` : ''}</div></div>
    <div class="row-end">${cancelled ? '<span class="badge">отменён</span>' : ''}</div></div>`;
}

function financeBlock(f) {
  const parts = [];
  if (f.debt_count) parts.push(`<div class="money-big red-text">Не оплачено ${lessonsWord(f.debt_count)}${f.debt_sum ? ` · ${money(f.debt_sum)}` : ''}</div>`);
  if (f.prepaid) parts.push(`<div class="money-big green-text">Наперёд ${lessonsWord(f.prepaid)}</div>`);
  if (!parts.length) parts.push(f.payments.length ? '<div class="money-big">Всё оплачено</div>' : '<div class="money-big muted">Оплат пока нет</div>');
  const now = Date.now();
  const upcoming = f.classes.filter((c) => c.starts_at > now).sort((a, b) => a.starts_at - b.starts_at).slice(0, 4);
  return `<div class="section-title">💰 Оплата <a class="link-btn" href="#/payments">Открыть в оплатах →</a></div>
    <div class="card">${parts.join('')}${f.price ? `<div class="small muted mt">Урок ${money(f.price)}</div>` : ''}
      <button class="btn secondary block mt" data-action="add-payment">+ Внести оплату</button></div>
    ${upcoming.length ? `<div class="small muted" style="margin:12px 4px 6px">Следующие уроки</div><div class="list">${upcoming.map((c) => classRow(c, { showDay: true, showStudent: false })).join('')}</div>` : ''}
    ${
      f.payments.length
        ? `<div class="small muted" style="margin:12px 4px 6px">Оплаты</div><div class="list">${f.payments
            .slice(0, 10)
            .map(
              (p) => `<div class="row" data-id="${p.id}"><div class="row-main"><div class="row-title green-text">+${money(p.amount)}${p.lessons ? ` · ${lessonsWord(p.lessons)}` : ''}</div>
            <div class="row-sub">${new Date(p.paid_at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}</div></div>
            <div class="row-end"><button class="pk-del" data-action="del-payment" aria-label="Убрать оплату">✕ Убрать</button></div></div>`,
            )
            .join('')}</div>`
        : ''
    }`;
}

/** Окно «Внести оплату». */
async function openPaymentSheet(student, finance = null, defaults = {}) {
  // student = null → оплата «с нуля»: можно выбрать ученика или вписать нового (до того, как известен график)
  let students = [];
  if (student && !finance) finance = (await api(`/students/${student.id}`)).finance;
  if (!student) students = (await api('/students')).students.filter((s) => !s.archived);
  const lastPrice = defaults.price || finance?.price || (finance?.classes.find((c) => c.status === 'planned')?.price ?? 0);
  const chips = [];
  if (finance?.debt_count) chips.push([finance.debt_sum || finance.debt_count * lastPrice, `Весь долг · ${lessonsWord(finance.debt_count)}`]);
  const { el, close } = sheet(
    student ? `Оплата · ${student.name}` : 'Новая оплата',
    `<form id="f-pay">
      ${
        student
          ? ''
          : `<label class="field"><span>Ученик</span><input class="input" name="name" list="pay-students" required maxlength="80" placeholder="Имя (новый ученик создастся сам)" autocomplete="off">
          <datalist id="pay-students">${students.map((s) => `<option value="${esc(s.name)}">`).join('')}</datalist></label>`
      }
      ${chips.length ? `<div class="chips" id="pay-chips">${chips.map(([v, l]) => `<button type="button" class="chip" data-v="${v}">${l}</button>`).join('')}</div>` : ''}
      <div class="small muted" style="margin-bottom:6px">Сколько уроков оплатили:</div>
      <div class="chips big-chips" id="cnt-chips">${[1, 4, 8, 10, 12].map((n) => `<button type="button" class="chip" data-n="${n}">${n}</button>`).join('')}</div>
      <div class="grid-3">
        <label class="field"><span>Сколько уроков</span><input class="input" type="number" name="count" min="1" max="100" inputmode="numeric" placeholder="8"></label>
        <label class="field"><span>Цена урока, ₴</span><input class="input" type="number" name="price" min="1" inputmode="numeric" value="${lastPrice || ''}" placeholder="350"></label>
        <label class="field"><span>Сумма, ₴</span><input class="input" type="number" name="amount" min="1" step="1" required inputmode="numeric" value="${defaults.amount ?? ''}" placeholder="2800"></label>
      </div>
      <details class="more-fields"><summary class="small muted">Дата оплаты и комментарий</summary>
        <label class="field mt"><span>Дата</span><input class="input" type="date" name="date" value="${toLocalInput(Date.now()).slice(0, 10)}" required></label>
        <label class="field"><span>Комментарий</span><input class="input" name="note" maxlength="200" placeholder="Например: наличными"></label>
      </details>
      <p class="small muted">Появится столько пустых кружков, сколько уроков. Долг ученика сразу перейдёт в эту оплату.</p>
      <button class="btn block big" type="submit">Внести оплату</button>
    </form>`,
  );
  const count = $('[name=count]', el);
  const price = $('[name=price]', el);
  const amount = $('[name=amount]', el);
  const note = $('[name=note]', el);
  const recalc = () => {
    const n = Number(count.value);
    const p = Number(price.value);
    if (n > 0 && p > 0) amount.value = n * p;
    if (n > 0 && (!note.value || /^\d+ урок/.test(note.value))) note.value = `${n} ${plural(n, 'урок', 'урока', 'уроков')}`;
  };
  count.addEventListener('input', recalc);
  $('#cnt-chips', el).addEventListener('click', (e) => {
    const c = e.target.closest('[data-n]');
    if (!c) return;
    $$('#cnt-chips .chip', el).forEach((x) => x.classList.toggle('on', x === c));
    count.value = c.dataset.n;
    recalc();
  });
  price.addEventListener('input', recalc);
  $('[name=name]', el)?.addEventListener('change', async (e) => {
    // Существующий ученик: подставить его цену урока
    const s = students.find((x) => x.name.trim().toLowerCase() === e.target.value.trim().toLowerCase());
    if (s && !price.value) {
      const f = (await api(`/students/${s.id}`)).finance;
      const p = f.classes.find((c) => c.status === 'planned')?.price;
      if (p) {
        price.value = p;
        recalc();
      }
    }
  });
  $('#pay-chips', el)?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (!b) return;
    $$('#pay-chips .chip', el).forEach((c) => c.classList.toggle('on', c === b));
    amount.value = b.dataset.v;
    if (finance?.debt_count) count.value = finance.debt_count;
  });
  onSubmit($('#f-pay', el), async (f) => {
    let sid = student?.id;
    if (!sid) {
      const name = f.name.trim();
      const found = students.find((x) => x.name.trim().toLowerCase() === name.toLowerCase());
      sid = found ? found.id : (await api('/students', { method: 'POST', body: { name, level: 'B1' } })).ids[0];
    }
    const [y, m, d] = f.date.split('-').map(Number);
    const today = toLocalInput(Date.now()).slice(0, 10) === f.date;
    const r = await api('/payments', {
      method: 'POST',
      body: {
        student_id: sid,
        amount: Number(f.amount),
        lesson_price: Number(f.price) > 0 ? Number(f.price) : null,
        lessons: Number(f.count) > 0 ? Number(f.count) : Number(f.price) > 0 ? Math.floor(Number(f.amount) / Number(f.price)) : 0,
        note: f.note,
        paid_at: today ? Date.now() : new Date(y, m - 1, d, 12).getTime(),
      },
    });
    close();
    toast(`Внесено ✓${r.absorbed ? ` Закрыто долгов: ${r.absorbed}.` : ''}${r.prepaid ? ` Наперёд: ${lessonsWord(r.prepaid)}` : ''}${r.debt_count ? ` Ещё не оплачено: ${lessonsWord(r.debt_count)}` : ''}`);
    render();
  });
}

/** Свободное окно / занятое время из графика. */
function slotRow(s, attrs = '') {
  const long = toMinutesStr(s.end) - toMinutesStr(s.start) > 60;
  const label = s.kind === 'free' ? (long ? `свободно до ${s.end}` : 'свободно') : `занято до ${s.end}`;
  return `<div class="row sched slot ${s.kind}" ${attrs}><div class="sched-time"><b>${s.start}</b></div>
    <div class="row-main"><div class="row-sub">${label}</div></div>${s.kind === 'free' && attrs ? '<div class="row-end small">+ урок</div>' : ''}</div>`;
}
const WORK_FROM = 9, WORK_TO = 22; // рабочие часы: окна 9:00 … 21:00
const toMinutesStr = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const fromMinutesStr = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const DURATIONS = [60, 90, 120, 150, 180];
const durLabel = (m) => (m % 60 ? `${Math.floor(m / 60)},5 ч` : `${m / 60} ч`);

// ───────── Расписание недели (реальные уроки) ─────────
// У каждой недели свой текст (копия постоянного графика). Любая правка здесь меняет только эту неделю.

let schedStudents = [];

/** Применить правку к тексту недели и сохранить. */
async function saveWeekLines(d, mutate, okText = 'Сохранено ✓') {
  const lines = d.text.split('\n');
  mutate(lines);
  const text = lines.join('\n');
  const { errors } = parseSchedule(text);
  if (errors.length) throw new Error(`Не получилось: ${errors[0].message}`);
  const r = await api('/week', { method: 'PUT', body: { week: d.week, text } });
  toast(r.created?.length ? `${okText} Новый ученик: ${r.created.join(', ')}` : okText);
  render();
}

/** Вставить строку в нужный день (по времени). */
function insertLine(lines, items, day, start, text) {
  const dayItems = items.filter((i) => i.day === day);
  const after = dayItems.filter((i) => toMinutesStr(i.start) <= toMinutesStr(start)).pop();
  if (after) return lines.splice(after.line, 0, text);
  if (dayItems.length) return lines.splice(dayItems[0].line - 1, 0, text);
  const header = lines.findIndex((l) => dayIndex(l) === day);
  if (header >= 0) return lines.splice(header + 1, 0, text);
  lines.push('', DAY_NAMES[day], text);
}

/**
 * Поставить урок в день: если время попадает в свободное окно — занять его (остаток окна останется свободным),
 * иначе просто вставить строку по времени. `skipLine` — строка, которую не трогаем (старое место урока).
 */
function placeLesson(lines, items, day, startMin, durMin, lessonText, skipLine = null) {
  const endMin = startMin + durMin;
  const win = items.find(
    (i) => i.day === day && i.kind === 'free' && i.line !== skipLine && toMinutesStr(i.start) <= startMin && toMinutesStr(i.end) >= endMin,
  );
  if (win) {
    const parts = [];
    if (startMin > toMinutesStr(win.start)) parts.push(formatLine({ kind: 'free', start: win.start, end: fromMinutesStr(startMin) }));
    parts.push(lessonText);
    if (endMin < toMinutesStr(win.end)) parts.push(formatLine({ kind: 'free', start: fromMinutesStr(endMin), end: win.end }));
    lines.splice(win.line - 1, 1, ...parts);
    return;
  }
  insertLine(lines, items, day, fromMinutesStr(startMin), lessonText);
}

/** Когда ученик занимается по постоянному графику: «пн 14:00, ср 15:00» — чтобы отличать одинаковые имена. */
let tplNames = [];
const whenOf = (name) =>
  tplNames
    .filter((i) => i.name === name)
    .map((i) => `${DAY_SHORT[i.day]} ${i.start.replace(/^0/, '')}`)
    .join(', ');
function studentsDatalist() {
  const names = [...new Set(schedStudents.map((s) => s.name))];
  return `<datalist id="students-dl">${names.map((n) => `<option value="${esc(n)}" label="${esc(whenOf(n) || 'нет в постоянном графике')}">`).join('')}</datalist>`;
}

function lessonFields(it, { withDay = false } = {}) {
  const dur = it.end ? toMinutesStr(it.end) - toMinutesStr(it.start) : 60;
  const durs = DURATIONS.includes(dur) ? DURATIONS : [...DURATIONS, dur].sort((a, b) => a - b);
  return `
    ${withDay ? `<label class="field"><span>День</span><select class="input" name="day">${DAY_NAMES.map((n, i) => `<option value="${i}" ${i === it.day ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : ''}
    <label class="field"><span>Ученик</span><input class="input" name="name" list="students-dl" required maxlength="80" value="${esc(it.name ?? '')}" placeholder="Имя (новое имя станет учеником)" autocomplete="off"></label>
    ${studentsDatalist()}
    <div class="grid-3">
      <label class="field"><span>Начало</span><input class="input" type="time" name="start" step="300" value="${it.start}" required></label>
      <label class="field"><span>Длительность</span><select class="input" name="dur">${durs.map((m) => `<option value="${m}" ${m === dur ? 'selected' : ''}>${durLabel(m)}</option>`).join('')}</select></label>
      <label class="field"><span>Цена, ₴</span><input class="input" type="number" name="price" min="0" required inputmode="numeric" value="${it.price ?? ''}" placeholder="350"></label>
    </div>`;
}

const lineFromForm = (f, extra = {}) => {
  const start = f.start.slice(0, 5);
  return formatLine({ kind: 'lesson', start, end: fromMinutesStr(toMinutesStr(start) + Number(f.dur)), name: f.name.trim(), price: Number(f.price), ...extra });
};

/** Последняя цена ученика в этой неделе или в постоянном графике (для подсказки). */
function priceOf(d, name) {
  const n = name.trim().toLowerCase();
  const b = baseName(name);
  return (
    d.items.find((i) => i.kind === 'lesson' && i.name.trim().toLowerCase() === n)?.price ??
    (d.tpl_names ?? []).find((i) => i.name.trim().toLowerCase() === n)?.price ??
    (d.tpl_names ?? []).find((i) => baseName(i.name) === b)?.price ??
    ''
  );
}

/** Имя без эмодзи и значков: «София🌸» → «софия». */
const baseName = (s) => String(s).replace(/[^\p{L}\p{N}\s.'-]/gu, '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/ё/g, 'е');

/**
 * Какой это ученик: «София» без значка → смотрим, какая София стоит в этот час в постоянном графике.
 * Если непонятно — спрашиваем. Возвращает имя или null (передумали).
 */
async function resolveName(d, day, start, typed) {
  const name = typed.trim();
  const b = baseName(name);
  const all = new Set([...(schedStudents ?? []).map((s) => s.name), ...(d.tpl_names ?? []).map((i) => i.name)]);
  const same = [...all].filter((n) => baseName(n) === b).sort((x, y) => x.localeCompare(y, 'ru'));
  const marked = (n) => /[^\p{L}\p{N}\s.'-]/u.test(n); // со значком/эмодзи
  if (!same.length) return name; // новый человек
  if (same.length === 1 && same[0] === name) return name; // такой один
  if (marked(name) && same.includes(name)) return name; // написали точно, со значком
  // по постоянному графику: кто в этот час
  const here = (d.tpl_names ?? []).find((i) => i.day === day && i.start === start && baseName(i.name) === b);
  if (here) return here.name;
  const opts = same;
  return new Promise((resolve) => {
    let done = false;
    const { el, close } = sheet(
      `Кто это — ${esc(name)}?`,
      `<div class="big-actions">${opts.map((n) => `<button class="btn ghost big block" data-n="${esc(n)}">${esc(n)}<span class="small muted" style="font-weight:500;margin-left:8px">${esc(whenOf(n) || 'нет в постоянном')}</span></button>`).join('')}
        ${same.includes(name) ? '' : `<button class="btn ghost block" data-n="${esc(name)}">＋ Новый ученик «${esc(name)}»</button>`}</div>`,
    );
    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-n]');
      if (!btn) return;
      done = true;
      close();
      resolve(btn.dataset.n);
    });
    // закрыли окно без выбора
    const obs = new MutationObserver(() => {
      if (!document.body.contains(el) && !done) {
        obs.disconnect();
        resolve(null);
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  });
}

/** Урок недели: всё редактируется, отмена с переносом. */
function openLessonItem(d, it) {
  const st = it.status ?? (it.cancelled ? 'cancelled' : 'ok');
  const statusSel = `<label class="field"><span>Статус</span><select class="input" name="status">
      <option value="ok" ${st === 'ok' ? 'selected' : ''}>Проводится</option>
      <option value="pending" ${st === 'pending' ? 'selected' : ''}>Отменён — нужно перенести</option>
      <option value="cancelled" ${st === 'cancelled' ? 'selected' : ''}>Отменён без переноса</option>
      ${st === 'moved' ? `<option value="moved" selected>Перенесён → ${DAY_SHORT[it.to.day]}, ${it.to.time}</option>` : ''}
    </select></label>`;
  const { el, close } = sheet(
    `${DAY_NAMES[it.day]}, ${it.start}`,
    `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><b>${esc(it.name)}</b>${itemPayBadge(d, it)}</div>
    ${it.from ? `<p class="small muted">↩ Это перенос с ${DAY_NAMES[it.from.day].toLowerCase()}, ${it.from.time}</p>` : ''}
    <div class="row-gap mt">
      ${st === 'ok' || st === 'pending' ? `<button class="btn ${st === 'pending' ? '' : 'secondary'} block" data-a="move">↪ Перенести на другое время</button>` : ''}
      ${st === 'ok' ? `<button class="btn ghost block" data-a="cancel-move">⏳ Отменить и перенести позже</button>` : ''}
      ${st !== 'ok' ? `<button class="btn ghost block" data-a="other">➕ Поставить другого ученика в это время</button>` : ''}
    </div>
    <form id="f-item" class="mt">
      ${lessonFields(it)}
      ${statusSel}
      <button class="btn block big" type="submit">Сохранить</button>
    </form>
    <p class="small muted">Изменения — только для этой недели. Следующие недели — по постоянному графику.</p>
    <div class="row-gap">
      ${it.student_id && st === 'ok' ? `<button class="btn ghost block" data-a="pay">💰 Оплата наперёд (пакет)</button>` : ''}
      <button class="btn ghost block" data-a="free">🕳 Убрать урок совсем</button>
      ${it.student_id ? `<button class="btn ghost block" data-a="practice">🤖 Открыть практику с ботом</button>
      <a class="btn ghost block" href="#/students/${it.student_id}">Карточка ученика</a>` : ''}
    </div>`,
  );

  // Связанные уроки переноса: откуда пришёл этот урок / куда ушёл
  const origin = it.from
    ? d.items.find((o) => o.kind === 'lesson' && o.status === 'moved' && o.name === it.name && o.day === it.from.day && o.start === it.from.time)
    : null;
  const target =
    st === 'moved' ? d.items.find((o) => o.kind === 'lesson' && o.from && o.name === it.name && o.from.day === it.day && o.from.time === it.start) : null;

  onSubmit($('#f-item', el), async (f) => {
    const status = f.status;
    await saveWeekLines(d, (lines) => {
      lines[it.line - 1] = lineFromForm(f, { status, to: status === 'moved' ? it.to : undefined, from: status === 'ok' ? it.from : undefined });
      // Перенесённый урок вернули обратно — урок-перенос на новом месте убираем
      if (st === 'moved' && status !== 'moved' && target) lines[target.line - 1] = formatLine({ kind: 'free', start: target.start, end: target.end });
    });
    close();
  });
  el.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (e.target.closest('a.btn')) close();
    try {
      if (a === 'move') {
        close();
        openMoveItem(d, it);
      } else if (a === 'cancel-move') {
        await saveWeekLines(d, (lines) => (lines[it.line - 1] = formatLine({ ...it, status: 'pending', from: undefined })), `${it.name}: ждёт переноса ⏳`);
        close();
      } else if (a === 'other') {
        close();
        openFreeItem(d, { day: it.day, start: it.start, end: it.end, kind: 'free', line: null, after: it.line });
      } else if (a === 'mark') {
        const [y, m, dd] = d.week.split('-').map(Number);
        const date = isoDate(new Date(y, m - 1, dd + it.day, 12).getTime());
        const r = await api('/marks', { method: 'POST', body: { student_id: it.student_id, date } });
        close();
        toast(r.paid ? `✓ ${it.name}: ${shortDate(date)} — закрашено (осталось наперёд ${r.prepaid})` : `${it.name}: ${shortDate(date)} — оплаченных уроков нет, записано в «не оплачено»`);
      } else if (a === 'pay') {
        close();
        openPaymentSheet({ id: it.student_id, name: it.name }, null, { price: it.price });
      } else if (a === 'free') {
        if (!confirm(`Убрать урок ${it.name} в ${it.start} на этой неделе? Время станет свободным.`)) return;
        await saveWeekLines(
          d,
          (lines) => {
            lines[it.line - 1] = formatLine({ kind: 'free', start: it.start, end: it.end });
            if (origin) lines[origin.line - 1] = formatLine({ ...origin, status: 'pending', to: undefined });
            if (target) lines[target.line - 1] = formatLine({ kind: 'free', start: target.start, end: target.end });
          },
          origin ? 'Перенос убран — исходный урок снова ждёт переноса' : 'Урок убран ✓',
        );
        close();
      } else if (a === 'practice') {
        close();
        openLessonForm((await api(`/students/${it.student_id}`)).student);
      }
    } catch (err) {
      if (!(err instanceof AuthError)) toast(err.message);
    }
  });
}

/** Перенести урок на другое время этой недели (видно откуда → куда). */
function openMoveItem(d, it) {
  const now = Date.now();
  const [y, mo, dd] = d.week.split('-').map(Number);
  const dur = toMinutesStr(it.end) - toMinutesStr(it.start);
  // Свободные окна недели (ещё не прошедшие) — подсказки
  const wins = d.items
    .filter((w) => w.kind === 'free')
    .flatMap((w) => {
      const out = [];
      for (let m = toMinutesStr(w.start); m + 60 <= toMinutesStr(w.end); m += 60) out.push({ day: w.day, time: fromMinutesStr(m) });
      return out;
    })
    .filter((w) => new Date(y, mo - 1, dd + w.day, ...w.time.split(':').map(Number)).getTime() > now);
  const durs = [...new Set([...DURATIONS, dur])].sort((a, b) => a - b);
  const { el, close } = sheet(
    `Перенести · ${it.name}`,
    `<p class="muted" style="margin-top:0">С ${DAY_SHORT[it.day]}, ${it.start}. На старом месте останется пометка «перенесён», а время освободится.</p>
    ${
      wins.length
        ? `<div class="small muted" style="margin-bottom:6px">Свободные окна:</div><div class="chips" id="wins">${wins
            .slice(0, 30)
            .map((w) => `<button type="button" class="chip" data-day="${w.day}" data-time="${w.time}">${DAY_SHORT[w.day]} ${w.time}</button>`)
            .join('')}</div>`
        : ''
    }
    <form id="f-move">
      <label class="field"><span>День</span><select class="input" name="day">${DAY_NAMES.map((n, i) => `<option value="${i}" ${i === it.day ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <div class="grid-2">
        <label class="field"><span>Начало</span><input class="input" type="time" name="start" step="300" value="${it.start}" required></label>
        <label class="field"><span>Длительность</span><select class="input" name="dur">${durs.map((m) => `<option value="${m}" ${m === dur ? 'selected' : ''}>${durLabel(m)}</option>`).join('')}</select></label>
      </div>
      <button class="btn block big" type="submit">Перенести</button>
    </form>`,
  );
  $('#wins', el)?.addEventListener('click', (e) => {
    const c = e.target.closest('[data-day]');
    if (!c) return;
    $$('#wins .chip', el).forEach((x) => x.classList.toggle('on', x === c));
    $('[name=day]', el).value = c.dataset.day;
    $('[name=start]', el).value = c.dataset.time;
  });
  onSubmit($('#f-move', el), async (f) => {
    const day = Number(f.day);
    const start = f.start.slice(0, 5);
    const mins = Number(f.dur);
    if (day === it.day && start === it.start) throw new Error('Выбери другое время');
    await saveWeekLines(
      d,
      (lines) => {
        // 1) старое место: «перенос → день время» (меняем строку на месте — номера строк не сдвигаются)
        lines[it.line - 1] = formatLine({ ...it, status: 'moved', to: { day, time: start }, from: undefined });
        // 2) новое место: урок с пометкой «с …»
        const text = formatLine({
          kind: 'lesson',
          start,
          end: fromMinutesStr(toMinutesStr(start) + mins),
          name: it.name,
          price: it.price,
          status: 'ok',
          from: it.from ?? { day: it.day, time: it.start },
        });
        placeLesson(lines, d.items, day, toMinutesStr(start), mins, text, it.line);
      },
      `${it.name}: ${DAY_SHORT[it.day]} ${it.start} → ${DAY_SHORT[day]} ${start} ✓`,
    );
    close();
  });
}

/** Свободное окно: поставить туда урок. */
function openFreeItem(d, it) {
  const winStart = toMinutesStr(it.start), winEnd = toMinutesStr(it.end);
  const { el, close } = sheet(
    `Свободно · ${DAY_NAMES[it.day]}`,
    `<p class="muted" style="margin-top:0">Окно ${it.start}–${it.end}. Поставь сюда урок — только на эту неделю.</p>
    <form id="f-free">
      ${lessonFields({ day: it.day, start: it.start, end: fromMinutesStr(Math.min(winStart + 60, winEnd > winStart ? Math.max(winStart + 60, 0) : winStart + 60)) })}
      <button class="btn block big mt" type="submit">Поставить урок</button>
    </form>
    ${it.line == null ? '' : it.kind === 'free' ? `<button class="btn ghost block mt" data-a="busy">Отметить как занятое</button>` : `<button class="btn ghost block mt" data-a="unbusy">Сделать свободным</button>`}`,
  );
  const nameInput = $('[name=name]', el), priceInput = $('[name=price]', el);
  // цена подставляется сразу, пока пишешь имя (а не при переходе в поле цены — иначе цена склеивалась)
  let auto = true;
  priceInput.addEventListener('input', () => (auto = false));
  nameInput.addEventListener('input', () => {
    if (auto) priceInput.value = priceOf(d, nameInput.value);
  });
  onSubmit($('#f-free', el), async (f) => {
    const s = toMinutesStr(f.start.slice(0, 5)), e = s + Number(f.dur);
    await saveWeekLines(
      d,
      (lines) => {
        // Урок + оставшиеся свободные части окна до и после
        const parts = [];
        if (it.line == null) {
          // Время отменённого урока: новый урок ставим рядом, отметка об отмене остаётся
          lines.splice(it.after, 0, lineFromForm(f));
          return;
        }
        if (s > winStart) parts.push(formatLine({ kind: 'free', start: it.start, end: fromMinutesStr(s) }));
        parts.push(lineFromForm(f));
        if (e < winEnd) parts.push(formatLine({ kind: 'free', start: fromMinutesStr(e), end: it.end }));
        lines.splice(it.line - 1, 1, ...parts);
      },
      'Урок поставлен ✓',
    );
    close();
  });
  el.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    try {
      if (a === 'busy' || a === 'unbusy') {
        await saveWeekLines(d, (lines) => (lines[it.line - 1] = formatLine({ ...it, kind: a === 'busy' ? 'busy' : 'free' })));
        close();
      }
    } catch (err) {
      if (!(err instanceof AuthError)) toast(err.message);
    }
  });
}

/** Новый урок в эту неделю (в любой день и время). */
function openAddItem(d) {
  const today = (new Date().getDay() + 6) % 7;
  const { el, close } = sheet(
    'Урок на эту неделю',
    `<form id="f-add">
      ${lessonFields({ day: d.week === d.current ? today : 0, start: '18:00', end: '19:00' }, { withDay: true })}
      <p class="small muted" style="margin-top:0">Добавится только в эту неделю. Чтобы урок был каждую неделю — добавь его в постоянный график.</p>
      <button class="btn block big" type="submit">Добавить</button>
    </form>`,
  );
  const nameInput = $('[name=name]', el), priceInput = $('[name=price]', el);
  // цена подставляется сразу, пока пишешь имя (а не при переходе в поле цены — иначе цена склеивалась)
  let auto = true;
  priceInput.addEventListener('input', () => (auto = false));
  nameInput.addEventListener('input', () => {
    if (auto) priceInput.value = priceOf(d, nameInput.value);
  });
  onSubmit($('#f-add', el), async (f) => {
    const start = f.start.slice(0, 5);
    const who = await resolveName(d, Number(f.day), start, f.name);
    if (!who) return;
    f.name = who;
    const busy = d.items.filter((x) => isActive(x) && x.day === Number(f.day) && toMinutesStr(x.start) <= toMinutesStr(start) && toMinutesStr(x.end) > toMinutesStr(start));
    if (busy.length && !confirm(`${['В понедельник', 'Во вторник', 'В среду', 'В четверг', 'В пятницу', 'В субботу', 'В воскресенье'][Number(f.day)]} в ${start} уже записан(а) ${busy.map((x) => x.name).join(', ')}.\n\nВсё равно записать в это же время?`)) return;
    await saveWeekLines(
      d,
      (lines) => {
        // свободный час на это время больше не нужен
        const free = d.items.find((x) => x.kind === 'free' && x.day === Number(f.day) && x.start === start && toMinutesStr(x.end) - toMinutesStr(x.start) === 60);
        if (free) lines[free.line - 1] = '\u0000';
        insertLine(lines, d.items, Number(f.day), start, lineFromForm(f));
        for (let i = lines.length - 1; i >= 0; i--) if (lines[i] === '\u0000') lines.splice(i, 1);
      },
      'Урок добавлен ✓',
    );
    close();
  });
}

function itemPayBadge(d, it) {
  if (it.status === 'pending') return '<span class="badge amber">⏳ ждёт переноса</span>';
  if (it.status === 'moved') return `<span class="badge blue">→ ${DAY_SHORT[it.to.day]}, ${it.to.time}</span>`;
  if (it.cancelled) return '<span class="badge">отменён</span>';
  return '';
}

// ───────── Простая неделя «как листок» ─────────
// Нажала на час → ✓ Оплатил(а) / ✗ Отменил(а) / ↔ Заменить. Пустой час → вписать имя.
const PAY_CHIP = {
  paid: '<span class="pay-chip ok">✓ оплачено</span>',
  package: '<span class="pay-chip ok">✓ оплачено</span>',
  unpaid: '<span class="pay-chip bad">не оплачено</span>',
  prepaid: '<span class="pay-chip soft">оплачено наперёд</span>',
  future: '',
  early: '<span class="pay-chip gray" title="Урок раньше «Очистить» — не считается долгом">не считается</span>',
};
const isActive = (it) => it.kind === 'lesson' && !it.cancelled;
// Отменённый урок, за который платят: оплачен / должен / без оплаты
const isChargedCancel = (it) => it.kind === 'lesson' && it.cancelled && (it.pay === 'paid' || it.charge);
const cancelPayText = (it) =>
  it.pay === 'paid' ? '<span class="green-text">✓ оплачено</span>'
  : it.pay === 'package' || it.pay === 'prepaid' ? '<span class="green-text">✓ оплачено (из пакета)</span>'
  : it.pay === 'unpaid' ? '<span class="red-text">не оплачено</span>'
  : it.charge ? 'должен(на) оплатить' : 'без оплаты, час свободен';
const cancelChip = (it) =>
  it.pay === 'paid' || it.pay === 'package' || it.pay === 'prepaid' ? '<span class="pay-chip ok">✓ оплачено</span>'
  : it.pay === 'unpaid' ? '<span class="pay-chip bad">не оплачено</span>'
  : it.charge ? '<span class="pay-chip soft-bad">должен(на)</span>' : '';
const debtDates = (s) => s.debt_dates.map((t) => shortDate(t) + ((s.debt_cancel || []).includes(t) ? ' (отмена)' : '')).join(', ');

/** Записать ученика в свободный час (одно поле — имя). */
function openSimpleFree(d, it) {
  // Свободное окно на несколько часов: можно выбрать, в какой час записать
  const hours = [];
  for (let m = toMinutesStr(it.start); m < toMinutesStr(it.end); m += 60) hours.push(fromMinutesStr(m));
  const { el, close } = sheet(
    `${DAY_NAMES[it.day]}, ${it.start}`,
    `<form id="f-sf">
      <label class="field"><span>Кто придёт</span><input class="input big-input" name="name" list="students-dl" required maxlength="80" placeholder="Имя" autocomplete="off" autofocus></label>
      ${studentsDatalist()}
      <label class="field"><span>Цена, ₴</span><input class="input" type="number" name="price" min="0" inputmode="numeric" placeholder="350" required></label>
      ${hours.length > 1 ? `<label class="field"><span>Во сколько</span><select class="input" name="at">${hours.map((h) => `<option>${h}</option>`).join('')}</select></label>` : ''}
      <button class="btn block big" type="submit">Записать</button>
    </form>`,
  );
  const name = $('[name=name]', el), price = $('[name=price]', el);
  const fillPrice = () => {
    const p = priceOf(d, name.value);
    if (p && !price.value) price.value = p;
  };
  name.addEventListener('change', fillPrice);
  name.addEventListener('input', fillPrice);
  onSubmit($('#f-sf', el), async (f) => {
    const at = f.at || it.start;
    const who = await resolveName(d, it.day, at, f.name);
    if (!who) return;
    f.name = who;
    const s = toMinutesStr(at), e = s + 60;
    const winEnd = toMinutesStr(it.end);
    await saveWeekLines(
      d,
      (lines) => {
        if (it.virtual) return insertLine(lines, d.items, it.day, at, formatLine({ kind: 'lesson', start: at, end: fromMinutesStr(e), name: f.name.trim(), price: Number(f.price) }));
        const parts = [];
        if (s > toMinutesStr(it.start)) parts.push(formatLine({ kind: 'free', start: it.start, end: at })); // часы до — остаются свободными
        parts.push(formatLine({ kind: 'lesson', start: at, end: fromMinutesStr(e), name: f.name.trim(), price: Number(f.price) }));
        if (e < winEnd) parts.push(formatLine({ kind: 'free', start: fromMinutesStr(e), end: it.end }));
        lines.splice(it.line - 1, 1, ...parts);
      },
      `${f.name.trim()} — ${at} ✓`,
    );
    close();
  });
}

/** Урок: три главные кнопки. Всё остальное — в «ещё». */
function openSimpleLesson(d, it, group) {
  const cancelled = it.cancelled;
  const payLine =
    it.pay === 'paid' ? '<span class="green-text">✓ оплачено</span>'
    : it.pay === 'package' ? `<span class="green-text">✓ оплачено</span> <span class="small muted">— из оплаты, внесённой в «Оплатах»</span><br><a class="link-btn small" href="#/students/${it.student_id}">Посмотреть / убрать оплату →</a>`
    : it.pay === 'unpaid' ? '<span class="red-text">не оплачено</span>'
    : it.pay === 'prepaid' ? '<span class="green-text">оплачено наперёд</span>' : '';
  const { el, close } = sheet(
    `${DAY_NAMES[it.day]}, ${it.start}`,
    `<div class="lesson-head"><b class="${cancelled ? 'struck' : ''}">${esc(it.name)}</b><span class="muted">${money(it.price)}</span></div>
    ${cancelled ? `<p class="muted" style="margin:4px 0 0">Отменил(а) · ${cancelPayText(it)}</p>` : payLine ? `<p style="margin:4px 0 0">${payLine}</p>` : ''}
    ${cancelled ? `<div class="cancel-pay">
        <span class="small muted">Оплата за отменённый урок</span>
        <div class="segmented">
          <button data-a="c-paid" class="${it.pay === 'paid' ? 'on' : ''}">✓ Оплатил(а)</button>
          <button data-a="c-debt" class="${it.charge && it.pay !== 'paid' ? 'on' : ''}">Должен(на)</button>
          <button data-a="c-free" class="${!it.charge && it.pay !== 'paid' ? 'on' : ''}">Без оплаты</button>
        </div></div>` : ''}
    ${!cancelled ? group.filter((g) => g !== it && g.kind === 'lesson' && g.cancelled).map((g) => `
      <button class="row cancel-mini" data-a="open-gone" data-line="${g.line}">
        <span><s class="struck">${esc(g.name)}</s> <span class="small muted">отменил(а)</span></span>${cancelChip(g) || '<span class="small muted">без оплаты ›</span>'}</button>`).join('') : ''}
    <div class="big-actions">
      ${
        cancelled
          ? `${group.some((g) => g !== it && isActive(g)) ? '' : `<button class="btn big block" data-a="other">＋ Записать другого</button>`}
             <button class="btn ghost big block" data-a="restore">↩ Вернуть урок</button>`
          : `${it.pay === 'paid'
              ? `<button class="btn ghost big block" data-a="unpay">Снять оплату</button>`
              : it.pay === 'package' || it.pay === 'prepaid' ? ''
              : `<button class="btn big block pay-btn" data-a="pay">✓ Оплатил(а)</button>`}
             <button class="btn ghost big block" data-a="cancel">✗ Отменил(а)</button>
             <div class="replace-box"><button class="btn ghost big block" data-a="replace">↔ Заменить на другого</button></div>`
      }
    </div>
    ${it.note ? `<p class="small" style="margin:8px 0 0">📝 ${esc(it.note)}</p>` : ''}
    <button class="link-btn mt" data-a="note">📝 ${it.note ? 'Изменить заметку' : 'Заметка'}</button> ·
    <button class="link-btn mt" data-a="more">Ещё: перенести, время, цена…</button>`,
  );
  el.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    try {
      if (a === 'c-paid' || a === 'c-debt' || a === 'c-free') {
        if (!it.student_id || !it.starts_at) throw new Error('Не нашёл урок — обнови страницу');
        const body = { student_id: it.student_id, starts_at: it.starts_at };
        if (a === 'c-paid') Object.assign(body, { paid: true });
        if (a === 'c-debt') Object.assign(body, { charge: true, paid: false });
        if (a === 'c-free') Object.assign(body, { charge: false });
        await api('/lesson-pay', { method: 'POST', body });
        close();
        toast(a === 'c-paid' ? `✓ ${it.name} — отмена оплачена` : a === 'c-debt' ? `${it.name} — должен(на) за отмену` : `${it.name} — отмена без оплаты`);
        render();
      } else if (a === 'open-gone') {
        const g = d.items.find((x) => x.line === Number(e.target.closest('[data-line]').dataset.line));
        close();
        openSimpleLesson(d, g, group);
      } else if (a === 'pay' || a === 'unpay') {
        if (!it.student_id || !it.starts_at) throw new Error('Не нашёл урок — обнови страницу');
        await api('/lesson-pay', { method: 'POST', body: { student_id: it.student_id, starts_at: it.starts_at, paid: a === 'pay' } });
        close();
        toast(a === 'pay' ? `✓ ${it.name} — оплачено` : 'Оплата снята');
        render();
      } else if (a === 'cancel') {
        await saveWeekLines(d, (lines) => (lines[it.line - 1] = formatLine({ ...it, status: 'cancelled', to: undefined })), `${it.name} — отменил(а)`);
        close();
      } else if (a === 'restore') {
        if (group.some((g) => g !== it && isActive(g))) throw new Error('В это время уже записан другой ученик');
        await saveWeekLines(d, (lines) => (lines[it.line - 1] = formatLine({ ...it, status: 'ok', cancelled: false, to: undefined })), 'Урок возвращён');
        close();
      } else if (a === 'replace' || a === 'other') {
        const box = a === 'replace' ? $('.replace-box', el) : $('.big-actions', el);
        box.innerHTML = `<form id="f-rep" class="mt">
          <label class="field"><span>Кто вместо ${esc(it.name)}</span><input class="input big-input" name="name" list="students-dl" required maxlength="80" placeholder="Имя" autocomplete="off"></label>
          ${studentsDatalist()}
          <label class="field"><span>Цена, ₴</span><input class="input" type="number" name="price" min="0" inputmode="numeric" value="${it.price}" required></label>
          <button class="btn big block" type="submit">Записать</button></form>`;
        const nm = $('[name=name]', el);
        nm.focus();
        nm.addEventListener('change', () => {
          const p = priceOf(d, nm.value);
          if (p) $('[name=price]', el).value = p;
        });
        onSubmit($('#f-rep', el), async (f) => {
          const who = await resolveName(d, it.day, it.start, f.name);
          if (!who) return;
          f.name = who;
          await saveWeekLines(
            d,
            (lines) => {
              lines[it.line - 1] = formatLine({ ...it, status: 'cancelled', to: undefined }); // старое имя — зачёркнуто
              lines.splice(it.line, 0, formatLine({ kind: 'lesson', start: it.start, end: it.end, name: f.name.trim(), price: Number(f.price) }));
            },
            `${it.name} → ${f.name.trim()} ✓`,
          );
          close();
        });
      } else if (a === 'note') {
        const n = prompt('Заметка к уроку (например: оплачено 300)', it.note ?? '');
        if (n === null) return;
        const note = n.replace(/[()]/g, '').trim() || undefined;
        await saveWeekLines(d, (lines) => (lines[it.line - 1] = formatLine({ ...it, note })), note ? '📝 Заметка сохранена' : 'Заметка убрана');
        close();
      } else if (a === 'more') {
        close();
        openLessonItem(d, it);
      }
    } catch (err) {
      if (!(err instanceof AuthError)) toast(err.message);
    }
  });
}

async function pageSchedule(week) {
  const [d, st] = await Promise.all([api(`/week${week ? `?week=${week}` : ''}`), api('/students')]);
  schedStudents = st.students.filter((s) => !s.archived);
  tplNames = d.tpl_names ?? [];
  setHeader({
    title: 'Расписание',
    action: `<a class="btn secondary" style="min-height:38px;padding:6px 12px" href="#/template">📋 Постоянный<span class="hide-sm"> график</span></a>`,
  });
  setFab(null);

  const from = new Date(`${d.week}T00:00:00`);
  const last = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6);
  const range =
    from.getMonth() === last.getMonth()
      ? `${from.getDate()}–${last.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}`
      : `${from.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })} – ${last.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}`;
  const label = d.week === d.current ? 'эта неделя' : d.prev === d.current ? 'следующая неделя' : d.next === d.current ? 'прошлая неделя' : d.week > d.current ? 'будущая неделя' : 'прошедшая неделя';
  const todayKey = new Date().toDateString();
  const nowMs = Date.now();

  let html = `
    <div class="week-nav">
      <a class="icon-btn" href="#/schedule/${d.prev}" aria-label="Прошлая неделя">${icon('chevronL')}</a>
      <div class="week-title"><b>${range}</b><span>${label}</span></div>
      <a class="icon-btn" href="#/schedule/${d.next}" aria-label="Следующая неделя">${icon('chevronR')}</a>
    </div>
    ${d.week !== d.current ? `<a class="link-btn" href="#/schedule" style="display:block;text-align:center;margin:0 0 8px">Вернуться к этой неделе</a>` : ''}`;

  if (!d.has_template) {
    html += `<div class="card empty"><div class="emoji">🗓</div><b>Заполни постоянный график</b><br>Вставь его текстом, как в заметках, — каждая неделя будет начинаться с него.
      <div class="mt"><a class="btn" href="#/template">📋 Заполнить график</a></div></div>`;
    $('#view').innerHTML = html;
    return;
  }
  if (!d.text) {
    html += `<div class="card empty"><div class="emoji">🗓</div>Эта неделя раньше, чем начат график.</div>`;
    $('#view').innerHTML = html;
    return;
  }

  // Итог недели: кто оплатил, кто нет (только прошедшие уроки)
  const held = d.items.filter((it) => (isActive(it) || isChargedCancel(it)) && it.starts_at && it.starts_at <= nowMs && it.pay !== 'early');
  const paid = held.filter((it) => it.pay === 'paid' || it.pay === 'package');
  const unpaid = held.filter((it) => it.pay === 'unpaid');
  const byName = new Map();
  for (const it of unpaid) byName.set(it.name, (byName.get(it.name) ?? 0) + 1);
  if (held.length) {
    const cc = held.filter((it) => it.cancelled).length;
    html += `<div class="card week-sum ${unpaid.length ? 'has-debt' : ''}">
      <div class="ws-row"><b>Итог недели</b><span class="small muted">прошло уроков: ${held.length}${cc ? ` (платных отмен: ${cc})` : ''}</span></div>
      <div class="ws-row"><span class="green-text"><b>✓ оплатили: ${paid.length}</b></span><span class="${unpaid.length ? 'red-text' : 'muted'}"><b>✗ не оплатили: ${unpaid.length}</b></span></div>
      ${unpaid.length ? `<div class="ws-names">${[...byName].map(([n, c]) => `<span class="badge red">${esc(n)}${c > 1 ? ` ×${c}` : ''}</span>`).join('')}</div>` : ''}
    </div>`;
  }
  if (d.edited) html += `<div class="week-actions"><span class="badge amber">✏️ неделя изменена</span><button class="link-btn" data-act="reset">↺ Вернуть как в постоянном</button></div>`;

  for (let i = 0; i < 7; i++) {
    const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
    const items = d.items.filter((it) => it.day === i);
    // Рабочий день Златы 9:00–22:00: каждый час, где ничего не записано, — свободное окно
    for (let h = WORK_FROM; h < WORK_TO; h++) {
      const m = h * 60;
      if (!items.some((x) => toMinutesStr(x.start) <= m && toMinutesStr(x.end) > m))
        items.push({ kind: 'free', day: i, start: fromMinutesStr(m), end: fromMinutesStr(m + 60), virtual: true });
    }
    if (!items.length && i >= 5) continue;
    const isToday = day.toDateString() === todayKey;
    // Группы по времени: отменённый + записанный вместо него — одной строкой «~~Маша~~ → Оля»
    const groups = new Map();
    for (const it of items) {
      const k = it.start;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }
    const rows = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([start, g]) => {
      const lessons = g.filter((x) => x.kind === 'lesson');
      if (!lessons.length)
        return slotRow(g[0], g[0].virtual ? `data-vday="${g[0].day}" data-vstart="${g[0].start}" style="cursor:pointer"` : `data-line="${g[0].line}" style="cursor:pointer"`);
      const actives = lessons.filter(isActive);
      const gone = lessons.filter((x) => !isActive(x));
      const clash = actives.length > 1; // два урока в одно время — показать всех, а не одного
      const row = (active, gone) => {
        const main = active ?? gone[gone.length - 1];
        const names = `${gone.map((x) => `<s class="struck">${esc(x.name)}</s>${cancelChip(x) ? ` ${cancelChip(x).replace('pay-chip', 'pay-chip mini')}` : ''}`).join(' ')}${active ? `${gone.length ? ' <span class="muted">→</span> ' : ''}${esc(active.name)}` : ''}`;
        const cls = !active ? (gone.some((x) => x.pay === 'unpaid') ? 'cancelled-row unpaid' : 'cancelled-row') : active.pay === 'unpaid' ? 'unpaid' : '';
        return `<div class="row sched ${cls}" data-line="${main.line}">
        <div class="sched-time"><b>${start}</b><span>${main.end}</span></div>
        <div class="row-main"><div class="row-title">${names}</div><div class="row-sub">${active ? `${money(active.price)}${active.note ? ` · 📝 ${esc(active.note)}` : ''}` : `отменил(а) · ${isChargedCancel(main) ? money(main.price) : 'свободно'}`}${clash ? ' · <span class="amber-text">⚠ два урока в одно время</span>' : ''}</div></div>
        <div class="row-end">${active ? PAY_CHIP[active.pay] ?? '' : '<span class="add-chip">+ урок</span>'}</div></div>`;
      };
      if (!actives.length) return row(null, gone);
      return actives.map((a, i) => row(a, i === 0 ? gone : [])).join('');
      // (у отменённого без замены чип уже в имени)
    });
    const sum = items.filter(isActive).reduce((a, it) => a + it.price, 0);
    html += `<div class="section-title day ${isToday ? 'today' : ''}"><span>${day.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })}${isToday ? ' · сегодня' : ''}</span>
        <span class="small muted" style="font-weight:500">${sum ? money(sum) : ''}</span></div>
      ${rows.length ? `<div class="list">${rows.join('')}</div>` : '<div class="day-empty">Нет уроков</div>'}`;
  }
  html += `<p class="small muted" style="text-align:center;margin-top:18px">Нажми на час: ✓ оплатил · ✗ отменил · ↔ заменить. Пустой час — вписать имя.<br>
    <a class="link-btn" href="#/week-text/${d.week}">Редактировать неделю текстом</a> · <button class="link-btn" data-act="add">+ урок в другое время</button></p>`;

  $('#view').innerHTML = html;
  $('#view').onclick = async (e) => {
    try {
      if (e.target.closest('[data-act=reset]')) {
        if (!confirm('Вернуть эту неделю как в постоянном графике? Замены и отмены этой недели пропадут.')) return;
        await api('/week/reset', { method: 'POST', body: { week: d.week } });
        toast('Неделя как в постоянном графике ✓');
        return render();
      }
      if (e.target.closest('[data-act=add]')) return openAddItem(d);
      const v = e.target.closest('[data-vstart]');
      if (v) {
        const st = v.dataset.vstart;
        return openSimpleFree(d, { kind: 'free', day: Number(v.dataset.vday), start: st, end: fromMinutesStr(toMinutesStr(st) + 60), virtual: true });
      }
      const r = e.target.closest('[data-line]');
      if (!r) return;
      const it = d.items.find((x) => x.line === Number(r.dataset.line));
      if (it.kind !== 'lesson') return openSimpleFree(d, it);
      const group = d.items.filter((x) => x.day === it.day && x.start === it.start);
      openSimpleLesson(d, it, group);
      // «＋ урок» на отменённом часе — сразу поле «кто придёт»
      if (e.target.closest('.add-chip')) $('.sheet [data-a="other"]')?.click();
    } catch (err) {
      if (!(err instanceof AuthError)) toast(err.message);
    }
  };
}

// ───────── Текст графика: постоянный или конкретной недели ─────────
const TEMPLATE_HELP = `Понедельник
10:00 Мария 350
11:00
12:00 Оля 350

Вторник
9:00 — 12:00
13:00 Макс 350`;

function pageTemplate() {
  return pageTextEditor('template');
}
function pageWeekText(week) {
  return pageTextEditor('week', week);
}

async function pageTextEditor(mode, week = null) {
  const isWeek = mode === 'week';
  const [data, { students }] = await Promise.all([isWeek ? api(`/week?week=${week}`) : api('/template'), api('/students')]);
  const text = data.text;
  let savedText = text;
  const updated_at = data.updated_at;
  let title = 'Постоянный график';
  if (isWeek) {
    const from = new Date(`${week}T00:00:00`);
    const last = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6);
    title = `Неделя ${from.getDate()}.${String(from.getMonth() + 1).padStart(2, '0')}–${last.getDate()}.${String(last.getMonth() + 1).padStart(2, '0')}`;
  }
  setHeader({ title, back: isWeek ? `#/schedule/${week}` : '#/schedule' });
  const known = new Set(students.filter((s) => !s.archived).map((s) => s.name.trim().toLowerCase().replace(/\s+/g, ' ').replace(/ё/g, 'е')));

  $('#view').innerHTML = `
    <div class="editor-bar">
      <button class="btn secondary" id="toggle-edit">✏️ Редактировать текстом</button>
      <a class="btn ghost" href="${isWeek ? `#/schedule/${week}` : '#/schedule'}">📅 Недельный график</a>
    </div>
    <div id="editor">
    <details class="card help mt" ${text ? '' : 'open'}>
      <summary><b>Как заполнять</b></summary>
      <div class="small" style="margin-top:8px">Пиши как в заметках — можно просто вставить свои заметки целиком:
        <ul style="margin:6px 0;padding-left:18px">
          <li><code>Понедельник</code> — день недели</li>
          <li><code>10:00 Мария 350</code> — урок: время, имя, цена</li>
          <li><code>11:00</code> — свободное окно</li>
          <li><code>9:00 — 12:00</code> — свободно с 9:00 до 13:00 (время = начало часа)</li>
          <li><code>15:00 — 16:00 Иван 600</code> — урок на 2 часа, 15:00–17:00</li>
          <li><code>17:00 Ева 350 отмена</code> — отменён без переноса (не считается)</li>
          <li><code>17:00 Ева 350 перенос</code> — отменён, ждёт переноса</li>
          <li><code>17:00 Ева 350 перенос → ср 16:00</code> и <code>16:00 Ева 350 с вт 17:00</code> — перенос</li>
          <li><code>9:00 — 12:00 занято</code> — занятое время</li>
          <li>Одно имя = один ученик. Разных с одинаковым именем пиши с буквой: <code>София К.</code></li>
        </ul>
        Новые имена станут учениками автоматически.</div>
    </details>
    <textarea class="input tpl" id="tpl" spellcheck="false" placeholder="${esc(TEMPLATE_HELP)}">${esc(text)}</textarea>
    <div class="save-bar">
      ${!isWeek && text ? `<div class="segmented" id="apply" style="margin-bottom:8px"><button class="on" data-v="this">С этой недели</button><button data-v="next">Со следующей недели</button></div>` : ''}
      <button class="btn block big" id="save">${isWeek ? 'Сохранить неделю' : 'Сохранить график'}</button>
      <button class="btn ghost block" id="cancel-edit" style="margin-top:8px">Свернуть без сохранения</button></div>
    </div>
    <div id="preview"></div>
    <p class="small muted" id="updated" style="text-align:center">${updated_at ? `Последнее изменение: ${fmtWhen(updated_at)}` : ''}</p>`;

  const ta = $('#tpl');
  const autosize = () => {
    ta.style.height = 'auto';
    ta.style.height = Math.max(240, ta.scrollHeight + 4) + 'px';
  };
  let parsed;
  const okLabel = isWeek ? 'Сохранить неделю' : 'Сохранить график';
  const update = () => {
    parsed = parseSchedule(ta.value);
    const lessons = parsed.items.filter((i) => i.kind === 'lesson' && !i.cancelled);
    const total = lessons.reduce((a, i) => a + i.price, 0);
    const newNames = [...new Set(lessons.map((i) => i.name).filter((n) => !known.has(n.trim().toLowerCase().replace(/\s+/g, ' ').replace(/ё/g, 'е'))))];
    const people = new Set(lessons.map((i) => i.name.trim().toLowerCase())).size;
    let h = '';
    if (parsed.errors.length) {
      h += `<div class="card error-card"><b>⚠️ Не понял ${parsed.errors.length} ${plural(parsed.errors.length, 'строку', 'строки', 'строк')}:</b>${parsed.errors
        .map((e) => `<div class="err-line"><code>${e.line}: ${esc(e.text.trim())}</code><span>${esc(e.message)}</span></div>`)
        .join('')}</div>`;
    }
    if (lessons.length) {
      h += `<div class="card mt"><b>${lessons.length} ${plural(lessons.length, 'урок', 'урока', 'уроков')} · ${people} ${plural(people, 'ученик', 'ученика', 'учеников')} · ${money(total)}</b>
        ${newNames.length ? `<div class="small mt">🆕 Будут добавлены ученики: ${newNames.map((n) => `<span class="badge accent">${esc(n)}</span>`).join(' ')}</div>` : ''}</div>`;
    }
    for (let d = 0; d < 7; d++) {
      const items = parsed.items.filter((i) => i.day === d);
      if (!items.length) continue;
      h += `<div class="section-title day"><span>${DAY_NAMES[d]}</span></div><div class="list">${items
        .map((i) =>
          i.kind === 'lesson'
            ? `<div class="row sched ${i.cancelled ? 'cancelled' : ''}"><div class="sched-time"><b>${i.start}</b><span>${i.end}</span></div>
          <div class="row-main"><div class="row-title">${esc(i.name)}</div></div><div class="row-end">${i.cancelled ? 'отменён' : money(i.price)}</div></div>`
            : slotRow(i),
        )
        .join('')}</div>`;
    }
    $('#preview').innerHTML = h || '<div class="empty small">Здесь появится предпросмотр</div>';
    $('#save').classList.toggle('danger', parsed.errors.length > 0);
    $('#save').textContent = parsed.errors.length
      ? `⚠️ Ошибка в ${plural(parsed.errors.length, 'строке', 'строках', 'строках')} ${parsed.errors.map((e) => e.line).join(', ')} — показать`
      : okLabel;
  };
  ta.addEventListener('input', () => {
    autosize();
    update();
  });
  autosize();
  update();

  // Текст свёрнут, пока график заполнен: видно только таблицу. Редактирование — по кнопке.
  const setEditing = (on) => {
    $('#editor').hidden = !on;
    $('#toggle-edit').hidden = on;
    if (on) {
      autosize();
      ta.focus({ preventScroll: true });
      $('#editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };
  setEditing(!text);
  $('#toggle-edit').onclick = () => setEditing(true);
  $('#cancel-edit').onclick = () => {
    if (ta.value !== savedText && !confirm('Есть несохранённые изменения. Отменить их?')) return;
    ta.value = savedText;
    update();
    setEditing(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  $('#apply')?.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) $$('#apply button').forEach((x) => x.classList.toggle('on', x === b));
  });
  $('#save').onclick = async () => {
    if (parsed.errors.length) {
      const first = parsed.errors[0].line;
      const lines = ta.value.split('\n');
      const start = lines.slice(0, first - 1).join('\n').length + (first > 1 ? 1 : 0);
      ta.focus();
      ta.setSelectionRange(start, start + lines[first - 1].length);
      $('.error-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    $('#save').disabled = true;
    try {
      let r, msg;
      if (isWeek) {
        r = await api('/week', { method: 'PUT', body: { week, text: ta.value } });
        msg = r.created.length ? `Неделя сохранена. Новые ученики: ${r.created.length}` : 'Неделя сохранена ✓';
      } else {
        const apply = $('#apply .on')?.dataset.v ?? 'this';
        // Кого убрали из постоянного графика — предложить удалить везде
        const namesOf = (t) => new Map(parseSchedule(t).items.filter((i) => i.kind === 'lesson').map((i) => [i.name.trim().toLowerCase().replace(/\s+/g, ' ').replace(/ё/g, 'е'), i.name.trim()]));
        const before = namesOf(savedText), after = namesOf(ta.value);
        const removed = [...before].filter(([k]) => !after.has(k)).map(([, n]) => n);
        const removeMissing =
          removed.length > 0 &&
          confirm(`Из постоянного графика убраны: ${removed.join(', ')}.\n\nУдалить их ВЕЗДЕ — из всех недель, оплат и списка учеников?\n\nОК — удалить везде. Отмена — только убрать из постоянного графика.`);
        r = await api('/template', { method: 'PUT', body: { text: ta.value, apply, remove_missing: removeMissing } });
        msg = r.created.length ? `Сохранено. Новых учеников: ${r.created.length}` : 'График сохранён ✓';
        if (r.deleted) msg += `. Удалено везде: ${r.deleted}`;
        else if (r.merged?.length) msg += `. В изменённые вручную недели тоже внесено (их замены и отмены сохранены)`;
      }
      // Сохранено: сворачиваем текст, остаёмся на странице с обновлённым графиком
      for (const n of r.created ?? []) known.add(n.trim().toLowerCase().replace(/\s+/g, ' ').replace(/ё/g, 'е'));
      savedText = ta.value;
      update();
      setEditing(false);
      $('#save').disabled = false;
      $('#updated').textContent = `Последнее изменение: ${fmtWhen(Date.now())}`;
      window.scrollTo({ top: 0, behavior: 'smooth' });
      toast(msg);
    } catch (err) {
      if (!(err instanceof AuthError)) toast(err.message);
      $('#save').disabled = false;
    }
  };
}

// ───────── Оплаты: кто должен и у кого наперёд ─────────
const shortDate = (v) => {
  const d = typeof v === 'string' ? new Date(`${v}T12:00:00`) : new Date(v);
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
};
const isoDate = (ms) => toLocalInput(ms).slice(0, 10);
const lessonsWord = (n) => `${n} ${plural(n, 'урок', 'урока', 'уроков')}`;

async function pagePayments() {
  setHeader({ title: 'Оплаты', action: `<button class="btn ghost" style="min-height:38px;padding:6px 12px" id="pay-clear">🧹 Очистить</button>` });
  $('#pay-clear').onclick = async () => {
    const ok = prompt('⚠️ Это УДАЛИТ ВСЕ оплаты: отметки «✓ оплачено», пакеты, перенесённое из заметок.\nВернуть кнопкой нельзя.\n\nУчёт начнётся с этой минуты. Расписание и ученики останутся.\n\nЧтобы подтвердить, напиши: УДАЛИТЬ');
    if ((ok ?? '').trim().toUpperCase() !== 'УДАЛИТЬ') { if (ok !== null) toast('Не удалено'); return; }
    try {
      await api('/wipe-payments', { method: 'POST' });
      toast('Оплаты очищены — учёт с сегодняшнего дня');
      render();
    } catch (err) {
      if (!(err instanceof AuthError)) toast(err.message);
    }
  };
  setFab('Оплата', () => openPaymentSheet(null));
  const { students, pay_from, hidden_packs = [] } = await api('/payments-board');
  const hiddenSet = new Set(hidden_packs);
  // Пакет закончился, долга нет → карточку можно убрать (вернётся сама при новой оплате или долге)
  const lastPack = (s) => s.packs[s.packs.length - 1];
  const finished = (s) => !s.debt_count && !s.prepaid && s.packs.length && lastPack(s).held.length >= lastPack(s).lessons;
  const isHidden = (s) => finished(s) && hiddenSet.has(lastPack(s).id);
  const showHidden = sessionStorage.getItem('showHiddenPacks') === '1';
  const total = students.reduce((a, s) => a + s.debt_sum, 0);
  const debtors = students.filter((s) => s.debt_count).length;
  // Карточки «как в заметках»: у кого есть пакет или долг
  const shown = students
    .filter((s) => s.packs.length || s.debt_count)
    .filter((s) => showHidden || !isHidden(s))
    .sort((a, b) => b.debt_sum - a.debt_sum || a.prepaid - b.prepaid || a.name.localeCompare(b.name, 'ru'));

  $('#view').innerHTML = `
    <div class="card pay-top ${total ? 'has-debt' : ''}">
      ${total ? `<b class="red-text">Не оплачено ${money(total)}</b><span class="small muted">${debtors} ${debtors === 1 ? 'ученик' : debtors < 5 ? 'ученика' : 'учеников'}</span>` : '<b class="green-text">🎉 Долгов нет</b>'}
    </div>
    ${pay_from ? `<div class="card small" style="margin-top:10px">Учёт долгов — с ${new Date(pay_from).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} (нажимали «Очистить»). Уроки раньше не считаются долгом.
      <button class="link-btn" id="pay-from-reset">Считать все уроки, как раньше</button></div>` : ''}
    <div class="two-btns" style="margin-top:10px">
      <a class="btn ghost" href="#/report">🖨 Отчёт / PDF</a>
      <a class="btn ghost" href="#/import-notes">📒 Из заметок</a>
    </div>
    ${shown.length ? shown.map((s) => packCard(s, { canHide: finished(s), hidden: isHidden(s) })).join('') : '<div class="card empty"><div class="emoji">💳</div>Пока нет оплат.<br>«＋ Оплата» внизу — записать, сколько уроков оплачено.</div>'}
    <p class="small muted" style="text-align:center;margin-top:18px">● закрашено — урок прошёл (дата) · ○ — оплачен, ещё впереди<br>
      <span class="red-text">красный</span> — урок прошёл, а оплаты нет (долг)</p>
    ${(() => {
      const n = students.filter(isHidden).length;
      return n ? `<p style="text-align:center"><button class="link-btn" id="toggle-hidden">${showHidden ? 'Спрятать убранные' : `Показать убранные (${n})`}</button></p>` : '';
    })()}`;
  $('#toggle-hidden')?.addEventListener('click', () => {
    try { sessionStorage.setItem('showHiddenPacks', showHidden ? '0' : '1'); } catch { /* ничего */ }
    render();
  });

  $('#pay-from-reset')?.addEventListener('click', async () => {
    if (!confirm('Снова считать все прошедшие уроки? Неоплаченные уроки до «Очистить» опять станут долгом.')) return;
    await api('/pay-from/reset', { method: 'POST' });
    toast('Учёт — со всех уроков');
    render();
  });
  $('#view').onclick = async (e) => {
    const hb = e.target.closest('[data-hide-pack]');
    if (hb) {
      e.stopPropagation();
      const hide = hb.dataset.hide === '1';
      if (hide && !confirm('Убрать карточку из «Оплат»?\n\nОплата и отметки уроков останутся. Карточка вернётся сама, когда будет новая оплата или долг.')) return;
      try {
        await api('/packs/hide', { method: 'POST', body: { payment_id: Number(hb.dataset.hidePack), hide } });
        toast(hide ? 'Убрано' : 'Вернул');
        render();
      } catch (err) {
        if (!(err instanceof AuthError)) toast(err.message);
      }
      return;
    }
    const r = e.target.closest('[data-sid]');
    if (r) openStudentPay(students.find((s) => s.id === Number(r.dataset.sid)));
  };
}

/** Карточка ученика в «Оплатах»: оплачено N уроков → кружки; прошедшие закрашены с датой; дальше без оплаты — долг. */
function packCard(s, { canHide = false, hidden = false } = {}) {
  const active = s.packs.filter((p) => p.held.length < p.lessons);
  const packs = active.length ? active : s.packs.slice(-1);
  const left = s.prepaid;
  const right = s.debt_count
    ? `<b class="red-text">долг ${lessonsWord(s.debt_count)} · ${money(s.debt_sum)}</b>`
    : left
      ? `<span class="${left <= 1 ? 'amber-text' : 'green-text'}"><b>осталось ${lessonsWord(left)}</b></span>`
      : '<span class="amber-text"><b>оплата закончилась</b></span>';
  const cancels = new Set(s.debt_cancel || []);
  let body = '';
  for (const p of packs) {
    const dots = [];
    for (let i = 0; i < p.lessons; i++) {
      if (i < p.held.length) dots.push(`<span class="pdot done"><i>✓</i>${i + 1} · ${shortDate(p.held[i])}</span>`);
      else {
        dots.push(`<span class="pdot"><i></i>${i + 1}</span>`);
      }
    }
    body += `<div class="small muted pk-sub">Оплачено ${lessonsWord(p.lessons)} · ${shortDate(p.paid_at)}${p.amount ? ` · ${money(p.amount)}` : ''}</div><div class="pdots">${dots.join('')}</div>`;
  }
  if (s.debt_count) {
    const from = packs.length ? packs[packs.length - 1].lessons : 0;
    body += `<div class="pdots${packs.length ? '' : ' only-debt'}">${s.debt_dates
      .map((t, i) => `<span class="pdot debt"><i>!</i>${from + i + 1} · ${shortDate(t)}${cancels.has(t) ? ' отм.' : ''}</span>`)
      .join('')}</div>`;
  }
  const last = s.packs[s.packs.length - 1];
  const hideBtn = canHide && last
    ? `<button class="link-btn no-print" style="margin-top:8px" data-hide-pack="${last.id}" data-hide="${hidden ? '0' : '1'}">${hidden ? '↩ Вернуть в список' : '✕ Убрать — закончено'}</button>`
    : '';
  return `<div class="card pack-card${hidden ? ' muted' : ''}" data-sid="${s.id}">
    <div class="pk-head"><b>${esc(s.name)}</b>${right}</div>${body}${hideBtn}</div>`;
}

// ───────── Отчёт для печати / PDF ─────────
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const kyiv = (t, o) => new Date(t).toLocaleString('ru-RU', { timeZone: 'Europe/Kyiv', ...o });

async function pageReport() {
  setHeader({ title: 'Отчёт', back: '#/payments' });
  const { students } = await api('/students');
  const list = students.filter((s) => !s.archived).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const now = new Date();
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const presets = {
    week: [mon, add(mon, 6)],
    prevweek: [add(mon, -7), add(mon, -1)],
    month: [new Date(now.getFullYear(), now.getMonth(), 1), new Date(now.getFullYear(), now.getMonth() + 1, 0)],
    prevmonth: [new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 0)],
  };
  $('#view').innerHTML = `
    <div class="card no-print">
      <div class="chips" id="presets">
        <button class="chip on" data-p="week">Эта неделя</button><button class="chip" data-p="prevweek">Прошлая неделя</button>
        <button class="chip" data-p="month">Этот месяц</button><button class="chip" data-p="prevmonth">Прошлый месяц</button>
      </div>
      <div class="two-col mt">
        <label class="field"><span>С</span><input class="input" type="date" id="r-from"></label>
        <label class="field"><span>По</span><input class="input" type="date" id="r-to"></label>
      </div>
      <label class="field"><span>Ученик</span><select class="input" id="r-st"><option value="">Все ученики</option>
        ${list.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>
      <div class="chips" id="r-parts">
        <label class="chip on"><input type="checkbox" value="days" checked hidden>Уроки по дням</label>
        <label class="chip on"><input type="checkbox" value="students" checked hidden>По ученикам</label>
        <label class="chip on"><input type="checkbox" value="money" checked hidden>Поступления</label>
      </div>
      <button class="btn block big mt" id="r-print">🖨 Печать / сохранить PDF</button>
      <p class="small muted" style="margin:8px 0 0">В окне печати выбери «Сохранить как PDF», чтобы получить файл.</p>
    </div>
    <div id="report" class="report"></div>`;
  const setPeriod = ([a, b]) => {
    $('#r-from').value = isoDay(a);
    $('#r-to').value = isoDay(b);
  };
  setPeriod(presets.week);
  const load = async () => {
    const from = $('#r-from').value, to = $('#r-to').value;
    if (!from || !to) return;
    const st = $('#r-st').value;
    $('#report').innerHTML = '<div class="empty">Загружаю…</div>';
    const r = await api(`/report?from=${from}&to=${to}${st ? `&student=${st}` : ''}`);
    renderReport(r, st ? list.find((s) => String(s.id) === st)?.name : null);
  };
  $('#presets').onclick = (e) => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    $$('#presets .chip').forEach((x) => x.classList.toggle('on', x === b));
    setPeriod(presets[b.dataset.p]);
    load();
  };
  $('#r-from').onchange = $('#r-to').onchange = () => {
    $$('#presets .chip').forEach((x) => x.classList.remove('on'));
    load();
  };
  $('#r-st').onchange = load;
  $('#r-parts').onchange = (e) => {
    e.target.closest('.chip').classList.toggle('on', e.target.checked);
    $('#report').dataset.hide = $$('#r-parts input').filter((i) => !i.checked).map((i) => i.value).join(' ');
  };
  $('#r-print').onclick = () => window.print();
  load();
}

function renderReport(r, studentName) {
  const now = r.now;
  const statusOf = (l) => {
    if (l.status === 'cancelled') return l.pay === 'paid' || l.pay === 'package' ? ['отменён, оплачен', 'ok'] : l.charge ? ['отменён, не оплачен', 'bad'] : ['отменён', 'muted'];
    if (l.starts_at > now) return l.pay === 'paid' || l.pay === 'prepaid' ? ['впереди, оплачен', 'ok'] : ['впереди', 'muted'];
    return l.pay === 'paid' ? ['✓ оплачен', 'ok'] : l.pay === 'package' ? ['✓ оплачен (пакет)', 'ok'] : ['✗ не оплачен', 'bad'];
  };
  const counted = (l) => l.status !== 'cancelled' || l.pay === 'paid' || l.pay === 'package' || l.charge;
  const held = r.lessons.filter((l) => l.starts_at <= now && counted(l));
  const paid = held.filter((l) => l.pay === 'paid' || l.pay === 'package');
  const unpaid = held.filter((l) => l.pay === 'unpaid');
  const cancelled = r.lessons.filter((l) => l.status === 'cancelled');
  const ahead = r.lessons.filter((l) => l.starts_at > now && l.status !== 'cancelled');
  const sum = (a) => a.reduce((x, l) => x + l.price, 0);
  const received = r.payments.reduce((x, p) => x + p.amount, 0);
  const d1 = r.from.split('-').reverse().join('.'), d2 = r.to.split('-').reverse().join('.');
  const t = (ms) => kyiv(ms, { hour: '2-digit', minute: '2-digit' });
  const dd = (ms) => kyiv(ms, { day: '2-digit', month: '2-digit' });

  // по дням
  const byDay = new Map();
  for (const l of r.lessons) {
    const k0 = kyiv(l.starts_at, { weekday: 'long', day: 'numeric', month: 'long' });
    const k = k0[0].toUpperCase() + k0.slice(1);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(l);
  }
  const days = [...byDay]
    .map(([k, ls]) => `<h3>${k}</h3><table><thead><tr><th>Время</th><th>Ученик</th><th class="num">Цена</th><th>Оплата</th></tr></thead><tbody>
      ${ls.map((l) => { const [s, c] = statusOf(l); return `<tr class="${l.status === 'cancelled' ? 'cx' : ''}"><td>${t(l.starts_at)}</td><td>${esc(l.name)}</td><td class="num">${money(l.price)}</td><td class="st ${c}">${s}</td></tr>`; }).join('')}
      </tbody></table>`)
    .join('');

  // по ученикам
  const per = new Map();
  for (const l of r.lessons) {
    if (!per.has(l.student_id)) per.set(l.student_id, { name: l.name, held: [], paid: [], unpaid: [], cancel: [] });
    const x = per.get(l.student_id);
    if (l.status === 'cancelled' && !counted(l)) x.cancel.push(l);
    else if (l.starts_at <= now) {
      x.held.push(l);
      (l.pay === 'unpaid' ? x.unpaid : x.paid).push(l);
    }
  }
  const tot = new Map(r.totals.map((x) => [x.student_id, x]));
  const studs = [...per].filter(([id, x]) => x.held.length || tot.get(id)?.debt_count || tot.get(id)?.prepaid).sort((a, b) => a[1].name.localeCompare(b[1].name, 'ru'))
    .map(([id, x]) => { const g = tot.get(id) ?? {}; return `<tr><td>${esc(x.name)}</td><td class="num">${x.held.length}</td>
      <td>${x.held.map((l) => dd(l.starts_at)).join(', ') || '—'}</td>
      <td class="num">${x.paid.length ? money(sum(x.paid)) : '—'}</td>
      <td class="bad">${x.unpaid.length ? `${x.unpaid.length} · ${money(sum(x.unpaid))}<br><span class="small">${x.unpaid.map((l) => dd(l.starts_at)).join(', ')}</span>` : '—'}</td>
      <td class="num">${g.debt_count ? `<b class="bad">${money(g.debt_sum)}</b>` : '—'}</td>
      <td class="num">${g.prepaid || '—'}</td></tr>`; })
    .join('');

  const money_ = r.payments
    .map((p) => `<tr><td>${dd(p.paid_at)}</td><td>${esc(p.name)}</td><td class="num">${money(p.amount)}</td>
      <td>${p.class_key ? `урок ${dd(Number(p.class_key.split('|')[1]))}` : p.lessons ? `${lessonsWord(p.lessons)}${p.note ? ` (${esc(p.note)})` : ''}` : esc(p.note ?? '')}</td></tr>`)
    .join('');

  $('#report').innerHTML = `
    <div class="r-head">
      <h2>${studentName ? `${esc(studentName)} · ` : ''}отчёт за ${d1} – ${d2}</h2>
      <div class="r-sum">
        <div><b>${held.length}</b><span>уроков прошло · ${money(sum(held))}</span></div>
        <div class="ok"><b>${paid.length}</b><span>оплачено · ${money(sum(paid))}</span></div>
        <div class="bad"><b>${unpaid.length}</b><span>не оплачено · ${money(sum(unpaid))}</span></div>
        <div><b>${cancelled.length}</b><span>отмен</span></div>
        ${ahead.length ? `<div><b>${ahead.length}</b><span>впереди · ${money(sum(ahead))}</span></div>` : ''}
        <div class="ok"><b>${money(received)}</b><span>получено денег</span></div>
      </div>
    </div>
    <section data-part="days"><h2>Уроки по дням</h2>${days || '<p class="muted">Уроков нет</p>'}</section>
    <section data-part="students"><h2>По ученикам</h2>${studs ? `<table><thead><tr><th>Ученик</th><th class="num">Уроков</th><th>Даты</th><th class="num">Оплачено</th><th>Не оплачено</th><th class="num">Долг всего</th><th class="num">Наперёд</th></tr></thead><tbody>${studs}</tbody></table>` : '<p class="muted">Нет</p>'}</section>
    <section data-part="money"><h2>Поступления денег</h2>${money_ ? `<table><thead><tr><th>Дата</th><th>Ученик</th><th class="num">Сумма</th><th>За что</th></tr></thead><tbody>${money_}</tbody></table>` : '<p class="muted">За период оплат не вносили</p>'}</section>
    <p class="small muted r-foot">Сформировано ${kyiv(Date.now(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>`;
}

// ───────── Перенос оплат из бумажных заметок ─────────
// «Вероника / ✓ 1 - 17.10 / … / ◦ 8» → пакет на N уроков, прошедшие даты; «Долг: 1 - 17.11» → долг.

/** Разобрать заметки об оплатах. */
function parsePayNotes(text) {
  const out = [];
  let cur = null;
  let debtMode = false;
  const today = new Date();
  const iso = (d, m, y) => {
    let yy = y ? (y.length === 2 ? 2000 + Number(y) : Number(y)) : today.getFullYear();
    if (!y && new Date(yy, m - 1, d) > today) yy--; // дата из будущего — значит прошлый год
    return `${yy}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };
  for (const raw of String(text).split(/\r?\n/)) {
    const s = raw.replace(/\s+/g, ' ').trim();
    if (!s || /^оплаты:?$/i.test(s)) continue;
    const done = /^[✓✔☑✅]/.test(s);
    const empty = /^[◦○◯⚪⭕]/.test(s);
    const body = s.replace(/^[✓✔☑✅◦○◯⚪⭕]\s*/, '');
    const m = body.match(/^(\d{1,3})(?:\s*[-–—]\s*(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?)?(?:\s*\(.*\))?\s*$/);
    if (m) {
      if (!cur) continue;
      const date = m[2] ? iso(Number(m[2]), Number(m[3]), m[4]) : null;
      if (done || (empty && !debtMode)) {
        cur.lessons++;
        if (done && date) cur.used.push(date);
      } else if (date) cur.debts.push(date);
      continue;
    }
    if (/долг/i.test(s)) {
      debtMode = true;
      continue;
    }
    cur = { name: s.replace(/[:：]+$/, '').trim(), lessons: 0, used: [], debts: [] };
    debtMode = false;
    out.push(cur);
  }
  return out.filter((x) => x.lessons || x.debts.length);
}

async function pageImportNotes() {
  setHeader({ title: 'Из заметок', back: '#/payments' });
  const [{ students }, board] = await Promise.all([api('/students'), api('/payments-board')]);
  const list = students.filter((s) => !s.archived).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const priceOfSt = (id) => board.students.find((x) => x.id === id)?.price || 0;
  $('#view').innerHTML = `
    <div class="card small">Вставь оплаты из заметок как есть:
      <pre class="muted" style="margin:6px 0 0;white-space:pre-wrap">Вероника
 ✓ 1 - 17.10
 ✓ 2 - 24.10
 ◦ 3
Дарья
Долг:
1 - 17.11</pre>
      ✓ — прошедший оплаченный урок, ◦ — оплачен, ещё впереди, даты без ✓ после «Долг» — долг.</div>
    <div class="card small" style="margin-top:10px">Если уже переносили и получилось криво — сначала убери старое, потом вставь заметки заново.
      Отметки «✓ оплачено» на уроках и обычные оплаты не трогаются.
      <button class="btn ghost block mt" id="undo-all">↺ Убрать всё перенесённое из заметок</button></div>
    <textarea class="input tpl" id="notes" spellcheck="false" style="min-height:220px" placeholder="Вставь сюда"></textarea>
    <button class="btn block big mt" id="parse">Разобрать</button>
    <div id="pv"></div>`;
  const shortD = (s) => s.slice(8, 10) + '.' + s.slice(5, 7);
  const matchId = (name) => {
    const b = baseName(name);
    const exact = list.find((s) => s.name === name) ?? list.find((s) => baseName(s.name) === b && list.filter((x) => baseName(x.name) === b).length === 1);
    return exact?.id ?? '';
  };
  $('#undo-all').onclick = async () => {
    if (!confirm('Убрать всё, что раньше перенесли из заметок, у всех учеников?\n\nОтметки «✓ оплачено» на уроках и обычные оплаты останутся.')) return;
    try {
      await api('/import-notes/undo-all', { method: 'POST', body: {} });
      toast('Старый перенос убран — вставь заметки заново');
    } catch (err) {
      if (!(err instanceof AuthError)) toast(err.message);
    }
  };
  let parsed = [];
  $('#parse').onclick = () => {
    parsed = parsePayNotes($('#notes').value);
    if (!parsed.length) return toast('Не нашёл ни одного ученика с оплатами');
    $('#pv').innerHTML = `<div class="section-title">Что получится</div>
      ${parsed
        .map((x, i) => {
          const id = matchId(x.name);
          const left = x.lessons - x.used.length;
          return `<div class="card pack-card" data-i="${i}" style="cursor:default">
            <label class="field"><span>Ученик из заметок: <b>${esc(x.name)}</b></span>
              <select class="input" name="sid"><option value="">＋ Новый ученик «${esc(x.name)}»</option>
              ${list.map((s) => `<option value="${s.id}" ${s.id === id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
            <label class="field"><span>Цена урока, ₴</span><input class="input" type="number" name="price" inputmode="numeric" value="${id ? priceOfSt(id) || '' : ''}" placeholder="350"></label>
            ${x.lessons ? `<div class="small">Оплачено <b>${lessonsWord(x.lessons)}</b>: прошло ${x.used.length}${x.used.length ? ` (${x.used.map(shortD).join(', ')})` : ''}, осталось <b>${left}</b></div>` : ''}
            ${x.debts.length ? `<div class="small red-text">Долг ${lessonsWord(x.debts.length)}: ${x.debts.map(shortD).join(', ')}</div>` : ''}
            ${x.lessons ? `<label class="small" style="display:flex;gap:8px;align-items:flex-start;margin-top:8px"><input type="checkbox" name="absorb" checked style="margin-top:3px">
              <span>Уроки в расписании, где уже нажато «✓ Оплатил(а)», тоже считать из этого пакета</span></label>` : ''}
          </div>`;
        })
        .join('')}
      <p class="small muted">Если урок с этой датой уже есть в расписании панели — он не задвоится, его просто закроет пакет.</p>
      <button class="btn block big" id="do-import">Перенести</button>`;
    $$('#pv select[name=sid]').forEach((sel) =>
      sel.addEventListener('change', () => {
        const pr = sel.closest('.card').querySelector('[name=price]');
        if (sel.value && !pr.value) pr.value = priceOfSt(Number(sel.value)) || '';
      }),
    );
    $('#do-import').onclick = async () => {
      const items = parsed.map((x, i) => {
        const card = $(`#pv [data-i="${i}"]`);
        const sid = Number(card.querySelector('[name=sid]').value) || null;
        return { student_id: sid, name: x.name, price: Number(card.querySelector('[name=price]').value) || 0, lessons: x.lessons, used: x.used, debts: x.debts, absorb: card.querySelector('[name=absorb]')?.checked ?? true };
      });
      if (items.some((x) => !x.price) && !confirm('У кого-то не указана цена урока — долг будет без суммы. Продолжить?')) return;
      $('#do-import').disabled = true;
      try {
        await api('/import-notes', { method: 'POST', body: { items } });
        toast(`Перенесено: ${items.length} ${items.length === 1 ? 'ученик' : items.length < 5 ? 'ученика' : 'учеников'} ✓`);
        location.hash = '#/payments';
      } catch (err) {
        $('#do-import').disabled = false;
        if (!(err instanceof AuthError)) toast(err.message);
      }
    };
    $('#pv').scrollIntoView({ behavior: 'smooth' });
  };
}

/** Ученик в «Оплатах»: долг с датами, оплаты пакетом, кнопки «оплатила всё» / «+ пакет». */
function openStudentPay(s) {
  const { el, close } = sheet(
    s.name,
    `${s.debt_count ? `<p class="red-text" style="margin-top:0"><b>Не оплачено ${lessonsWord(s.debt_count)} · ${money(s.debt_sum)}</b><br><span class="small">${debtDates(s)}</span></p>` : ''}
    ${s.prepaid ? `<p class="green-text" style="margin-top:0"><b>Наперёд ${lessonsWord(s.prepaid)}</b></p>` : ''}
    <div class="big-actions">
      ${s.debt_count ? `<button class="btn big block pay-btn" data-a="all">✓ Оплатил(а) весь долг · ${lessonsWord(s.debt_count)}</button>` : ''}
      <button class="btn ghost big block" data-a="pkg">＋ Оплата наперёд (пакет)</button>
      <a class="btn ghost block" href="#/students/${s.id}">Карточка ученика</a>
      <button class="link-btn" data-a="undo-notes" style="margin-top:6px">↺ Убрать перенесённое из заметок</button>
    </div>
    ${
      s.packages.length
        ? `<div class="section-title">Оплаты пакетом</div><div class="list">${s.packages
            .map(
              (p) => `<div class="row"><div class="row-main"><div class="row-title">${p.lessons ? lessonsWord(p.lessons) : money(p.amount)}</div>
              <div class="row-sub">${shortDate(p.paid_at)}${p.amount ? ` · ${money(p.amount)}` : ''}</div></div>
              <div class="row-end"><button class="pk-del" data-del="${p.id}">✕ Убрать</button></div></div>`,
            )
            .join('')}</div>`
        : ''
    }`,
  );
  el.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    const del = e.target.closest('[data-del]');
    try {
      if (a === 'all') {
        await api('/payments', { method: 'POST', body: { student_id: s.id, amount: s.debt_sum || 1, lessons: s.debt_count, lesson_price: s.price || null, note: 'оплата долга' } });
        close();
        toast(`✓ ${s.name}: долг оплачен`);
        render();
      } else if (a === 'undo-notes') {
        if (!confirm(`Убрать у ${s.name} всё, что перенесено из заметок (пакет и прошлые уроки)?`)) return;
        await api('/import-notes/undo', { method: 'POST', body: { student_id: s.id } });
        close();
        toast('Перенесённое из заметок убрано');
        render();
      } else if (a === 'pkg') {
        close();
        openPaymentSheet({ id: s.id, name: s.name }, null, { price: s.price });
      } else if (del) {
        if (!confirm('Убрать эту оплату?')) return;
        await api(`/payments/${del.dataset.del}`, { method: 'DELETE' });
        close();
        toast('Оплата убрана');
        render();
      }
    } catch (err) {
      if (!(err instanceof AuthError)) toast(err.message);
    }
  });
}

// ───────── Разговор ─────────
async function pageSession(id) {
  const { session: s, messages } = await api(`/sessions/${id}`);
  setHeader({ title: s.student_name, back: `#/students/${s.student_id}` });
  $('#view').innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
        <b>${esc(s.topic_title ?? 'Свободная тема')}</b>
        ${s.score != null ? `<span class="badge ${s.score >= 7 ? 'green' : s.score >= 5 ? 'amber' : 'red'}">${s.score}/10</span>` : ''}
      </div>
      <div class="small muted">${fmtWhen(s.started_at)} · ${s.level} · ${messages.filter((m) => m.role === 'user').length} сообщ.${s.finished_at ? '' : ' · идёт сейчас'}</div>
    </div>
    ${s.feedback ? `<div class="section-title">Разбор</div><div class="card feedback">${md(s.feedback)}</div>` : ''}
    <div class="section-title">Переписка</div>
    <div class="chat">${
      messages
        .map((m) => `<div class="bubble ${m.role}">${m.role === 'model' ? md(m.content) : esc(m.content)}<time>${fmtTime(m.created_at)}</time></div>`)
        .join('') || '<div class="empty">Сообщений нет</div>'
    }</div>`;
}

// ───────── Темы ─────────
async function pageTopics() {
  setHeader({ title: 'Темы' });
  setFab('Тема', () => openTopicForm());
  const topics = await getTopics(true);
  $('#view').innerHTML = `
    <p class="muted small" style="margin:0 4px 12px">Тема — это сценарий для ИИ: кого он играет и о чём говорить. Слова из списка ИИ будет вплетать в разговор, а в статистике видно, какие ученик употребил.</p>
    <div class="row-gap">${topics
      .map(
        (t) => `<div class="card" data-topic="${t.id}" style="cursor:pointer;${t.active ? '' : 'opacity:.6'}">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${esc(t.title)}</b>
          ${t.active ? (t.lessons ? `<span class="small muted">${t.lessons} ${plural(t.lessons, 'занятие', 'занятия', 'занятий')}</span>` : '') : '<span class="badge">скрыта</span>'}</div>
        <div class="small muted" style="margin-top:4px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(t.scenario)}</div>
        ${t.vocab ? `<div class="words mt">${t.vocab.split(',').map((w) => `<span class="badge accent">${esc(w.trim())}</span>`).join('')}</div>` : ''}
      </div>`,
      )
      .join('')}</div>`;
  $$('[data-topic]').forEach((el) => (el.onclick = () => openTopicForm(topics.find((t) => t.id === Number(el.dataset.topic)))));
}

function openTopicForm(t = null) {
  const { el, close } = sheet(
    t ? 'Тема' : 'Новая тема',
    `<form id="f-topic">
      <label class="field"><span>Название</span><input class="input" name="title" required maxlength="80" value="${esc(t?.title ?? '')}" placeholder="At the hotel"></label>
      <label class="field"><span>Сценарий для ИИ</span><textarea class="input" name="scenario" required maxlength="2000" rows="5"
        placeholder="Ты администратор отеля. Ученик заселяется: спроси бронь, расскажи про завтрак, реши проблему с номером.">${esc(t?.scenario ?? '')}</textarea>
        <small>Можно по-русски или по-английски. Опиши роль ИИ и ситуацию.</small></label>
      <label class="field"><span>Слова для отработки (через запятую)</span><input class="input" name="vocab" maxlength="500" value="${esc(t?.vocab ?? '')}" placeholder="reservation, check in, single room, view"></label>
      ${t ? `<div class="switch-row" style="padding-top:0"><div><b>Показывать</b><small>Скрытые темы нельзя выбрать для новых занятий</small></div>
        <label class="switch"><input type="checkbox" name="active" ${t.active ? 'checked' : ''}><span></span></label></div>` : ''}
      <button class="btn block big mt" type="submit">${t ? 'Сохранить' : 'Добавить тему'}</button>
      ${t ? '<button class="btn danger block mt" type="button" data-a="delete">Удалить тему</button>' : ''}
    </form>`,
  );
  onSubmit($('#f-topic', el), async (f) => {
    const body = { title: f.title, scenario: f.scenario, vocab: f.vocab, active: t ? !!f.active : true };
    if (t) await api(`/topics/${t.id}`, { method: 'PATCH', body });
    else await api('/topics', { method: 'POST', body });
    close();
    toast('Сохранено ✓');
    render();
  });
  $('[data-a=delete]', el)?.addEventListener('click', async () => {
    if (!confirm(`Удалить тему «${t.title}»?`)) return;
    const r = await api(`/topics/${t.id}`, { method: 'DELETE' });
    close();
    toast(r.hidden ? 'Тема используется в занятиях — она скрыта' : 'Тема удалена');
    render();
  });
}

// ───────── Настройки ─────────
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
});

async function pageSettings() {
  setHeader({ title: 'Настройки' });
  const [s, cn] = await Promise.all([getSettings(true), api('/connections')]);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);

  $('#view').innerHTML = `
    <div class="section-title">Telegram-бот</div>
    <div class="card">
      ${
        cn.bot_connected
          ? `<p style="margin:0">✅ Подключён: ${cn.bot_username ? `<a href="https://t.me/${esc(cn.bot_username)}" target="_blank" rel="noopener">@${esc(cn.bot_username)}</a>` : 'бот'}</p>
             <div class="two-btns" style="margin-top:10px">
               <button class="btn ghost" data-action="bot-change">Сменить бота</button>
               <button class="btn ghost" data-action="bot-off">Отвязать бота</button></div>`
          : `<p style="margin:0 0 8px">Бот не подключён. Панель работает и без него: расписание, оплаты, отчёты.</p>
             <button class="btn block" data-action="bot-change">${icon('telegram')} Подключить бота</button>`
      }
    </div>

    <div class="section-title">Ключ ИИ (Gemini)</div>
    <div class="card">
      <p style="margin:0 0 8px">${cn.gemini_set ? '✅ Ключ задан — бот разговаривает и делает разборы.' : '⚠️ Ключа нет — бот не сможет отвечать ученикам.'}</p>
      <p class="small muted" style="margin:0 0 8px">Бесплатный ключ: <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> → «Create API key» → скопировать.</p>
      <form id="f-gemini" class="row-form" style="display:flex;gap:8px">
        <input class="input" name="key" type="password" autocomplete="off" placeholder="${cn.gemini_set ? 'Вставь новый, чтобы заменить' : 'Вставь ключ'}" style="flex:1">
        <button class="btn" type="submit">Сохранить</button></form>
    </div>

    <div class="section-title">Пароль панели</div>
    <form class="card" id="f-password" style="display:flex;gap:8px">
      <input class="input" name="password" type="password" autocomplete="new-password" minlength="6" required placeholder="Новый пароль (от 6 символов)" style="flex:1">
      <button class="btn" type="submit">Сменить</button>
    </form>

    <div class="section-title">Мой Telegram</div>
    <div class="card">
      ${
        s.teacher_connected
          ? `<div class="tg-linked" style="margin:0">${icon('telegram')}<div style="flex:1">Подключён<small>Сюда приходят разборы и уведомления</small></div></div>
             <button class="link-btn mt" data-action="disconnect">Отключить</button>`
          : `<p style="margin:0 0 12px">Подключи свой Telegram, чтобы бот присылал тебе разборы учеников и сообщал, когда кто-то подключился.</p>
             <button class="btn block" data-action="connect">${icon('telegram')} Подключить мой Telegram</button>`
      }
    </div>

    <div class="section-title">Внешний вид</div>
    <div class="card">
      <div class="theme-pick">${THEMES.map(
        (t) => `<button type="button" class="theme-opt ${currentTheme() === t.id ? 'on' : ''}" data-theme-pick="${t.id}">
          <span class="theme-dots">${t.dots.map((c) => `<i style="background:${c}"></i>`).join('')}</span>${t.name}</button>`,
      ).join('')}</div>
      <p class="small muted" style="margin:10px 0 0">Кнопка 🌙 / ☀️ вверху справа переключает между светлой и выбранной тёмной.</p>
    </div>

    <div class="section-title">Оплаты</div>
    <div class="card">
      <p style="margin:0 0 10px" class="small">Стереть все оплаты и долги и начать учёт с этой минуты (прошедшие уроки больше не считаются долгом). Расписание и ученики останутся.</p>
      <button class="btn danger block" data-action="wipe">Стереть все оплаты</button>
    </div>

    <div class="section-title">Начать с чистого листа</div>
    <div class="card">
      <p style="margin:0 0 10px" class="small">Стереть всё: постоянный график, все недели, уроки, оплаты, долги и учеников. После этого вставь постоянный график заново.
        Ученики, которые уже подключили Telegram-бота, останутся (без уроков и оплат).</p>
      <button class="btn danger block" data-action="reset-all">🗑 Стереть всё и начать заново</button>
    </div>

    <div class="section-title">Практика с ботом</div>
    <a class="card row" href="#/topics" style="min-height:0">
      <div class="row-main"><div class="row-title">📚 Темы для практики</div><div class="row-sub">Сценарии и слова для разговоров с ботом</div></div>
      <div class="row-end">${icon('chevronR')}</div></a>

    <div class="section-title">Уведомления</div>
    <div class="card" style="padding-top:4px;padding-bottom:4px">
      <div class="switch-row"><div><b>Присылать мне разборы</b><small>После каждого разговора ученика — копия разбора с оценкой</small></div>
        <label class="switch"><input type="checkbox" data-setting="notify_feedback" ${s.notify_feedback ? 'checked' : ''}><span></span></label></div>
      <div class="switch-row"><div><b>Напоминать ученикам</b><small>Бот пишет ученику, когда открывается занятие</small></div>
        <label class="switch"><input type="checkbox" data-setting="notify_lesson_open" ${s.notify_lesson_open ? 'checked' : ''}><span></span></label></div>
    </div>

    <div class="section-title">Бот</div>
    <form class="card" id="f-settings">
      <div class="grid-2">
        <label class="field"><span>Лимит сообщений в день</span><input class="input" type="number" name="daily_limit" min="1" max="1000" value="${s.daily_limit}"><small>на одного ученика</small></label>
        <label class="field"><span>Цель по умолчанию</span><input class="input" type="number" name="default_min_messages" min="1" max="200" value="${s.default_min_messages}"><small>сообщений на занятие</small></label>
      </div>
      <label class="field"><span>Язык объяснений в разборе</span><select class="input" name="feedback_language">
        ${[['Russian', 'Русский'], ['Ukrainian', 'Українська'], ['English', 'English']]
          .map(([v, l]) => `<option value="${v}" ${s.feedback_language === v ? 'selected' : ''}>${l}</option>`)
          .join('')}
      </select></label>
      <button class="btn block" type="submit">Сохранить</button>
    </form>

    ${
      standalone
        ? ''
        : `<div class="section-title">Приложение на телефоне</div>
    <div class="card">
      ${
        installPrompt
          ? `<button class="btn block" data-action="install">📲 Установить на главный экран</button>`
          : ios
            ? `<p style="margin:0">На iPhone: нажми <b>«Поделиться»</b> ${icon('share').replace('<svg', '<svg style="display:inline;width:16px;height:16px;vertical-align:-2px"')} внизу Safari → <b>«На экран „Домой“»</b>.</p>`
            : `<p style="margin:0">На Android: меню браузера <b>⋮</b> → <b>«Добавить на главный экран»</b> или <b>«Установить приложение»</b>.</p>`
      }
      <p class="small muted" style="margin:10px 0 0">Панель откроется как обычное приложение — без адресной строки.</p>
    </div>`
    }

    <button class="btn ghost block mt" data-action="logout" style="margin-top:24px">Выйти</button>`;

  const v = $('#view');
  v.onclick = async (e) => {
    const a = e.target.closest('[data-action]')?.dataset.action;
    try {
      if (a === 'bot-change') {
        const { el, close } = sheet(
          cn.bot_connected ? 'Сменить бота' : 'Подключить бота',
          `<ol style="margin-top:0;padding-left:20px;line-height:1.5">
            <li>Открой в Telegram <a href="https://t.me/BotFather" target="_blank" rel="noopener">@BotFather</a>.</li>
            <li>Новый бот: отправь <b>/newbot</b>, придумай имя и ник (должен кончаться на <i>bot</i>).<br>Уже есть бот: <b>/mybots</b> → бот → <b>API Token</b>.</li>
            <li>Скопируй токен (вида <code>1234567890:AAH…</code>) и вставь сюда.</li></ol>
          <form id="f-bot"><input class="input" name="token" autocomplete="off" required placeholder="Токен бота">
          <button class="btn block mt" type="submit">Подключить</button></form>
          <p class="small muted">${cn.bot_connected ? 'Старый бот перестанет отвечать. Ученикам нужно будет открыть нового бота по новой ссылке.' : 'Токен хранится только в вашей базе и никому не показывается.'}</p>`,
        );
        onSubmit($('#f-bot', el), async ({ token }) => {
          const r = await api('/bot/connect', { method: 'POST', body: { token } });
          cache.settings = null;
          toast(`Бот @${r.bot_username} подключён ✓`);
          close();
          render();
        });
      } else if (a === 'bot-off') {
        if (!confirm('Отвязать бота от сайта?\n\nБот перестанет отвечать ученикам и присылать напоминания. Расписание, ученики и оплаты останутся. Подключить можно снова в любой момент.')) return;
        await api('/bot/disconnect', { method: 'POST' });
        cache.settings = null;
        toast('Бот отвязан');
        render();
      } else if (a === 'connect') {
        const { link } = await api('/settings/teacher-link', { method: 'POST' });
        const { el } = sheet(
          'Подключить Telegram',
          `<p style="margin-top:0">Открой ссылку на телефоне, где установлен твой Telegram, и нажми <b>«Старт»</b>.</p>
          <div class="invite-link" style="background:var(--surface)">${esc(link)}</div>
          <div class="btn-row"><a class="btn" href="${esc(link)}" target="_blank" rel="noopener">${icon('telegram')} Открыть в Telegram</a>
          <button class="btn secondary" data-copy>${icon('copy')} Копировать</button></div>
          <button class="btn ghost block mt" data-close>Готово</button>`,
        );
        $('[data-copy]', el).onclick = () => copyText(link);
        el.addEventListener('click', (ev) => ev.target.closest('[data-close]') && render());
      } else if (a === 'disconnect') {
        if (!confirm('Отключить уведомления в Telegram?')) return;
        await api('/settings/teacher', { method: 'DELETE' });
        render();
      } else if (a === 'install' && installPrompt) {
        installPrompt.prompt();
        installPrompt = null;
      } else if (a === 'wipe') {
        if (!confirm('Стереть ВСЕ оплаты и долги? Учёт начнётся с этой минуты. Это нельзя отменить. Расписание и ученики останутся.')) return;
        await api('/wipe-payments', { method: 'POST' });
        toast('Оплаты очищены — учёт с сегодняшнего дня');
      } else if (a === 'reset-all') {
        const ok = prompt('Будет стёрто ВСЁ: графики, недели, оплаты, долги, ученики. Отменить нельзя.\n\nЧтобы подтвердить, напиши: СБРОС');
        if (ok === null) return;
        if (ok.trim().toUpperCase() !== 'СБРОС') return toast('Не стёрто — нужно написать СБРОС');
        await api('/reset-all', { method: 'POST' });
        toast('Всё стёрто. Вставь постоянный график');
        location.hash = '#/template';
      } else if (a === 'logout') {
        await api('/logout', { method: 'POST' });
        renderLogin();
      }
    } catch (err) {
      if (!(err instanceof AuthError)) toast(err.message);
    }
  };
  $$('[data-theme-pick]').forEach((b) => (b.onclick = () => applyTheme(b.dataset.themePick)));
  $$('[data-setting]').forEach(
    (inp) =>
      (inp.onchange = async () => {
        try {
          await api('/settings', { method: 'PATCH', body: { [inp.dataset.setting]: inp.checked } });
          toast('Сохранено ✓');
        } catch (err) {
          if (!(err instanceof AuthError)) toast(err.message);
        }
      }),
  );
  onSubmit($('#f-gemini'), async ({ key }) => {
    if (!key.trim()) return toast('Вставь ключ');
    await api('/gemini-key', { method: 'POST', body: { key } });
    toast('Ключ сохранён ✓');
    render();
  });
  onSubmit($('#f-password'), async ({ password }) => {
    await api('/password', { method: 'POST', body: { password } });
    toast('Пароль изменён ✓ На других устройствах войди заново');
    $('#f-password').reset();
  });
  onSubmit($('#f-settings'), async (f) => {
    await api('/settings', {
      method: 'PATCH',
      body: { daily_limit: Number(f.daily_limit), default_min_messages: Number(f.default_min_messages), feedback_language: f.feedback_language },
    });
    cache.settings = null;
    toast('Сохранено ✓');
  });
}

// ───────── Цвета: у каждого ученика свой, у каждого дня недели свой ─────────
// Приглушённые цвета — различимые, но не режут глаз
const STUDENT_COLORS = ['#c97b74', '#c99a5b', '#5f9e85', '#6b8fbf', '#8f7fc0', '#c2789a', '#6aa073', '#c98a5a', '#5aa0ab', '#a67bb5', '#b97a5f', '#7183c4'];
const colorOf = (name) => STUDENT_COLORS[[...String(name).trim().toLowerCase()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % STUDENT_COLORS.length];
const DAY_WORDS = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];

function paint(root = document) {
  root.querySelectorAll('.section-title.day:not([data-dow])').forEach((h) => {
    const t = h.textContent.trim().toLowerCase();
    const i = DAY_WORDS.findIndex((n) => t.startsWith(n));
    if (i >= 0) h.dataset.dow = i;
  });
  root.querySelectorAll('.avatar:not([data-c])').forEach((a) => {
    const name = a.closest('.row,.card')?.querySelector('.row-title,.pay-name,h2')?.textContent;
    if (!name) return;
    a.dataset.c = '1';
    a.style.setProperty('--uc', colorOf(name));
  });
  root.querySelectorAll('.row.sched:not([data-c])').forEach((r) => {
    if (r.classList.contains('slot')) return;
    const n = r.querySelector('.row-title')?.textContent?.trim();
    if (!n || /^(сегодня|завтра|вчера|пн|вт|ср|чт|пт|сб|вс)/i.test(n)) return;
    r.dataset.c = '1';
    r.style.setProperty('--uc', colorOf(n));
  });
  root.querySelectorAll('.pay-card:not([data-c]), .pnote:not([data-c])').forEach((c) => {
    const n = c.querySelector('.pay-name, .note-name')?.textContent;
    if (!n) return;
    c.dataset.c = '1';
    c.style.setProperty('--uc', colorOf(n));
  });
}
new MutationObserver(() => paint()).observe(document.body, { childList: true, subtree: true });

// ───────── Тема: светлая (мята) или одна из трёх спокойных тёмных ─────────
const THEMES = [
  { id: 'light', name: 'Светлая', bg: '#f3f2ee', dots: ['#f3f2ee', '#4f7d78', '#b38339'] },
  { id: 'mint', name: 'Мятная', bg: '#eefaf6', dots: ['#eefaf6', '#0fa89a', '#e8b400'], light: true },
  { id: 'dusk', name: 'Сумерки', bg: '#171b24', dots: ['#171b24', '#7fbfb0', '#8fb3e0'] },
  { id: 'warm', name: 'Тёплая ночь', bg: '#1c1917', dots: ['#1c1917', '#d4b08c', '#a9c79a'] },
  { id: 'lavender', name: 'Лавандовый вечер', bg: '#1a1922', dots: ['#1a1922', '#a99bd9', '#d29fd0'] },
];
const isDark = () => document.documentElement.dataset.theme === 'dark';
const currentTheme = () => (isDark() ? document.documentElement.dataset.dark || 'dusk' : document.documentElement.dataset.light || 'light');
const store = (k, v) => {
  try {
    if (v === undefined) return localStorage.getItem(k);
    localStorage.setItem(k, v);
  } catch {}
};
function applyTheme(id) {
  const t = THEMES.find((x) => x.id === id) ?? THEMES[0];
  const root = document.documentElement;
  if (t.id === 'light' || t.light) {
    delete root.dataset.theme;
    delete root.dataset.dark;
    if (t.light) root.dataset.light = t.id;
    else delete root.dataset.light;
    store('lightTheme', t.id); // какую светлую включать кнопкой ☀️
  } else {
    delete root.dataset.light;
    root.dataset.theme = 'dark';
    root.dataset.dark = t.id;
    store('darkTheme', t.id); // какую тёмную включать кнопкой 🌙
  }
  store('theme', t.id);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.bg);
  const b = $('#theme-toggle');
  if (b) b.textContent = isDark() ? '☀️' : '🌙';
  $$('[data-theme-pick]').forEach((x) => x.classList.toggle('on', x.dataset.themePick === t.id));
}
$('#theme-toggle').onclick = () => applyTheme(isDark() ? store('lightTheme') || 'light' : store('darkTheme') || 'dusk');
applyTheme(currentTheme());

// ───────── Старт ─────────
$$('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)));
window.addEventListener('hashchange', render);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
render();
