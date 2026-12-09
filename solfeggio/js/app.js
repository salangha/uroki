'use strict';
/* ============================================================
   СОЛЬФЕДЖИО · ТРОПА УРОКОВ. ЛОГИКА ПРИЛОЖЕНИЯ
   Тропа курса (принцип Дуолинго) + нотные задания.
   Движок — по стандарту интерактивного курса «Репетитор Иванова»
   (оболочка как в «Географии 5–6. Тропа уроков»).
   ============================================================ */

const app = document.getElementById('app');
const topTitle = document.getElementById('topTitle');
const btnHome = document.getElementById('btnHome');
const btnGlossary = document.getElementById('btnGlossary');

const state = { view: 'home', topic: null, page: 0, questions: [], qi: 0, score: 0, results: [], answered: false, qRecorded: false, currentTopicId: null };

/* ---------- утилиты ---------- */
function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* {idТермина|слово} -> кликабельный термин */
function termify(text) {
  return String(text).replace(/\{(\w+)\|([^}]+)\}/g, function (m, id, word) {
    return '<span class="term-link" data-term="' + id + '">' + word + '</span>';
  });
}
function bindTermLinks(root) {
  root.querySelectorAll('.term-link').forEach(function (sp) {
    sp.addEventListener('click', function () { openGlossary(sp.dataset.term); });
  });
}

function norm(s) {
  return String(s).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
}

/* ---------- прогресс курса (localStorage) ----------
   { done: { topicId: true }, best: { topicId: % }, teacher: bool } */
function progLoad() {
  try { return JSON.parse(localStorage.getItem('solf-progress') || '{}'); }
  catch (e) { return {}; }
}
function progSave(p) {
  try { localStorage.setItem('solf-progress', JSON.stringify(p)); } catch (e) {}
}
const PASS_PCT = 86; /* минимальный % для зачёта темы */
function markDone(topicId, pct) {
  const p = progLoad();
  p.done = p.done || {}; p.best = p.best || {};
  const wasDone = !!p.done[topicId];
  if (wasDone || pct >= PASS_PCT) p.done[topicId] = true;
  if (!p.best[topicId] || p.best[topicId] < pct) p.best[topicId] = pct;
  progSave(p);
  return { first: !wasDone && pct >= PASS_PCT, passed: pct >= PASS_PCT };
}

/* ---------- режим учителя (пароль) ---------- */
function isTeacher() {
  const p = progLoad();
  return !!p.teacher;
}
function setTeacher(on) {
  const p = progLoad();
  p.teacher = !!on;
  progSave(p);
}

/* ---------- узлы тропы ---------- */
const NODES = [];
(function initNodes() {
  COURSE.forEach(function (sec, si) {
    sec.nodes.forEach(function (n, ni) {
      n.id = 'n' + si + '_' + ni;
      n.sectionTitle = sec.section;
      n.sectionIcon = sec.icon;
      if (n.kind === 'topic') n.topic = TOPICS.find(function (t) { return t.id === n.topicId; });
      NODES.push(n);
    });
  });
  TOPICS.forEach(function (t) {
    t.questions.forEach(function (q) { q._topicShort = t.short; });
  });
})();

function contentNodes() { return NODES.filter(function (n) { return n.kind === 'topic' && n.topic; }); }
function currentTopicNode() {
  const p = progLoad();
  const done = p.done || {};
  return contentNodes().find(function (n) { return !done[n.topicId]; }) || null;
}
function nodeState(n) {
  if (n.kind !== 'topic' || !n.topic) return 'soon';
  const p = progLoad();
  if ((p.done || {})[n.topicId]) return 'done';
  if (isTeacher()) return 'open';
  const cur = currentTopicNode();
  return (cur && cur.id === n.id) ? 'open' : 'lock';
}
function topicsDoneCount() {
  const p = progLoad();
  const done = p.done || {};
  return contentNodes().filter(function (n) { return done[n.topicId]; }).length;
}

/* ---------- тосты ---------- */
function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(function () { t.classList.remove('show'); }, 2800);
}

/* ---------- верхняя панель ---------- */
function setHeader(title, showHome) {
  topTitle.innerHTML = title || '';
  btnHome.style.display = showHome ? '' : 'none';
}

/* ============================================================
   ЭКРАН: КАРТА КУРСА (змейка кружков)
   ============================================================ */
function renderCourse() {
  state.view = 'home';
  state.topic = null;
  setHeader('Сольфеджио · Тропа уроков', false);
  const compact = window.innerHeight <= 520;
  const wrapW = Math.min(app.clientWidth || 900, 900);
  const cols = wrapW >= 760 ? 10 : wrapW >= 560 ? 7 : 4;
  const rowH = compact ? 64 : 78;
  const colW = 100 / cols;
  const nodes = NODES;
  const rows = Math.ceil(nodes.length / cols);
  const H = rows * rowH + 20;
  const doneCount = topicsDoneCount();
  const total = contentNodes().length;

  const pts = [];
  let items = '';
  nodes.forEach(function (n, i) {
    const row = Math.floor(i / cols);
    const pos = i % cols;
    const col = (row % 2 === 0) ? pos : (cols - 1 - pos);
    const x = col * colW + colW / 2;
    const y = 10 + row * rowH + rowH / 2;
    pts.push([x, y]);
    const st = nodeState(n);
    const inner = '<span class="node-num">' + n.num + '</span>';
    items += '<button class="circle node-' + st + '" style="left:' + x + '%;top:' + y + 'px" data-node="' + n.id + '" title="' +
      (n.kind === 'topic' ? 'Тема ' + n.num + '. ' + n.title : n.title) + '">' + inner + '</button>';
  });

  const d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' ');
  let html = '<div class="course-head">' +
    '<div class="course-title">🎵 Тропа уроков сольфеджио</div>' +
    '<div class="course-sub">Пройдено: <b>' + doneCount + '</b> из ' + total + '</div>' +
    (isTeacher() ? '<div class="course-legend" style="color:#2f855a;font-weight:700">🎓 Режим учителя: все темы открыты для свободного просмотра</div>' : '') +
    '<div class="course-legend">🟢 пройдена · 🔵 открыта · ⚪ пока закрыта. Коснись кружка, чтобы начать.</div>' +
    '</div>' +
    '<div class="trail" style="height:' + H + 'px">' +
    '<svg class="trail-svg" viewBox="0 0 100 ' + H + '" preserveAspectRatio="none">' +
    '<path d="' + d + '" fill="none" stroke="#b79cd9" stroke-width="0.5" stroke-dasharray="0.8 2.2"/></svg>' +
    items + '</div>' +
    '<div class="footer-note">Финиш — за тобой! 🎼</div>';
  app.innerHTML = html;
  app.querySelectorAll('.circle').forEach(function (el) {
    el.addEventListener('click', function () { nodeClick(el.dataset.node); });
  });
  window.scrollTo(0, 0);
}

function nodeClick(id) {
  const n = NODES.find(function (x) { return x.id === id; });
  if (!n) return;
  if (n.kind !== 'topic' || !n.topic) {
    toast('📘 Материалы этой темы скоро появятся!');
    return;
  }
  const st = nodeState(n);
  if (st === 'lock' && !isTeacher()) { toast('🔒 Сначала сдай предыдущую тему!'); return; }
  showTopicCard(n);
}

function showTopicCard(n) {
  const t = n.topic;
  const p = progLoad();
  const best = (p.best || {})[t.id];
  const card = document.createElement('div');
  card.className = 'topic-pop';
  card.innerHTML =
    '<div class="topic-pop-card">' +
    '<button class="pop-close" id="popClose">✕</button>' +
    '<div class="pop-icon">' + t.icon + '</div>' +
    '<div class="pop-section">' + n.sectionIcon + ' ' + n.sectionTitle + ' · тема ' + n.num + '</div>' +
    '<div class="pop-title">' + t.title + '</div>' +
    (best !== undefined
      ? '<div class="pop-best">Лучший результат: ' + best + '%</div>'
      : '<div class="pop-best">Ещё не пройдена</div>') +
    '<div class="pop-btns">' +
    '<button class="big-btn" id="popBrowse">📖 Теория</button>' +
    '<button class="big-btn green" id="popTest">✅ Упражнения</button>' +
    '</div></div>';
  document.body.appendChild(card);
  card.addEventListener('click', function (ev) { if (ev.target === card) card.remove(); });
  document.getElementById('popClose').addEventListener('click', function () { card.remove(); });
  document.getElementById('popBrowse').addEventListener('click', function () { card.remove(); state.topic = t; state.page = 0; showPage(); });
  document.getElementById('popTest').addEventListener('click', function () { card.remove(); state.topic = t; startTest(); });
}

/* ============================================================
   МУЗЫКАЛЬНАЯ БИБЛИОТЕКА: ноты, стан, ритм, звук
   ============================================================ */
const L = ['ДО', 'РЕ', 'МИ', 'ФА', 'СОЛЬ', 'ЛЯ', 'СИ'];
const SEMI = [0, 2, 4, 5, 7, 9, 11];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const ACCL = { '-1': '♭', '1': '♯' };
function nm(n) { return L[n.l] + (ACCL[n.a] || ''); }

/* тональности курса: key — альтерации по БУКВАМ (ключевые знаки):
   буквы 0..6 = ДО РЕ МИ ФА СОЛЬ ЛЯ СИ; Соль мажор = ФА♯ → key {3:1} */
const TON = {
  'C':  { lab: 'До мажор',    inc: 'До мажоре',          tonic: 0, maj: true,  key: {} },
  'G':  { lab: 'Соль мажор',  inc: 'Соль мажоре',        tonic: 4, maj: true,  key: { 3: 1 } },
  'F':  { lab: 'Фа мажор',    inc: 'Фа мажоре',          tonic: 3, maj: true,  key: { 6: -1 } },
  'D':  { lab: 'Ре мажор',    inc: 'Ре мажоре',          tonic: 1, maj: true,  key: { 3: 1, 0: 1 } },
  'Bb': { lab: 'Си♭ мажор',   inc: 'Си♭ мажоре',         tonic: 6, maj: true,  key: { 6: -1, 2: -1 } },
  'Am': { lab: 'ля минор',    inc: 'ля миноре',          tonic: 5, maj: false, key: {} },
  'Em': { lab: 'ми минор',    inc: 'ми миноре',          tonic: 2, maj: false, key: { 3: 1 } },
  'Dm': { lab: 'ре минор',    inc: 'ре миноре',          tonic: 1, maj: false, key: { 6: -1 } },
  'Gm': { lab: 'соль минор',  inc: 'соль миноре',        tonic: 4, maj: false, key: { 6: -1, 2: -1 } },
  'Cm': { lab: 'до минор',    inc: 'до миноре',          tonic: 0, maj: false, key: { 6: -1, 2: -1, 5: -1 } }
};
/* альтерация ступени i (0..7, допускаются отрицательные — нормализуются):
   'maj' — только ключевые знаки; 'harm' — +VII♯; 'mel' — +VI♯ VII♯ (вверх) */
function degAcc(t, i, vid) {
  const T = TON[t];
  i = ((i % 7) + 7) % 7;
  const l = (T.tonic + i) % 7;
  let a = T.key[l] || 0;
  if (vid === 'harm' && i === 6) a += 1;
  if (vid === 'mel' && (i === 5 || i === 6)) a += 1;
  return a;
}
function degName(t, i, vid) {
  const l = (TON[t].tonic + i) % 7;
  return L[l] + (ACCL[degAcc(t, i, vid || 'maj')] || '');
}

/* интервалы: полутоны и имена */
const QSEM = { 'ч1': 0, 'м2': 1, 'б2': 2, 'м3': 3, 'б3': 4, 'ч4': 5, 'ч5': 7, 'м6': 8, 'б6': 9, 'м7': 10, 'б7': 11, 'ч8': 12 };
const IVNAME = { 1: 'прима', 2: 'секунда', 3: 'терция', 4: 'кварта', 5: 'квинта', 6: 'секста', 7: 'септима', 8: 'октава' };
/* куда попадает второй звук интервала и какой знак нужен */
function ivTarget(b, cs, dir) {
  const num = +cs.slice(1);
  const idx = dir === 'up' ? b.l + num - 1 : b.l - (num - 1);
  const l = ((idx % 7) + 7) % 7;
  const o = b.o + Math.floor(idx / 7);
  const s0 = 12 * (o - b.o) + SEMI[l] - SEMI[b.l] - b.a;
  const need = dir === 'up' ? QSEM[cs] : -QSEM[cs];
  const a = need - s0;
  if (a < -1 || a > 1) return null;
  return { l: l, o: o, a: a };
}

/* звуки трезвучия с обращением: шаги над басом для ⁵₃ / ₆ / ⁶₄ */
const INV_STEPS = [[0, 2, 4], [0, 2, 5], [0, 3, 5]];
function chordNotes(t, root, inv) {
  const T = TON[t];
  const vid = T.maj ? 'maj' : 'harm';
  const st = INV_STEPS[inv];
  let base = T.tonic + root + inv * 2;
  if (base + st[2] > 13) base -= 7;
  const out = [];
  for (let k = 0; k < 3; k++) {
    const idx = base + st[k];
    out.push({ l: idx % 7, o: 4 + Math.floor(idx / 7), a: degAcc(t, idx - T.tonic, vid) });
  }
  return out;
}
function bassDeg(root, inv) { return ((root + inv * 2) % 7 + 7) % 7; }

/* ---------- рисование стана ---------- */
const S = 13, TOP = 52, BOT = TOP + 4 * S;
function di(l, o) { return o * 7 + l; }
function yOf(d) { return BOT - (d - 30) * S / 2; }
function ledger(d, x) {
  let s = '';
  const rel = d - 30;
  let e, y;
  if (rel <= -2) {
    const last = (rel % 2 === 0) ? rel : rel + 1;
    for (e = -2; e >= last; e -= 2) { y = yOf(30 + e); s += '<line x1="' + (x - 19) + '" y1="' + y + '" x2="' + (x + 19) + '" y2="' + y + '" stroke="#666" stroke-width="1.5"/>'; }
  }
  if (rel >= 10) {
    const last2 = (rel % 2 === 0) ? rel : rel - 1;
    for (e = 10; e <= last2; e += 2) { y = yOf(30 + e); s += '<line x1="' + (x - 19) + '" y1="' + y + '" x2="' + (x + 19) + '" y2="' + y + '" stroke="#666" stroke-width="1.5"/>'; }
  }
  return s;
}
function noteSvg(n, x, color, o) {
  o = o || {};
  const d = di(n.l, n.o), y = yOf(d);
  let s = ledger(d, x);
  s += '<ellipse cx="' + x + '" cy="' + y + '" rx="7.6" ry="5.6" fill="#fff" stroke="' + color + '" stroke-width="' + (o.thin ? 2.8 : 3.6) + '" transform="rotate(-12 ' + x + ' ' + y + ')"/>';
  if (n.a === 1) s += '<text x="' + (x - 19) + '" y="' + (y + 11) + '" font-size="34" text-anchor="middle" fill="' + color + '">♯</text>';
  if (n.a === -1) s += '<text x="' + (x - 19) + '" y="' + (y + 9) + '" font-size="34" text-anchor="middle" fill="' + color + '">♭</text>';
  if (o.label) s += '<text x="' + x + '" y="' + (BOT + 34) + '" font-size="13" font-weight="700" text-anchor="middle" fill="' + (o.labelColor || color) + '">' + o.label + '</text>';
  if (o.num) s += '<text x="' + x + '" y="' + (BOT + 26) + '" font-size="15" font-weight="800" text-anchor="middle" fill="#b97e12">' + o.num + '</text>';
  return s;
}
function staffSvg(w, inner, clickable) {
  let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' 200" style="width:100%;max-width:' + w + 'px;display:block"' + (clickable ? ' class="clickable"' : '') + '>';
  for (let i = 0; i < 5; i++) { const y = TOP + i * S; s += '<line x1="4" y1="' + y + '" x2="' + (w - 4) + '" y2="' + y + '" stroke="#40382e" stroke-width="1.3"/>'; }
  s += '<text x="8" y="' + (BOT + 14) + '" font-size="58" fill="#2a251e" font-family="Segoe UI Symbol,Noto Music,sans-serif">𝄞</text>';
  s += inner + '</svg>';
  return s;
}
/* гамма: 8 нот с номерами ступеней + отметки полутонов (п/т) */
function gammaSvg(t, vid, color) {
  const TL = TON[t].tonic;
  const notes = [];
  for (let i = 0; i < 8; i++) {
    notes.push({ l: (TL + i) % 7, o: 4 + Math.floor((TL + i) / 7), a: degAcc(t, i, vid) });
  }
  let inner = '';
  for (let i = 0; i < 8; i++) {
    const x = 70 + i * 56;
    inner += noteSvg(notes[i], x, i === 0 ? '#26221c' : color, { num: String(i + 1), label: nm(notes[i]), labelColor: i === 0 ? '#26221c' : color });
  }
  /* полутоны между соседними ступенями */
  for (let i = 0; i < 7; i++) {
    const a = notes[i], b = notes[i + 1];
    const semi = 12 * (b.o - a.o) + SEMI[b.l] + b.a - SEMI[a.l] - a.a;
    if (semi === 1) {
      const x1 = 70 + i * 56, x2 = 70 + (i + 1) * 56;
      inner += '<text x="' + ((x1 + x2) / 2) + '" y="' + (TOP - 14) + '" font-size="15" font-weight="800" text-anchor="middle" fill="#c05621">п/т</text>';
      inner += '<line x1="' + (x1 + 12) + '" y1="' + (TOP - 8) + '" x2="' + (x2 - 12) + '" y2="' + (TOP - 8) + '" stroke="#c05621" stroke-width="2" stroke-dasharray="3 3"/>';
    }
  }
  return staffSvg(520, inner, false);
}
/* статичный стан с произвольным набором нот */
function notesSvg(notes, step) {
  const st = step || 52;
  const w = 60 + notes.length * st;
  let inner = '';
  for (let i = 0; i < notes.length; i++) {
    inner += noteSvg(notes[i], 60 + i * st, '#26221c', notes.length <= 10 ? { label: nm(notes[i]) } : {});
  }
  return staffSvg(w, inner, false);
}
/* ключевые знаки у ключа */
function keysSvg(items) {
  /* items: [{s:'♯'|'♭', l:буква}] */
  let inner = '';
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const d = 30 + it.l; /* высота по букве */
    inner += '<text x="' + (86 + i * 26) + '" y="' + (yOf(d) + 12) + '" font-size="34" text-anchor="middle" fill="#26221e">' + it.s + '</text>';
  }
  return staffSvg(86 + items.length * 26 + 40, inner, false);
}
/* трезвучия рядом (для теории) */
function chordsSvgRow(defs) {
  /* defs: [{lab, notes}] */
  let html = '<div style="display:flex;gap:14px;justify-content:center;flex-wrap:wrap">';
  defs.forEach(function (df) {
    let inner = '';
    const xs = [132, 140, 148];
    for (let i = 0; i < df.notes.length; i++) {
      inner += noteSvg(df.notes[i], xs[i], '#26221c', { label: nm(df.notes[i]), labelColor: i === 0 ? '#26221c' : '#8a5fb0' });
    }
    inner += '<text x="150" y="26" font-size="17" font-weight="800" text-anchor="middle" fill="#7a4b9d">' + df.lab + '</text>';
    html += '<div style="display:inline-block">' + staffSvg(300, inner, false) + '</div>';
  });
  html += '</div>';
  return html;
}

/* ---------- ритм: рисование ---------- */
const DUR = { 'w': 4, 'h': 2, 'qd': 1.5, 'q': 1, 'e': 0.5, 's': 0.25, 'qr': 1, 'er': 0.5 };
const DURLAB = { 'w': 'целая', 'h': 'половинная', 'qd': 'четверть с точкой', 'q': 'четверть', 'e': 'восьмая', 's': 'шестнадцатая', 'qr': 'пауза (четверть)', 'er': 'пауза (восьмая)' };
const SIZES = { '2/4': 2, '3/4': 3, '4/4': 4, '3/8': 1.5 };
function fracNum(v) {
  if (v === 4) return '4'; if (v === 2) return '2'; if (v === 1.5) return '1½'; if (v === 1) return '1';
  if (v === 0.5) return '½'; if (v === 0.25) return '¼'; return String(v);
}
const SS = 13, STOP = 52, SBOT = STOP + 4 * SS;
function syOf(d) { return SBOT - (d - 30) * SS / 2; }
function staffLines(x0, x1) {
  let s = '';
  for (let i = 0; i < 5; i++) { const y = STOP + i * SS; s += '<line x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '" stroke="#40382e" stroke-width="1.3"/>'; }
  return s;
}
function clefSvg() { return '<text x="8" y="' + (SBOT + 14) + '" font-size="58" fill="#2a251e" font-family="Segoe UI Symbol,Noto Music,sans-serif">𝄞</text>'; }
function barLine(x) { return '<line x1="' + x + '" y1="' + STOP + '" x2="' + x + '" y2="' + SBOT + '" stroke="#40382e" stroke-width="1.6"/>'; }
/* одна длительность в точке x на высоте y; stemH — высота штиля; noFlags — не рисовать флажки (ноты под ребром) */
function durSvg(k, x, color, y, stemH, noFlags) {
  if (stemH === undefined) stemH = 36;
  let s = '', fill = (k === 'w' || k === 'h') ? '#fff' : '#26221e';
  const stemTop = y - stemH;
  if (k === 'qr') {
    s += '<path d="M ' + (x - 2) + ' ' + (y - 26) + ' l 6 7 l -8 5 l 8 9 l -3 8" fill="none" stroke="' + color + '" stroke-width="2.4" stroke-linejoin="round"/>';
    return s;
  }
  if (k === 'er') {
    s += '<line x1="' + (x - 6) + '" y1="' + (y - 30) + '" x2="' + (x + 3) + '" y2="' + (y - 16) + '" stroke="' + color + '" stroke-width="2.2"/>';
    s += '<circle cx="' + (x - 8) + '" cy="' + (y - 29) + '" r="2.6" fill="' + color + '"/>';
    return s;
  }
  if (k === 'w') {
    s += '<ellipse cx="' + x + '" cy="' + y + '" rx="10" ry="6" fill="#fff" stroke="' + color + '" stroke-width="3.4" transform="rotate(-12 ' + x + ' ' + y + ')"/>';
    return s;
  }
  s += '<ellipse cx="' + x + '" cy="' + y + '" rx="7.6" ry="5.6" fill="' + fill + '" stroke="' + color + '" stroke-width="3.4" transform="rotate(-12 ' + x + ' ' + y + ')"/>';
  s += '<line x1="' + (x + 7.2) + '" y1="' + (y - 3) + '" x2="' + (x + 7.2) + '" y2="' + stemTop + '" stroke="' + color + '" stroke-width="1.8"/>';
  if (k === 'qd') s += '<circle cx="' + (x + 15) + '" cy="' + (y - 4) + '" r="2.6" fill="' + color + '"/>';
  if (!noFlags) {
    if (k === 'e' || k === 's') s += '<path d="M ' + (x + 7.2) + ' ' + stemTop + ' q 9 6 7 17" fill="none" stroke="' + color + '" stroke-width="2"/>';
    if (k === 's') s += '<path d="M ' + (x + 7.2) + ' ' + (stemTop + 9) + ' q 9 6 7 15" fill="none" stroke="' + color + '" stroke-width="2"/>';
  }
  return s;
}
/* mes: такты; такт = массив групп; группа = {n:['e','e'],beam:1} | {n:['q']} */
function rhythmSvg(mes, W, mini) {
  let Sx, TOPx, BOTx, H, clefSize, stem;
  if (mini) { Sx = 8; TOPx = 14; BOTx = TOPx + 4 * Sx; H = 92; clefSize = 30; stem = 22; }
  else { Sx = SS; TOPx = STOP; BOTx = SBOT; H = 200; clefSize = 58; stem = 30; }
  function yOf2(d) { return BOTx - (d - 30) * Sx / 2; }
  const y = yOf2(34);
  let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;max-width:' + W + 'px;display:block">';
  for (let i = 0; i < 5; i++) { const ly = TOPx + i * Sx; s += '<line x1="4" y1="' + ly + '" x2="' + (W - 4) + '" y2="' + ly + '" stroke="#40382e" stroke-width="1.2"/>'; }
  s += '<text x="8" y="' + (BOTx + 8) + '" font-size="' + clefSize + '" fill="#2a251e" font-family="Segoe UI Symbol,Noto Music,sans-serif">𝄞</text>';
  let x = 46;
  for (let mi = 0; mi < mes.length; mi++) {
    const groups = mes[mi];
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi];
      const gap = g.beam ? 26 : 40;
      const stems = [];
      for (let ni = 0; ni < g.n.length; ni++) {
        const k = g.n[ni];
        s += durSvg(k, x, '#26221e', y, stem, !!g.beam);
        if (g.beam && (k === 'e' || k === 's')) stems.push(x);
        if (k === 'w') x += 54; else x += gap;
      }
      if (stems.length > 1) {
        const sx1 = stems[0] + 7.2, sx2 = stems[stems.length - 1] + 7.2;
        let by = y - stem;
        const th = 4.2;
        if (g.n[stems.length - 1] === 's') { s += '<line x1="' + sx1 + '" y1="' + by + '" x2="' + sx2 + '" y2="' + by + '" stroke="#26221e" stroke-width="' + th + '"/>'; by = y - stem + 7; }
        s += '<line x1="' + sx1 + '" y1="' + by + '" x2="' + sx2 + '" y2="' + by + '" stroke="#26221e" stroke-width="' + th + '"/>';
      }
    }
    if (mi < mes.length - 1) { s += '<line x1="' + (x + 8) + '" y1="' + TOPx + '" x2="' + (x + 8) + '" y2="' + BOTx + '" stroke="#40382e" stroke-width="1.6"/>'; x += 24; }
  }
  s += '<line x1="' + (W - 10) + '" y1="' + TOPx + '" x2="' + (W - 10) + '" y2="' + BOTx + '" stroke="#40382e" stroke-width="3"/>';
  s += '<line x1="' + (W - 16) + '" y1="' + TOPx + '" x2="' + (W - 10) + '" y2="' + BOTx + '" stroke="#40382e" stroke-width="2"/>';
  s += '</svg>';
  return s;
}
/* таблица длительностей (для теории) */
function durRowSvg(kinds, W) {
  const y = syOf(34);
  let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' 210" style="width:100%;max-width:' + W + 'px;display:block">';
  s += staffLines(4, W - 4) + clefSvg();
  let x = 52;
  for (let i = 0; i < kinds.length; i++) {
    const k = kinds[i];
    if (k === 'ee') {
      s += durSvg('e', x, '#26221e', y, 36, true) + durSvg('e', x + 26, '#26221e', y, 36, true);
      s += '<line x1="' + (x + 7.2) + '" y1="' + (y - 36) + '" x2="' + (x + 33.2) + '" y2="' + (y - 36) + '" stroke="#26221e" stroke-width="4.2"/>';
      s += '<text x="' + (x + 13) + '" y="' + (SBOT + 38) + '" font-size="13" font-weight="700" text-anchor="middle" fill="#7a4b9d">2 восьмые</text>'; x += 72; continue;
    }
    if (k === 'ssss') {
      for (let j = 0; j < 4; j++) s += durSvg('s', x + j * 24, '#26221e', y, 36, true);
      s += '<line x1="' + (x + 7.2) + '" y1="' + (y - 36) + '" x2="' + (x + 79.2) + '" y2="' + (y - 36) + '" stroke="#26221e" stroke-width="4.2"/><line x1="' + (x + 7.2) + '" y1="' + (y - 29) + '" x2="' + (x + 79.2) + '" y2="' + (y - 29) + '" stroke="#26221e" stroke-width="4.2"/>';
      s += '<text x="' + (x + 38) + '" y="' + (SBOT + 38) + '" font-size="13" font-weight="700" text-anchor="middle" fill="#7a4b9d">4 шестнадцатые</text>'; x += 104; continue;
    }
    s += durSvg(k, x, '#26221e', y);
    s += '<text x="' + x + '" y="' + (SBOT + 38) + '" font-size="13" font-weight="700" text-anchor="middle" fill="#7a4b9d">' + DURLAB[k] + '</text>';
    x += (k === 'w') ? 86 : 70;
  }
  s += '</svg>';
  return s;
}
/* ритмическая нотка (один слог) на ритм-строке */
function rNoteSvg(k, x, y, color) {
  let s = '', fill = (k === 'qd') ? '#fff' : '#26221e';
  const stemTop = y - 34;
  s += '<ellipse cx="' + x + '" cy="' + y + '" rx="7.6" ry="5.6" fill="' + fill + '" stroke="' + color + '" stroke-width="3.2" transform="rotate(-12 ' + x + ' ' + y + ')"/>';
  s += '<line x1="' + (x + 7.2) + '" y1="' + (y - 3) + '" x2="' + (x + 7.2) + '" y2="' + stemTop + '" stroke="' + color + '" stroke-width="1.8"/>';
  if (k === 'qd') s += '<circle cx="' + (x + 15) + '" cy="' + (y - 4) + '" r="2.4" fill="' + color + '"/>';
  if (k === 'e' || k === 's') s += '<path d="M ' + (x + 7.2) + ' ' + stemTop + ' q 9 6 7 15" fill="none" stroke="' + color + '" stroke-width="2"/>';
  if (k === 's') s += '<path d="M ' + (x + 7.2) + ' ' + (stemTop + 8) + ' q 9 6 7 13" fill="none" stroke="' + color + '" stroke-width="2"/>';
  return s;
}
/* вокальная запись (флажки у каждой ноты) */
function vocGroupsSvg(groups, W) {
  const y = syOf(34);
  let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' 200" style="width:100%;max-width:' + W + 'px;display:block">';
  s += staffLines(4, W - 4) + clefSvg();
  let x = 52;
  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    for (let ni = 0; ni < g.n.length; ni++) {
      const k = g.n[ni];
      const stemTop = y - 36;
      const fill = (k === 'w' || k === 'h') ? '#fff' : '#26221e';
      s += '<ellipse cx="' + x + '" cy="' + y + '" rx="7.6" ry="5.6" fill="' + fill + '" stroke="#26221e" stroke-width="3.4" transform="rotate(-12 ' + x + ' ' + y + ')"/>';
      s += '<line x1="' + (x + 7.2) + '" y1="' + (y - 3) + '" x2="' + (x + 7.2) + '" y2="' + stemTop + '" stroke="#26221e" stroke-width="1.8"/>';
      for (let f = 0; f < g.flags; f++) s += '<path d="M ' + (x + 7.2) + ' ' + (stemTop + f * 9) + ' q 9 6 7 15" fill="none" stroke="#26221e" stroke-width="2"/>';
      x += 34;
    }
  }
  s += '</svg>';
  return s;
}
function groupsDurSum(groups) {
  let sum = 0;
  for (let gi = 0; gi < groups.length; gi++) for (let ni = 0; ni < groups[gi].n.length; ni++) sum += DUR[groups[gi].n[ni]];
  return sum;
}

/* ---------- звук ---------- */
let AC = null;
function ensureAC() {
  try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  if (AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
  return AC;
}
function toneSound(t, nn, len) {
  const f = 440 * Math.pow(2, (12 + nn.o * 12 + SEMI[nn.l] + nn.a - 69) / 12);
  if (!isFinite(f)) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = 'triangle'; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + len + 0.05);
}
function clickSound(t) {
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = 'square'; o.frequency.value = 880;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.18, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + 0.1);
}
function playNotes(seq, step) {
  if (!ensureAC()) return;
  if (!step) step = 0.4;
  let t = AC.currentTime + 0.05;
  for (let i = 0; i < seq.length; i++) { (function (nn, tt) { toneSound(tt, nn, 0.42); })(seq[i], t); t += step; }
}
function playChord(seq) {
  if (!ensureAC()) return;
  let t = AC.currentTime + 0.05;
  for (let i = 0; i < seq.length; i++) { (function (nn, tt) { toneSound(tt, nn, 0.6); })(seq[i], t); t += 0.02; }
}
function playRhythmKinds(kinds) {
  if (!ensureAC()) return;
  const beat = 0.42;
  let t = AC.currentTime + 0.05;
  for (let i = 0; i < kinds.length; i++) { clickSound(t); t += DUR[kinds[i]] * beat; }
}
function playRhythmMes(mes) {
  if (!ensureAC()) return;
  const beat = 0.42;
  let t = AC.currentTime + 0.05;
  for (let mi = 0; mi < mes.length; mi++) {
    const groups = mes[mi];
    for (let gi = 0; gi < groups.length; gi++) {
      const g = groups[gi];
      for (let ni = 0; ni < g.n.length; ni++) {
        const k = g.n[ni];
        if (k !== 'qr' && k !== 'er') clickSound(t);
        t += DUR[k] * beat;
      }
    }
    t += beat * 0.15;
  }
}

/* ============================================================
   ЭКРАН: ЛИСТАНИЕ СТРАНИЦ (стрелки вперёд-назад, без заданий)
   ============================================================ */
/* нотный пример на странице теории */
function renderStaffBlock(b) {
  let inner = '<div class="staff-fig"><div class="staff-box">';
  if (b.gamma) inner += gammaSvg(b.gamma.ton, b.gamma.vid || 'maj', '#7a4b9d');
  else if (b.keys) inner += keysSvg(b.keys);
  else if (b.chords) inner += chordsSvgRow(b.chords.map(function (c) {
    return { lab: c.lab, notes: c.notes || chordNotes(c.ton, c.root, c.inv || 0) };
  }));
  else if (b.notes) inner += notesSvg(b.notes);
  else if (b.voc) inner += vocGroupsSvg(b.voc, b.w || 300);
  else if (b.rhythm) inner += rhythmSvg(b.rhythm, b.w || 420);
  else if (b.durations) inner += durRowSvg(b.durations, b.w || 900);
  inner += '</div>';
  if (b.cap) inner += '<div class="staff-cap">' + termify(b.cap) + '</div>';
  const playId = 'spb' + Math.floor(Math.random() * 1e9);
  if (b.play) {
    inner += '<button class="listen-btn" id="' + playId + '">🔊 Послушать</button>';
  }
  inner += '</div>';
  setTimeout(function () {
    const btn = document.getElementById(playId);
    if (!btn) return;
    btn.addEventListener('click', function () {
      if (b.gamma) playNotes(gammaNotes(b.gamma.ton, b.gamma.vid || 'maj'), 0.4);
      else if (b.notes) playNotes(b.notes, 0.4);
      else if (b.chords) b.chords.forEach(function (c, i) { setTimeout(function () { playChord(c.notes || chordNotes(c.ton, c.root, c.inv || 0)); }, i * 1100); });
      else if (b.rhythm) playRhythmMes(b.rhythm);
      else if (b.voc) playRhythmMes([b.voc]);
    });
  }, 0);
  return inner;
}
function gammaNotes(t, vid) {
  const TL = TON[t].tonic;
  const arr = [];
  for (let i = 0; i < 8; i++) arr.push({ l: (TL + i) % 7, o: 4 + Math.floor((TL + i) / 7), a: degAcc(t, i, vid) });
  return arr;
}

function renderBlock(b) {
  if (b.t === 'p') return '<p class="page-p">' + termify(b.html) + '</p>';
  if (b.t === 'banner') return '<div class="banner">' + termify(b.text) + '</div>';
  if (b.t === 'list') return '<ul class="big-list">' + b.items.map(function (i) { return '<li>' + termify(i) + '</li>'; }).join('') + '</ul>';
  if (b.t === 'img') return '<figure class="page-fig"><img src="' + b.src + '" alt=""><figcaption>' + b.caption + '</figcaption></figure>';
  if (b.t === 'duo') return '<div class="duo">' + b.items.map(function (i) {
    return '<figure class="duo-item"><img src="' + i.img + '" alt=""><figcaption>' + i.caption + '</figcaption></figure>';
  }).join('') + '</div>';
  if (b.t === 'cards') return '<div class="cards">' + b.items.map(function (c, i) {
    const num = b.num ? '<div class="card-num">' + (i + 1) + '</div>' : '';
    return '<div class="card">' + num + '<div class="card-icon">' + c.icon + '</div><div class="card-title">' + c.title + '</div><div class="card-text">' + termify(c.text) + '</div></div>';
  }).join('') + '</div>';
  if (b.t === 'terms') return '<div class="cards">' + b.ids.map(function (id) {
    const g = GLOSSARY.find(function (x) { return x.id === id; });
    return '<div class="card term-card" data-term="' + id + '"><div class="card-icon">' + g.icon + '</div><div class="card-title">' + g.term + '</div><div class="card-text">' + g.def + '</div></div>';
  }).join('') + '</div>';
  if (b.t === 'staff' || b.t === 'rhythm') return renderStaffBlock(b);
  if (b.t === 'table') return b.html;
  if (b.t === 'quizlink') return '<div class="center"><button class="big-btn green xl" id="goTest">✅ К упражнениям</button></div>';
  return '';
}

function showPage() {
  const t = state.topic;
  state.view = 'browse';
  state.answered = false;
  const p = t.pages[state.page];
  setHeader(t.icon + ' ' + t.short, true);
  let html = '<div class="page"><h1 class="page-h">' + p.icon + ' ' + p.title + '</h1>';
  p.blocks.forEach(function (b) { html += renderBlock(b); });
  html += '</div>';
  html += '<div class="pager">' +
    '<button class="arrow" id="prevPage" ' + (state.page === 0 ? 'disabled' : '') + '>‹ Назад</button>' +
    '<span class="page-counter">' + (state.page + 1) + ' / ' + t.pages.length + '</span>' +
    '<button class="arrow" id="nextPage" ' + (state.page === t.pages.length - 1 ? 'disabled' : '') + '>Вперёд ›</button>' +
    '</div>';
  app.innerHTML = html;
  bindTermLinks(app);
  app.querySelectorAll('.term-card').forEach(function (c) {
    c.addEventListener('click', function () { openGlossary(c.dataset.term); });
  });
  const gt = document.getElementById('goTest');
  if (gt) gt.addEventListener('click', startTest);
  document.getElementById('prevPage').addEventListener('click', function () { if (state.page > 0) { state.page--; showPage(); } });
  document.getElementById('nextPage').addEventListener('click', function () { if (state.page < t.pages.length - 1) { state.page++; showPage(); } });
  window.scrollTo(0, 0);
}

/* ============================================================
   ЭКРАН: УПРАЖНЕНИЯ (+ подмешивание повторений)
   ============================================================ */
function startTest() {
  state.view = 'test';
  state.currentTopicId = state.topic.id;
  const p = progLoad();
  /* вопросы темы */
  const own = shuffle(state.topic.questions.slice());
  /* подмешиваем повторение из уже сданных тем (принцип Дуолинго);
     большие задания-постройки (q.noreview) в повторения не попадают */
  const doneTopics = TOPICS.filter(function (t) {
    return t.id !== state.topic.id && t.questions.length && (p.done || {})[t.id];
  });
  let review = [];
  if (doneTopics.length) {
    const pool = doneTopics.reduce(function (acc, t) {
      return acc.concat(t.questions.filter(function (q) { return !q.noreview; }));
    }, []);
    const want = Math.min(5, Math.ceil(own.length / 6));
    review = shuffle(pool).slice(0, want)
      .map(function (q) { const c = Object.assign({}, q); c._review = true; return c; });
  }
  state.questions = shuffle(own.concat(review));
  state.qi = 0; state.score = 0; state.results = []; state.answered = false;
  renderQuestion();
}

function progressHtml() {
  const pct = Math.round(state.qi / state.questions.length * 100);
  return '<div class="progress"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
    '<div class="q-counter">Задание ' + (state.qi + 1) + ' из ' + state.questions.length + '</div>';
}

function termChip(id) {
  if (!id) return '';
  const g = GLOSSARY.find(function (x) { return x.id === id; });
  if (!g) return '';
  return '<button class="term-chip" data-term="' + id + '">' + g.icon + ' Термин: ' + g.term + '</button>';
}

/* статичный нотный материал вопроса (картинка-подсказка над вариантами) */
function renderQuestionMedia(q, html) {
  if (!q.notes && !q.rhythm && !q.voc) return html;
  html += '<div class="staffwrap" id="qMedia">';
  if (q.notes) html += notesSvg(q.notes);
  else if (q.rhythm) html += rhythmSvg(q.rhythm, q.rhythmW || 420);
  else if (q.voc) html += vocGroupsSvg(q.voc, 300);
  html += '</div>';
  if (q.rhythmPlay) {
    html += '<div class="center"><button class="listen-btn" id="qMediaPlay">🔊 Послушать ритм</button></div>';
    setTimeout(function () {
      const btn = document.getElementById('qMediaPlay');
      if (btn) btn.addEventListener('click', function () { playRhythmMes(q.rhythm); });
    }, 0);
  }
  return html;
}

function renderQuestion() {
  const q = state.questions[state.qi];
  state.answered = false;
  state.qRecorded = false;
  state.qWrong = false;
  setHeader(state.topic.icon + ' · Упражнения', true);
  let html = progressHtml();
  if (q._review) html += '<div class="review-badge">🔁 Повторение</div>';
  html += '<div class="q-card"><div class="q-text">' + termify(q.text) + '</div>';

  html = renderQuestionMedia(q, html);

  if (q.type === 'choice') html += '<div class="options" id="optionsBox"></div>';
  else if (q.type === 'multi') html += '<div class="multi-grid" id="multiBox"></div><div class="center"><button class="big-btn green" id="multiCheck" disabled>✔ Проверить</button></div>';
  else if (q.type === 'match') html += '<div class="match-hint">👆 Коснись карточки слева, затем её пары справа. Пары одного цвета.</div><div id="matchBox"></div>';
  else if (q.type === 'sentence') html += '<div class="match-hint">👆 Коснись слов в нужном порядке — они соберутся в предложение.</div><div id="sentenceBox"></div>';
  else if (q.type === 'syllables') html += '<div class="match-hint">👆 Собери слово из слогов по порядку — лишние слоги не нужны!</div><div id="sentenceBox"></div>';
  else if (q.type === 'ordering') html += '<div class="match-hint">' + (q.timeline ? '🕐 От раннего к позднему:' : '👆 Коснись пунктов в правильном порядке:') + '</div><div id="orderingBox" class="' + (q.timeline ? 'timeline' : '') + '"></div>';
  else if (q.type === 'input') html += '<div id="inputBox"></div>';
  else if (q.type === 'staff') html += '<div id="staffBox"></div>';
  else if (q.type === 'rpick') html += '<div class="optrow" id="pickBox"></div>';
  else if (q.type === 'rcross') html += '<div id="crossBox"></div>';
  else if (q.type === 'rbuild') html += '<div id="buildBox"></div>';
  else if (q.type === 'compose') html += '<div id="composeBox"></div>';

  html += '<div id="feedback"></div></div>';
  app.innerHTML = html;
  bindTermLinks(app);

  if (q.type === 'choice') renderChoice(q);
  else if (q.type === 'multi') renderMulti(q);
  else if (q.type === 'match') renderMatch(q);
  else if (q.type === 'sentence') renderSentence(q);
  else if (q.type === 'syllables') renderSentence(Object.assign({}, q, { words: q.parts }));
  else if (q.type === 'ordering') renderOrdering(q);
  else if (q.type === 'input') renderInput(q);
  else if (q.type === 'staff') renderStaff(q);
  else if (q.type === 'rpick') renderRPick(q);
  else if (q.type === 'rcross') renderRCross(q);
  else if (q.type === 'rbuild') renderRBuild(q);
  else if (q.type === 'compose') renderCompose(q);
  window.scrollTo(0, 0);
}

/* ---------- тип: ВЫБОР ОТВЕТА ---------- */
function renderChoice(q) {
  const box = document.getElementById('optionsBox');
  shuffle(q.options.map(function (t, i) { return { t: t, correct: i === q.correct }; })).forEach(function (o) {
    const b = document.createElement('button');
    b.className = 'option';
    b.textContent = o.t;
    b.addEventListener('click', function () {
      if (state.answered) return;
      if (!o.correct) {
        /* неверный выбор не завершает вопрос: вариант гаснет, показываем направление, можно пробовать дальше */
        b.disabled = true;
        b.classList.add('no');
        recordWrong(q);
        showWrongFeedback(q);
        return;
      }
      Array.prototype.forEach.call(box.children, function (x) {
        x.disabled = true;
        if (x.textContent === q.options[q.correct]) x.classList.add('ok');
      });
      if (q.chord) playChord(q.notes);
      else if (q.notes) playNotes(q.notes, q.playStep || 0.4);
      finishAnswer(o.correct, o.t, q.options[q.correct]);
    });
    box.appendChild(b);
  });
}

/* ---------- тип: ОТМЕТЬ ВСЕ ВЕРНЫЕ ---------- */
function renderMulti(q) {
  const box = document.getElementById('multiBox');
  const picked = {};
  const items = q.multi.map(function (m, i) { return { t: m.t, sub: m.sub || '', ok: !!m.ok, i: i }; });
  /* порядок вариантов перемешивается */
  const order = shuffle(items);
  order.forEach(function (m) {
    const b = document.createElement('button');
    b.className = 'multi-item';
    b.innerHTML = m.t + (m.sub ? '<span class="m-sub">' + m.sub + '</span>' : '');
    b.addEventListener('click', function () {
      if (state.answered) return;
      if (picked[m.i]) { delete picked[m.i]; b.classList.remove('picked'); }
      else { picked[m.i] = true; b.classList.add('picked'); }
      document.getElementById('multiCheck').disabled = !Object.keys(picked).length;
    });
    b.dataset.mi = m.i;
    box.appendChild(b);
  });
  document.getElementById('multiCheck').addEventListener('click', function () {
    if (state.answered) return;
    let ok = true;
    const wrongs = [], missed = [];
    box.querySelectorAll('.multi-item').forEach(function (el) {
      const m = items[Number(el.dataset.mi)];
      const isPicked = !!picked[m.i];
      if (m.ok && isPicked) el.classList.add('ok');
      else if (m.ok && !isPicked) { el.classList.add('ok'); missed.push(m.t); ok = false; }
      else if (!m.ok && isPicked) { el.classList.add('no'); wrongs.push(m.t); ok = false; }
    });
    if (!ok) {
      recordWrong(q);
      const msg = (wrongs.length ? 'Отмечено лишнее: ' + wrongs.join(', ') + '. ' : '') +
        (missed.length ? 'Пропущено верное: ' + missed.join(', ') + '. ' : '') +
        (q.hint || '');
      /* снять пометки, дать пересобрать ответ */
      setTimeout(function () {
        box.querySelectorAll('.multi-item').forEach(function (el) { el.classList.remove('ok', 'no'); });
      }, 1200);
      showWrongFeedback(q, msg);
      return;
    }
    if (q.notes) playNotes(q.notes, q.playStep || 0.4);
    finishAnswer(true, '', q.correctText || '');
  });
}

/* ---------- тип: СОВМЕЩЕНИЕ (пары) ---------- */
const PAIR_COLORS = ['#38a169', '#7a4b9d', '#d69e2e', '#3182ce', '#e53e3e', '#dd6b20', '#319795'];
function renderMatch(q) {
  const box = document.getElementById('matchBox');
  const left = shuffle(q.pairs.map(function (p, i) { return { text: p[0], pi: i }; }));
  let right = shuffle(q.pairs.map(function (p, i) { return { text: p[1], pi: i }; }));
  for (let tries = 0; tries < 20 && right.some(function (r, i) { return r.pi === left[i].pi; }); tries++) {
    right = shuffle(right);
  }
  const linked = {};
  const riToLi = {};
  let selectedLi = null;
  box.innerHTML =
    '<div class="match-cols">' +
    '<div class="match-col" id="matchLeft">' + left.map(function (l, li) {
      return '<button class="match-item" data-li="' + li + '" data-pi="' + l.pi + '">' + l.text + '</button>';
    }).join('') + '</div>' +
    '<div class="match-col" id="matchRight">' + right.map(function (r, ri) {
      return '<button class="match-item" data-ri="' + ri + '" data-pi="' + r.pi + '">' + r.text + '</button>';
    }).join('') + '</div></div>' +
    '<div class="center"><button class="big-btn green" id="matchCheck" disabled>✔ Проверить</button></div>';

  function repaint() {
    box.querySelectorAll('.match-item').forEach(function (el) {
      el.style.removeProperty('background-color');
      el.style.removeProperty('border-color');
      el.classList.remove('matched', 'selected');
    });
    Object.keys(linked).forEach(function (k) {
      const li = Number(k), ri = linked[li];
      const color = PAIR_COLORS[li % PAIR_COLORS.length];
      const lEl = box.querySelector('[data-li="' + li + '"]');
      const rEl = box.querySelector('[data-ri="' + ri + '"]');
      if (lEl) { lEl.classList.add('matched'); lEl.style.backgroundColor = color; lEl.style.borderColor = color; }
      if (rEl) { rEl.classList.add('matched'); rEl.style.backgroundColor = color; rEl.style.borderColor = color; }
    });
    if (selectedLi !== null) {
      const el = box.querySelector('[data-li="' + selectedLi + '"]');
      if (el) el.classList.add('selected');
    }
    document.getElementById('matchCheck').disabled = Object.keys(linked).length !== left.length;
  }
  box.querySelector('#matchLeft').addEventListener('click', function (ev) {
    const el = ev.target.closest('.match-item');
    if (!el || state.answered) return;
    const li = Number(el.dataset.li);
    if (linked[li] !== undefined) {
      const ri = linked[li];
      delete linked[li]; delete riToLi[ri];
      selectedLi = null; repaint(); return;
    }
    selectedLi = (selectedLi === li) ? null : li;
    repaint();
  });
  box.querySelector('#matchRight').addEventListener('click', function (ev) {
    const el = ev.target.closest('.match-item');
    if (!el || state.answered) return;
    const ri = Number(el.dataset.ri);
    if (riToLi[ri] !== undefined) {
      const li = riToLi[ri];
      delete linked[li]; delete riToLi[ri];
      repaint(); return;
    }
    if (selectedLi === null) { toast('Сначала выбери карточку слева 👆'); return; }
    linked[selectedLi] = ri; riToLi[ri] = selectedLi;
    selectedLi = null; repaint();
  });
  document.getElementById('matchCheck').addEventListener('click', function () {
    if (state.answered) return;
    let ok = true;
    Object.keys(linked).forEach(function (k) {
      const li = Number(k), ri = linked[li];
      const good = left[li].pi === right[ri].pi;
      const color = good ? '#38a169' : '#e53e3e';
      box.querySelector('[data-li="' + li + '"]').style.borderColor = color;
      box.querySelector('[data-ri="' + ri + '"]').style.borderColor = color;
      if (!good) ok = false;
    });
    if (!ok) {
      recordWrong(q);
      showWrongFeedback(q, 'Красные пары не сходятся. Нажми на карточку слева, чтобы разъединить пару, и подбери другую.');
      return;
    }
    finishAnswer(true, '', q.correctText);
  });
}

/* ---------- тип: СОБЕРИ ПРЕДЛОЖЕНИЕ ---------- */
function renderSentence(q) {
  const box = document.getElementById('sentenceBox');
  const pool = shuffle(q.words.map(function (w, i) { return { w: w, id: i }; }).concat((q.decoys || []).map(function (w, i) { return { w: w, id: 1000 + i }; })));
  const slots = q.words.map(function () { return null; });
  box.innerHTML =
    '<div class="slots sent" id="sentSlots"></div>' +
    '<div class="word-pool" id="sentPool"></div>' +
    '<div class="center"><button class="big-btn green" id="sentCheck" disabled>✔ Проверить</button></div>';
  const slotsEl = box.querySelector('#sentSlots');
  const poolEl = box.querySelector('#sentPool');

  function repaint() {
    slotsEl.innerHTML = slots.map(function (s, i) {
      return '<span class="slot ' + (s !== null ? 'filled' : '') + '" data-slot="' + i + '">' + (s !== null ? s.w : '&nbsp;&nbsp;&nbsp;') + '</span>';
    }).join(' ');
    const used = {};
    slots.forEach(function (s) { if (s !== null) used[s.id] = true; });
    poolEl.innerHTML = pool.filter(function (p) { return !used[p.id]; }).map(function (p) {
      return '<button class="word-chip" data-wid="' + p.id + '">' + p.w + '</button>';
    }).join('') || '<span class="pool-empty">Все слова разложены — жми «Проверить»!</span>';
    document.getElementById('sentCheck').disabled = slots.some(function (s) { return s === null; });
  }
  poolEl.addEventListener('click', function (ev) {
    const el = ev.target.closest('.word-chip');
    if (!el || state.answered) return;
    const item = pool.find(function (p) { return p.id === Number(el.dataset.wid); });
    const free = slots.indexOf(null);
    if (free >= 0) slots[free] = item;
    repaint();
  });
  slotsEl.addEventListener('click', function (ev) {
    const el = ev.target.closest('.slot');
    if (!el || state.answered) return;
    const i = Number(el.dataset.slot);
    if (slots[i] !== null) slots[i] = null;
    repaint();
  });
  document.getElementById('sentCheck').addEventListener('click', function () {
    if (state.answered) return;
    const built = slots.map(function (s) { return s.w; }).join(' ');
    const ok = built === q.words.join(' ');
    if (!ok) {
      slotsEl.classList.remove('all-ok');
      slotsEl.classList.add('all-no');
      recordWrong(q);
      let fixed = 0;
      slots.forEach(function (s, i) { if (norm(s.w) === norm(q.words[i])) fixed++; });
      showWrongFeedback(q, 'Пока на своих местах слов: ' + fixed + ' из ' + q.words.length + '. ' + (q.hint || 'Перечитай определение в теории и переставь слова.'));
      return;
    }
    slotsEl.classList.remove('all-no');
    slotsEl.classList.add('all-ok');
    finishAnswer(true, built, q.correctText);
  });
  repaint();
}

/* ---------- тип: ПОСЛЕДОВАТЕЛЬНОСТЬ ---------- */
function renderOrdering(q) {
  const box = document.getElementById('orderingBox');
  const pool = shuffle(q.items.map(function (w, i) { return { w: w, id: i }; }));
  const slots = q.items.map(function () { return null; });
  const isTime = !!q.timeline;
  box.innerHTML =
    '<div class="order-slots ' + (isTime ? 'timeline' : '') + '" id="ordSlots">' +
    slots.map(function (_, i) {
      return '<div class="order-slot" data-slot="' + i + '">' +
        '<span class="order-num">' + (isTime ? (i === 0 ? 'раньше ↓' : i === slots.length - 1 ? 'позже ↓' : '↓') : (i + 1) + '.') + '</span>' +
        '<span class="order-body" data-body="' + i + '">&nbsp;</span></div>';
    }).join('') + '</div>' +
    '<div class="word-pool vertical" id="ordPool"></div>' +
    '<div class="center"><button class="big-btn green" id="ordCheck" disabled>✔ Проверить</button></div>';
  const poolEl = box.querySelector('#ordPool');

  function bodyHtml(w) {
    if (isTime) {
      const m = w.split(' — ');
      if (m.length > 1) return '<b class="year-badge">' + m[0] + '</b>' + m.slice(1).join(' — ');
    }
    return w;
  }
  function repaint() {
    slots.forEach(function (s, i) {
      const body = box.querySelector('[data-body="' + i + '"]');
      const slotEl = box.querySelector('[data-slot="' + i + '"]');
      slotEl.classList.remove('row-ok', 'row-no');
      if (s === null) { body.innerHTML = '&nbsp;'; slotEl.classList.remove('filled'); }
      else { body.innerHTML = bodyHtml(s.w); slotEl.classList.add('filled'); }
    });
    const used = {};
    slots.forEach(function (s) { if (s !== null) used[s.id] = true; });
    poolEl.innerHTML = pool.filter(function (p) { return !used[p.id]; }).map(function (p) {
      return '<button class="word-chip wide" data-wid="' + p.id + '">' + bodyHtml(p.w) + '</button>';
    }).join('') || '<span class="pool-empty">Все карточки на месте — жми «Проверить»!</span>';
    document.getElementById('ordCheck').disabled = slots.some(function (s) { return s === null; });
  }
  poolEl.addEventListener('click', function (ev) {
    const el = ev.target.closest('.word-chip');
    if (!el || state.answered) return;
    const item = pool.find(function (p) { return p.id === Number(el.dataset.wid); });
    const free = slots.indexOf(null);
    if (free >= 0) slots[free] = item;
    repaint();
  });
  box.querySelector('#ordSlots').addEventListener('click', function (ev) {
    const el = ev.target.closest('.order-slot');
    if (!el || state.answered) return;
    const i = Number(el.dataset.slot);
    if (slots[i] !== null) slots[i] = null;
    repaint();
  });
  document.getElementById('ordCheck').addEventListener('click', function () {
    if (state.answered) return;
    let ok = true;
    let fixed = 0;
    slots.forEach(function (s, i) {
      const good = s.id === i;
      box.querySelector('[data-slot="' + i + '"]').classList.add(good ? 'row-ok' : 'row-no');
      if (good) fixed++;
      if (!good) ok = false;
    });
    if (!ok) {
      recordWrong(q);
      showWrongFeedback(q, 'На своих местах: ' + fixed + ' из ' + slots.length + '. Зелёная строка — шаг стоит верно, красную надо переставить. ' + (q.hint || ''));
      return;
    }
    finishAnswer(true, '', q.correctText);
  });
  repaint();
}

/* ---------- тип: ВВЕДИ ОТВЕТ ---------- */
function renderInput(q) {
  const box = document.getElementById('inputBox');
  box.innerHTML =
    '<div class="input-row">' +
    '<input id="inputField" class="answer-input" type="text" autocomplete="off" placeholder="Впиши ответ…">' +
    '<button class="big-btn green" id="inputCheck">✔ Проверить</button></div>';
  const field = document.getElementById('inputField');
  document.getElementById('inputCheck').addEventListener('click', function () {
    if (state.answered) return;
    const val = norm(field.value);
    if (!val) { toast('Сначала впиши ответ ✍️'); return; }
    const ok = q.accept.map(norm).indexOf(val) >= 0;
    if (ok) {
      field.disabled = true;
      field.classList.add('inp-ok');
      finishAnswer(true, field.value, q.accept[0]);
    } else {
      field.classList.remove('inp-no');
      void field.offsetWidth;
      field.classList.add('inp-no');
      recordWrong(q);
      showWrongFeedback(q);
      field.focus();
    }
  });
  field.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') document.getElementById('inputCheck').click();
  });
}

/* ============================================================
   ТИП: ПОСТРОЙКА НА НОТНОМ СТАНЕ (гамма / трезвучие / интервал)
   ============================================================ */
function renderStaff(q) {
  const box = document.getElementById('staffBox');
  const accState = { acc: 0 };
  const st = { placed: null, placedArr: null, mid: { off: 2, a: 0 }, top: { off: 4, a: 0 }, sel: 0, solved: false };

  box.innerHTML =
    '<div class="staffwrap" id="sbStaff"></div>' +
    '<div class="ctrl-row" id="sbCtrl"></div>' +
    '<div class="fb-hint"></div>';
  const staffEl = box.querySelector('#sbStaff');
  const ctrlEl = box.querySelector('#sbCtrl');
  const hintEl = box.querySelector('.fb-hint');

  if (q.mode === 'chord') {
    ctrlEl.innerHTML =
      '<div class="selwrap"><span class="ctrl-label">редактируем:</span> ' +
      '<button class="seltab" id="sbSelMid">средняя нота</button> <button class="seltab" id="sbSelTop">верхняя нота</button></div>' +
      '<span class="ctrl-label">знак:</span>' +
      '<button class="accbtn" data-a="0">♮</button><button class="accbtn" data-a="1">♯</button><button class="accbtn" data-a="-1">♭</button>' +
      '<button class="big-btn green" id="sbCheck">✔ Проверить</button><button class="listen-btn" id="sbPlay">🔊</button>';
  } else if (q.mode === 'gamma') {
    ctrlEl.innerHTML =
      '<span class="ctrl-label">знак:</span>' +
      '<button class="accbtn" data-a="0">♮</button><button class="accbtn" data-a="1">♯</button><button class="accbtn" data-a="-1">♭</button>' +
      '<button class="listen-btn" id="sbClear">Очистить</button>' +
      '<button class="big-btn green" id="sbCheck">✔ Проверить</button><button class="listen-btn" id="sbPlay">🔊</button>';
  } else { /* interval */
    ctrlEl.innerHTML =
      '<span class="ctrl-label">знак:</span>' +
      '<button class="accbtn" data-a="0">♮</button><button class="accbtn" data-a="1">♯</button><button class="accbtn" data-a="-1">♭</button>' +
      '<button class="big-btn green" id="sbCheck">✔ Проверить</button><button class="listen-btn" id="sbPlay">🔊</button>';
  }

  /* ожидаемый результат */
  function expected() {
    if (q.mode === 'gamma') return gammaNotes(q.ton, q.vid || 'maj');
    if (q.mode === 'chord') return chordNotes(q.ton, q.root, q.inv || 0);
    return ivTarget(q.bot, q.cs, q.dir || 'up');
  }
  const exp = expected();

  /* сброс построения */
  function resetAll() {
    st.placed = null;
    st.mid = { off: 2, a: 0 };
    st.top = { off: 4, a: 0 };
    st.sel = 0;
    if (q.mode === 'gamma') {
      const TL = TON[q.ton].tonic;
      const arr = [];
      for (let i = 0; i < 8; i++) arr.push(null);
      arr[0] = { l: TL % 7, o: 4 + Math.floor(TL / 7), a: 0 };
      st.placedArr = arr;
    }
    accState.acc = 0;
    draw();
  }

  function setHint(html) { hintEl.innerHTML = html ? '<div class="rb-sum">' + html + '</div>' : ''; }

  function draw() {
    let inner = '';
    if (q.mode === 'gamma') {
      const TL = TON[q.ton].tonic;
      for (let i = 0; i < 8; i++) {
        const x = 70 + i * 56;
        const pl = st.placedArr[i];
        if (pl) {
          inner += noteSvg(pl, x, st.solved ? '#2f855a' : (i === 0 ? '#26221c' : '#7a4b9d'), { num: String(i + 1) });
        } else {
          inner += '<text x="' + x + '" y="' + (BOT + 26) + '" font-size="15" font-weight="800" text-anchor="middle" fill="#b97e12">' + (i + 1) + '</text>';
          let nextIdx = -1;
          for (let k = 0; k < 8; k++) if (st.placedArr[k] === null) { nextIdx = k; break; }
          if (i === nextIdx) inner += '<text x="' + x + '" y="' + (TOP - 16) + '" font-size="22" text-anchor="middle" fill="#7a4b9d">↓</text>';
        }
      }
      staffEl.innerHTML = staffSvg(520, inner, true);
    } else if (q.mode === 'chord') {
      const xs = [162, 170, 178];
      const g = exp[0];
      const num = ROMAN[bassDeg(q.root, q.inv || 0)];
      inner += noteSvg(g, xs[0], '#26221c', { num: num });
      function offNote(base, o) {
        return { l: (base.l + o.off) % 7, o: base.o + Math.floor((base.l + o.off) / 7), a: o.a };
      }
      const mid = st.solved ? exp[1] : offNote(g, st.mid);
      const top = st.solved ? exp[2] : offNote(g, st.top);
      const col = st.solved ? '#2f855a' : '#7a4b9d';
      inner += noteSvg(mid, xs[1], st.sel === 0 && !st.solved ? col : '#b9a3d4', { thin: true });
      inner += noteSvg(top, xs[2], st.sel === 1 && !st.solved ? col : '#b9a3d4', { thin: true });
      if (!st.solved) {
        const ys = [mid, top];
        const sel = ys[st.sel];
        inner += '<circle cx="' + xs[st.sel + 1] + '" cy="' + (yOf(di(sel.l, sel.o)) - 14) + '" r="4" fill="' + col + '"/>';
      }
      staffEl.innerHTML = staffSvg(300, inner, true);
      box.querySelector('#sbSelMid').classList.toggle('active', st.sel === 0);
      box.querySelector('#sbSelTop').classList.toggle('active', st.sel === 1);
    } else { /* interval */
      const num = +q.cs.slice(1);
      const up = (q.dir || 'up') === 'up';
      const bx = up ? 150 : 170;
      inner += noteSvg(q.bot, bx, '#26221c', {});
      const px = up ? (num === 2 ? 208 : 166) : (num === 2 ? 112 : 160);
      if (st.placed) inner += noteSvg(st.placed, px, st.solved ? '#2f855a' : '#7a4b9d', {});
      else if (up) inner += '<text x="' + px + '" y="' + (TOP - 16) + '" font-size="22" text-anchor="middle" fill="#7a4b9d">↓</text>';
      else inner += '<text x="' + px + '" y="' + (BOT + 26) + '" font-size="22" text-anchor="middle" fill="#7a4b9d">↑</text>';
      staffEl.innerHTML = staffSvg(300, inner, true);
    }
    ctrlEl.querySelectorAll('.accbtn').forEach(function (b) {
      b.classList.toggle('active', Number(b.dataset.a) === accState.acc);
    });
  }

  /* клик по стану */
  staffEl.addEventListener('click', function (ev) {
    if (state.answered || st.solved) return;
    const svg = ev.target.closest('svg');
    if (!svg) return;
    const rc = svg.getBoundingClientRect();
    const y = (ev.clientY - rc.top) * (200 / rc.height);
    if (q.mode === 'gamma') {
      const TL = TON[q.ton].tonic;
      const off = Math.max(1, Math.min(7, Math.round((BOT - y) / (S / 2)) - (di(TL, 4) - 30)));
      let nextIdx = -1;
      for (let k = 0; k < 8; k++) if (st.placedArr[k] === null) { nextIdx = k; break; }
      if (nextIdx < 0) return;
      st.placedArr[nextIdx] = { l: (TL + off) % 7, o: 4 + Math.floor((TL + off) / 7), a: accState.acc };
    } else if (q.mode === 'chord') {
      const rel = Math.max(0, Math.min(11, Math.round((BOT - y) / (S / 2))));
      const g = exp[0];
      const stt = st.sel === 0 ? st.mid : st.top;
      const min = st.sel === 0 ? 1 : 2, max = st.sel === 0 ? 7 : 9;
      stt.off = Math.max(min, Math.min(max, rel - (di(g.l, g.o) - 30)));
      stt.a = accState.acc; /* знак применяется к редактируемой ноте */
    } else {
      const up = (q.dir || 'up') === 'up';
      const rel = Math.round((BOT - y) / (S / 2)) - (di(q.bot.l, q.bot.o) - 30);
      if (up) { if (rel < 1 || rel > 12) return; }
      else { if (rel > -1 || rel < -12) return; }
      st.placed = { l: ((q.bot.l + rel) % 7 + 7) % 7, o: q.bot.o + Math.floor((q.bot.l + rel) / 7), a: accState.acc };
    }
    draw();
  });
  ctrlEl.querySelectorAll('.accbtn').forEach(function (b) {
    b.addEventListener('click', function () {
      accState.acc = Number(b.dataset.a);
      draw();
    });
  });
  const selMid = box.querySelector('#sbSelMid');
  if (selMid) {
    selMid.addEventListener('click', function () { st.sel = 0; draw(); });
    box.querySelector('#sbSelTop').addEventListener('click', function () { st.sel = 1; draw(); });
  }
  const clearBtn = box.querySelector('#sbClear');
  if (clearBtn) clearBtn.addEventListener('click', function () {
    const TL = TON[q.ton].tonic;
    const arr = [];
    for (let i = 0; i < 8; i++) arr.push(null);
    arr[0] = { l: TL % 7, o: 4 + Math.floor(TL / 7), a: 0 };
    st.placedArr = arr;
    draw();
  });
  box.querySelector('#sbPlay').addEventListener('click', function () {
    if (q.mode === 'gamma') playNotes(exp, 0.4);
    else if (q.mode === 'chord') playChord(exp);
    else playNotes((q.dir || 'up') === 'up' ? [q.bot, exp] : [exp, q.bot], 0.5);
  });
  box.querySelector('#sbCheck').addEventListener('click', function () {
    if (state.answered || st.solved) return;
    function eq(a, b) { return a.l === b.l && a.o === b.o && a.a === b.a; }
    if (q.mode === 'gamma') {
      for (let i = 0; i < 8; i++) {
        if (!st.placedArr[i]) {
          showWrongFeedback(q, 'Заполни все 8 ступенек: следующая свободная — №' + (i + 1) + '. Кликай по стану — следующая ступенька отмечена ↓.');
          return;
        }
      }
      for (let j = 0; j < 8; j++) {
        const e = exp[j], p = st.placedArr[j];
        if (e.l !== p.l || e.o !== p.o) {
          const why = 'ступенька не та: должна быть ' + nm(e) + ' (' + (ROMAN[j] || 'I') + ')';
          st.placedArr[j] = null; draw();
          recordWrong(q);
          showWrongFeedback(q, '❌ Ступенька №' + (j + 1) + ': ' + why + '. Ошибочная нота убрана — поставь заново.');
          return;
        }
        if (e.a !== p.a) {
          let why = 'знак не тот: нужна нота ' + nm(e);
          if ((q.vid || 'maj') === 'harm' && j === 6) why = 'в гармоническом миноре VII ступень повышается на полутон: нужна ' + nm(e);
          if ((q.vid || 'maj') === 'mel' && j === 5) why = 'в мелодическом миноре вверх повышается VI ступень: нужна ' + nm(e);
          if ((q.vid || 'maj') === 'mel' && j === 6) why = 'в мелодическом миноре вверх повышается и VII ступень: нужна ' + nm(e);
          st.placedArr[j] = null; draw();
          recordWrong(q);
          showWrongFeedback(q, '❌ Ступенька №' + (j + 1) + ': ' + why + '. Ошибочная нота убрана — поставь заново.');
          return;
        }
      }
      st.solved = true;
      draw();
      playNotes(exp, 0.4);
      finishAnswer(true, 'гамма построена', q.correctText || ('Гамма построена верно: ' + exp.map(nm).join('–') + '.'));
    } else if (q.mode === 'chord') {
      function offNote(base, o) {
        return { l: (base.l + o.off) % 7, o: base.o + Math.floor((base.l + o.off) / 7), a: o.a };
      }
      const g = exp[0];
      const mid = offNote(g, st.mid), top = offNote(g, st.top);
      if (!eq(mid, exp[1])) {
        recordWrong(q);
        showWrongFeedback(q, '❌ Средняя нота не та (сейчас ' + nm(mid) + ', нужна ' + nm(exp[1]) + '). Над басом — терция: следующая ступенька через одну. Звуки трезвучия — ступени ' + ROMAN[bassDeg(q.root, q.inv || 0)] + ', ' + ROMAN[(bassDeg(q.root, q.inv || 0) + 2) % 7] + ', ' + ROMAN[(bassDeg(q.root, q.inv || 0) + 4) % 7] + '.');
        return;
      }
      if (!eq(top, exp[2])) {
        recordWrong(q);
        showWrongFeedback(q, '❌ Верхняя нота не та (сейчас ' + nm(top) + ', нужна ' + nm(exp[2]) + '). Над средней — ещё одна терция; от баса верхний звук отстоит на квинту. Средняя — верная!');
        return;
      }
      st.solved = true;
      draw();
      playChord(exp);
      finishAnswer(true, nm(exp[0]) + '–' + nm(exp[1]) + '–' + nm(exp[2]), q.correctText || (nm(exp[0]) + '–' + nm(exp[1]) + '–' + nm(exp[2]) + ' — ' + (q.label || 'аккорд') + '.'));
    } else {
      if (!st.placed) {
        showWrongFeedback(q, (q.dir || 'up') === 'up'
          ? 'Сначала поставь второй звук: кликни по стану выше данной ноты.'
          : 'Сначала поставь нижний звук: кликни по стану ниже данной ноты.');
        return;
      }
      const p = st.placed;
      if (p.l !== exp.l || p.o !== exp.o) {
        st.placed = null; draw();
        recordWrong(q);
        showWrongFeedback(q, '❌ Звук не тот (сейчас ' + nm(p) + ', нужен ' + nm(exp) + '). ' + (q.buildHint || 'Считай ступеньки от данной ноты.') + ' Ошибочная нота убрана — попробуй снова.');
        return;
      }
      if (p.a !== exp.a) {
        st.placed = null; draw();
        recordWrong(q);
        showWrongFeedback(q, '❌ Знак не тот: нужна нота ' + nm(exp) + '. ' + (q.buildHint || ''));
        return;
      }
      st.solved = true;
      draw();
      playNotes((q.dir || 'up') === 'up' ? [q.bot, exp] : [exp, q.bot], 0.5);
      finishAnswer(true, nm(q.bot) + '–' + nm(exp) + ' — ' + q.cs, q.correctText || (nm(q.bot) + '–' + nm(exp) + ' — это ' + q.cs + ' (' + IVNAME[+q.cs.slice(1)] + ').'));
    }
  });

  resetAll();
}

/* ============================================================
   ТИП: ВЫБОР РИТМИЧЕСКОЙ КАРТОЧКИ (собери такт / флажки→рёбра)
   options: [{groups:[...], flags?:число}] — флажки = вокальная запись
   ============================================================ */
function renderRPick(q) {
  const box = document.getElementById('pickBox');
  const order = shuffle(q.options.map(function (o, i) { return { o: o, i: i }; }));
  order.forEach(function (it) {
    const b = document.createElement('button');
    b.className = 'optcard';
    b.dataset.oi = it.i; /* исходный индекс варианта (для тестов и повторений) */
    b.innerHTML = it.o.flags ? vocGroupsSvg(it.o.groups, 180) : rhythmSvg([it.o.groups], 170, true);
    b.addEventListener('click', function () {
      if (state.answered) return;
      const ok = (q.ans instanceof Array) ? (q.ans.indexOf(it.i) >= 0) : (it.i === q.ans);
      if (ok) {
        box.querySelectorAll('.optcard').forEach(function (c) { c.disabled = true; });
        b.classList.add('ok');
        playRhythmMes([it.o.groups]);
        finishAnswer(true, '', q.correctText);
      } else {
        b.classList.add('no');
        recordWrong(q);
        showWrongFeedback(q);
      }
    });
    box.appendChild(b);
  });
}

/* ============================================================
   ТИП: ЗАЧЕРКНИ ЛИШНИЕ ДЛИТЕЛЬНОСТИ
   q = {type:'rcross', size:'2/4', notes:[{k:'q'},...], ...}
   ============================================================ */
function renderRCross(q) {
  const box = document.getElementById('crossBox');
  const crossed = {};
  const W = 360;
  function sum() {
    let s = 0;
    for (let j = 0; j < q.notes.length; j++) if (!crossed[j]) s += DUR[q.notes[j].k];
    return s;
  }
  function draw() {
    const y = syOf(34);
    let s = '<div class="staffwrap"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' 200" style="width:100%;max-width:' + W + 'px;display:block">';
    s += staffLines(4, W - 4) + clefSvg() + '<text x="' + (W - 70) + '" y="40" font-size="24" font-weight="700" fill="#7a4b9d">' + q.size + '</text>';
    let x = 60;
    for (let i = 0; i < q.notes.length; i++) {
      const k = q.notes[i].k;
      const cr = !!crossed[i];
      const col = cr ? '#b04a4a' : '#26221e';
      s += '<g data-ni="' + i + '" style="cursor:pointer">';
      s += durSvg(k, x, col, y);
      if (cr) s += '<line x1="' + (x - 16) + '" y1="' + (y - 30) + '" x2="' + (x + 16) + '" y2="' + (y + 8) + '" stroke="#c43d3d" stroke-width="3"/>';
      s += '</g>';
      x += 42;
    }
    s += barLine(W - 14) + '</svg></div>';
    box.innerHTML = s +
      '<div class="rb-sum">Осталось в такте: ' + fracNum(sum()) + ' (нужно ' + fracNum(SIZES[q.size]) + ')</div>' +
      '<div class="ctrl-row"><button class="listen-btn" id="rcReset">Вернуть всё</button>' +
      '<button class="big-btn green" id="rcCheck">✔ Проверить</button>' +
      '<button class="listen-btn" id="rcPlay">🔊 Послушать</button></div>';
    box.querySelector('#rcReset').addEventListener('click', function () {
      for (const k in crossed) delete crossed[k];
      draw();
    });
    box.querySelector('#rcPlay').addEventListener('click', function () {
      playRhythmKinds(q.notes.filter(function (n, i) { return !crossed[i]; }).map(function (n) { return n.k; }));
    });
    box.querySelectorAll('[data-ni]').forEach(function (g) {
      g.addEventListener('click', function () {
        if (state.answered) return;
        const i = Number(g.dataset.ni);
        if (crossed[i]) delete crossed[i]; else crossed[i] = true;
        draw();
      });
    });
    box.querySelector('#rcCheck').addEventListener('click', function () {
      if (state.answered) return;
      if (Math.abs(sum() - SIZES[q.size]) < 0.01) {
        playRhythmKinds(q.notes.filter(function (n, i) { return !crossed[i]; }).map(function (n) { return n.k; }));
        finishAnswer(true, fracNum(sum()), q.correctText);
      } else {
        recordWrong(q);
        showWrongFeedback(q, '❌ В такте сейчас ' + fracNum(sum()) + ' вместо ' + fracNum(SIZES[q.size]) + '. Зачеркни ровно лишние длительности!');
      }
    });
  }
  draw();
}

/* ============================================================
   ТИП: СОБЕРИ РИТМ ИЗ ПАЛИТРЫ (ритм к стиху / досочини партитуру)
   режимы:
   - single: палитра отдельных длительностей, built = массив видов нот
     q = {poem, size, syl, palette:['q','qd','e','s']}
   - groups: палитра ритмических групп, built = массив групп
     q = {size, given:[группа], palette:[{id,lab,groups}]}
   ============================================================ */
function renderRBuild(q) {
  const box = document.getElementById('buildBox');
  const st = { built: q.single ? [] : [] };
  const need = SIZES[q.size];

  function palHtml() {
    let h = '<div class="rb-pal">';
    if (q.single) {
      q.palette.forEach(function (k) {
        h += '<button class="rb-chip" data-k="' + k + '"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 64" width="30" height="44">' +
          rNoteSvg(k, 20, 44, '#26221e') + '</svg>' + DURLAB[k] + '</button>';
      });
    } else {
      q.palette.forEach(function (p, i) {
        h += '<button class="rb-chip" data-pi="' + i + '">' + rhythmSvg([p.groups], 96, true) + p.lab + '</button>';
      });
    }
    return h + '</div>';
  }
  function builtSum() {
    if (q.single) { let s = 0; st.built.forEach(function (k) { s += DUR[k]; }); return s; }
    return groupsDurSum(st.built);
  }
  function builtMes() {
    if (q.single) {
      if (!st.built.length) return null;
      const W = Math.max(200, 40 + 44 * st.built.length + 30);
      let inner = '';
      for (let j = 0; j < st.built.length; j++) {
        inner += '<g data-ni="' + j + '" style="cursor:pointer">' + rNoteSvg(st.built[j], 40 + j * 44, 104, '#26221e') + '</g>';
      }
      let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' 150" style="width:100%;max-width:' + W + 'px;display:block">';
      s += '<line x1="4" y1="44" x2="' + (W - 4) + '" y2="44" stroke="#40382e" stroke-width="1.2"/>';
      s += '<line x1="4" y1="104" x2="' + (W - 4) + '" y2="104" stroke="#40382e" stroke-width="1.2"/>';
      s += '<line x1="4" y1="164" x2="' + (W - 4) + '" y2="164" stroke="#40382e" stroke-width="1.2"/>';
      s += '<line x1="' + (W - 8) + '" y1="44" x2="' + (W - 8) + '" y2="164" stroke="#40382e" stroke-width="2.4"/>';
      s += inner + '</svg>';
      return s;
    }
    const mes = st.built.length ? [q.given, st.built] : [q.given];
    return rhythmSvg(mes, st.built.length ? 620 : 340);
  }
  function draw() {
    const svg = builtMes();
    box.innerHTML =
      (q.poem ? '<div class="poem-line">«' + q.poem + '» — размер ' + q.size + '</div>' : '<div class="rb-sum">размер ' + q.size + (q.given ? ' · первый такт дан — второй такт твой' : '') + '</div>') +
      '<div class="staffwrap">' + (svg || '<div class="rb-sum">такт пустой — собери ритм из палитры ниже</div>') + '</div>' +
      '<div class="rb-sum" id="rbInfo"></div>' +
      palHtml() +
      '<div class="ctrl-row">' +
      '<button class="listen-btn" id="rbPlay">🔊 Послушать</button>' +
      '<button class="listen-btn" id="rbClear">Очистить</button>' +
      '<button class="big-btn green" id="rbCheck">✔ Проверить</button></div>';
    const info = box.querySelector('#rbInfo');
    const s = builtSum();
    if (q.single) info.textContent = 'звуков: ' + st.built.length + (q.syl ? ' (слогов: ' + q.syl + ')' : '') + ' · заполнено: ' + fracNum(s) + ' из ' + fracNum(need) + ' долей';
    else info.textContent = 'Во втором такте: ' + fracNum(s) + ' из ' + fracNum(need);
    box.querySelectorAll('.rb-chip').forEach(function (b) {
      b.addEventListener('click', function () {
        if (state.answered) return;
        if (q.single) st.built.push(b.dataset.k);
        else {
          const p = q.palette[Number(b.dataset.pi)];
          st.built = st.built.concat(p.groups);
        }
        draw();
      });
    });
    box.querySelectorAll('[data-ni]').forEach(function (g) {
      g.addEventListener('click', function () {
        if (state.answered) return;
        const i = Number(g.dataset.ni);
        st.built.splice(i, 1);
        draw();
      });
    });
    box.querySelector('#rbPlay').addEventListener('click', function () {
      if (q.single) playRhythmKinds(st.built);
      else if (st.built.length) playRhythmMes([q.given, st.built]);
    });
    box.querySelector('#rbClear').addEventListener('click', function () {
      if (state.answered) return;
      st.built = [];
      draw();
    });
    box.querySelector('#rbCheck').addEventListener('click', function () {
      if (state.answered) return;
      if (!st.built.length) {
        showWrongFeedback(q, 'Такт пустой: собери ритм из палитры.');
        return;
      }
      if (q.single && q.syl && st.built.length !== q.syl) {
        recordWrong(q);
        showWrongFeedback(q, '❌ Звуков ' + st.built.length + ', а слогов ' + q.syl + '. Один слог — один звук. Прохлопай строчку ещё раз и добавь/убери ноты.');
        return;
      }
      if (Math.abs(builtSum() - need) > 0.01) {
        recordWrong(q);
        showWrongFeedback(q, '❌ В такте ' + fracNum(builtSum()) + ' вместо ' + fracNum(need) + '. Такт ' + q.size + ' должен заполниться ровно. ' + (q.buildHint || '') + ' Лишнее можно убрать кликом по ноте или кнопкой «Очистить».');
        return;
      }
      if (q.single) playRhythmKinds(st.built);
      else playRhythmMes([q.given, st.built]);
      finishAnswer(true, fracNum(builtSum()), q.correctText);
    });
  }
  draw();
}

/* ============================================================
   ТИП: СОЧИНЕНИЕ МЕЛОДИИ (допой ответ / своя пьеса)
   q = {type:'compose', sub:'answer'|'free', mode:'C'|'G'|'Am',
        given:[ноты вопроса], len:8, text, explain}
   ============================================================ */
function renderCompose(q) {
  const box = document.getElementById('composeBox');
  const st = { notes: [], acc: 0, selMode: 0, done: false };
  const MODES = [
    { key: 'C', lab: 'До мажор' },
    { key: 'Am', lab: 'ля минор' }
  ];
  const modes = (q.sub === 'answer') ? [{ key: q.mode, lab: TON[q.mode].lab }] : MODES;

  box.innerHTML =
    (q.sub === 'answer'
      ? '<div class="staffwrap" id="cpGiven"></div>' +
        '<div class="center"><button class="listen-btn" id="cpQPlay">🔊 Вопрос</button></div>'
      : '<div class="rb-pal" id="cpMode"></div>') +
    '<div class="staffwrap" id="cpStaff"></div>' +
    '<div class="ctrl-row">' +
    '<span class="ctrl-label">знак:</span>' +
    '<button class="accbtn" data-a="0">♮</button><button class="accbtn" data-a="1">♯</button><button class="accbtn" data-a="-1">♭</button>' +
    '<button class="listen-btn" id="cpUndo">↩ Убрать последнюю</button>' +
    '<button class="listen-btn" id="cpClear">Очистить</button>' +
    '<button class="listen-btn" id="cpPlay">🔊 Послушать</button>' +
    '<button class="big-btn green" id="cpCheck">✔ Проверить</button></div>' +
    '<div class="checklist" id="cpList"></div>';
  const staffEl = box.querySelector('#cpStaff');

  function tonicOf(key) { return TON[key].tonic; }
  function noteInMode(key, n) {
    if (key === 'G') return (n.a === 0 && n.l !== 3) || (n.l === 3 && n.a === 1);
    return n.a === 0; /* C и Am: только «белые» клавиши */
  }
  function draw() {
    if (q.sub === 'answer') {
      const it = q;
      let inner = '';
      for (let i = 0; i < it.given.length; i++) inner += noteSvg(it.given[i], 60 + i * 52, '#26221c', {});
      box.querySelector('#cpGiven').innerHTML = staffSvg(520, inner, false);
    } else {
      let ch = '';
      modes.forEach(function (m, i) {
        ch += '<button class="rb-chip' + (i === st.selMode ? ' active' : '') + '" data-mode="' + i + '" style="' + (i === st.selMode ? 'background:#7a4b9d;color:#fff;border-color:#7a4b9d' : '') + '">' + m.lab + '</button>';
      });
      box.querySelector('#cpMode').innerHTML = ch;
      box.querySelectorAll('[data-mode]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (state.answered) return;
          st.selMode = Number(b.dataset.mode);
          st.notes = [];
          draw();
        });
      });
    }
    const len = q.len || 8;
    let inner2 = '';
    for (let j = 0; j < st.notes.length; j++) {
      inner2 += noteSvg(st.notes[j], 60 + j * 52, j === st.notes.length - 1 ? '#5e3a7d' : '#7a4b9d', { num: String(j + 1) });
    }
    if (st.notes.length < len) inner2 += '<text x="' + (60 + st.notes.length * 52) + '" y="' + (TOP - 16) + '" font-size="22" text-anchor="middle" fill="#7a4b9d">↓</text>';
    staffEl.innerHTML = staffSvg(520, inner2, true);
    box.querySelectorAll('.accbtn').forEach(function (b) {
      b.classList.toggle('active', Number(b.dataset.a) === st.acc);
    });
  }
  staffEl.addEventListener('click', function (ev) {
    if (state.answered || st.done) return;
    const svg = ev.target.closest('svg');
    if (!svg) return;
    const rc = svg.getBoundingClientRect();
    const y = (ev.clientY - rc.top) * (200 / rc.height);
    const d = Math.round(30 + (BOT - y) / (S / 2));
    if (d < 25 || d > 44) return;
    st.notes.push({ l: ((d % 7) + 7) % 7, o: Math.floor(d / 7), a: st.acc });
    draw();
  });
  box.querySelectorAll('.accbtn').forEach(function (b) {
    b.addEventListener('click', function () { st.acc = Number(b.dataset.a); draw(); });
  });
  box.querySelector('#cpUndo').addEventListener('click', function () { if (!state.answered && !st.done) { st.notes.pop(); draw(); } });
  box.querySelector('#cpClear').addEventListener('click', function () { if (!state.answered && !st.done) { st.notes = []; draw(); } });
  box.querySelector('#cpPlay').addEventListener('click', function () { playNotes(st.notes, 0.4); });
  const qPlay = box.querySelector('#cpQPlay');
  if (qPlay) qPlay.addEventListener('click', function () { playNotes(q.given, 0.4); });

  box.querySelector('#cpCheck').addEventListener('click', function () {
    if (state.answered || st.done) return;
    const key = modes[st.selMode].key;
    const len = q.len || 8;
    const ans = st.notes;
    const okCount = ans.length === len;
    let badNote = null;
    for (let i = 0; i < ans.length; i++) {
      if (!noteInMode(key, ans[i])) { badNote = ans[i]; break; }
    }
    const okTonic = ans.length === len && ans[len - 1].l === tonicOf(key) && ans[len - 1].a === 0;
    if (q.sub === 'answer') {
      if (!okCount) {
        showWrongFeedback(q, 'В ответе должно быть ' + len + ' нот (как в вопросе). Сейчас: ' + ans.length + '. Кликай по нижнему стану.');
        return;
      }
      if (badNote) {
        recordWrong(q);
        showWrongFeedback(q, '❌ Нота ' + nm(badNote) + ' не звучит в ' + modes[st.selMode].lab + ' — все звуки мелодии должны быть из гаммы' + (key === 'G' ? ' (в Соль мажоре ФА — только ♯)' : ' (только «белые» клавиши)') + '.');
        return;
      }
      if (!okTonic) {
        recordWrong(q);
        showWrongFeedback(q, '❌ Последняя нота — ' + nm(ans[ans.length - 1]) + ', а нужно закончить на тонике (' + L[tonicOf(key)] + '). ' + (q.tonicHint || 'Ответ заканчивается на тонике — тогда звучит «вот и всё!».'));
        return;
      }
      st.done = true;
      playNotes(q.given.concat(ans), 0.4);
      finishAnswer(true, nm(ans[len - 1]), q.correctText);
    } else {
      const checks = [
        { t: len + ' звуков в мелодии', ok: okCount },
        { t: 'все звуки из лада (' + modes[st.selMode].lab + ')', ok: !badNote },
        { t: 'заканчивается тоникой (' + L[tonicOf(key)] + ')', ok: okTonic }
      ];
      box.querySelector('#cpList').innerHTML = checks.map(function (c) {
        return '<div>' + (c.ok ? '✅' : '⚠️') + ' ' + c.t + '</div>';
      }).join('');
      if (okCount && !badNote && okTonic) {
        st.done = true;
        playNotes(ans, 0.45);
        finishAnswer(true, nm(ans[len - 1]), q.correctText);
      } else {
        const msgs = [];
        if (!okCount) msgs.push('нужно ровно ' + len + ' нот (сейчас ' + ans.length + ')');
        if (badNote) msgs.push('нота ' + nm(badNote) + ' не из лада — в ' + (key === 'G' ? 'Соль мажоре ФА только с ♯' : modes[st.selMode].lab + ' только «белые» ноты'));
        if (!okTonic) msgs.push('последняя нота должна быть тоникой' + (ans.length ? ' (сейчас ' + nm(ans[ans.length - 1]) + ', нужна ' + L[tonicOf(key)] + ')' : ''));
        recordWrong(q);
        showWrongFeedback(q, '❌ Пока не всё в порядке: ' + msgs.join('; ') + '. Правь — и проверяй снова!');
      }
    }
  });
  draw();
}

/* ---------- ответы: контракт движка ---------- */
function finishAnswer(ok, chosenText, correctText) {
  if (state.answered) return;
  state.answered = true;
  const q = state.questions[state.qi];
  /* в зачёт идёт первая попытка: если ошибались — результат уже записан */
  if (!state.qRecorded) {
    state.qRecorded = true;
    state.results.push({ text: q.text, ok: true, correctText: correctText, explain: q.explain });
    state.score++;
  }
  showFeedback(ok, chosenText, correctText, q.explain, q.term);
}

/* первый неверный ответ фиксируем (попадёт в разбор ошибок), но вопрос не закрываем */
function recordWrong(q) {
  state.qWrong = true;
  if (!state.qRecorded) {
    state.qRecorded = true;
    let ct = q.correctText || '';
    if (!ct && q.type === 'choice' && q.options) ct = q.options[q.correct];
    state.results.push({ text: q.text, ok: false, correctText: ct, explain: q.explain });
  }
}

/* направление мысли без раскрытия ответа */
function showWrongFeedback(q, extra) {
  const fb = document.getElementById('feedback');
  const hint = q.hint || extra || 'Перечитай страницы теории этой темы — там есть всё, что нужно для ответа.';
  fb.innerHTML =
    '<div class="verdict no">🤔 Не то — но это не конец! Поправь ответ и проверь снова.</div>' +
    '<div class="explain">' + termify(extra || hint) + '</div>' +
    (q.term ? termChip(q.term) : '');
  bindTermLinks(fb);
  const chip = fb.querySelector('.term-chip');
  if (chip) chip.addEventListener('click', function () { openGlossary(q.term); });
  fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function showFeedback(ok, chosenText, correctText, explain, termId) {
  const fb = document.getElementById('feedback');
  const last = state.qi === state.questions.length - 1;
  fb.innerHTML =
    '<div class="verdict ok">' + (state.qWrong ? '🎉 Верно — дошёл сам! (не с первой попытки: в зачёт идёт первая)' : '🎉 Верно!') + '</div>' +
    '<div class="explain">' + termify(explain) + '</div>' +
    '<div class="center"><button class="big-btn green" id="nextQ">' + (last ? '🏁 К результатам' : 'Далее →') + '</button></div>';
  bindTermLinks(fb);
  document.getElementById('nextQ').addEventListener('click', function () {
    if (last) showResult();
    else { state.qi++; renderQuestion(); }
  });
  fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* ============================================================
   ЭКРАН: РЕЗУЛЬТАТЫ (+ открытие следующей темы)
   ============================================================ */
function showResult() {
  state.view = 'result';
  const total = state.questions.length;
  const pct = Math.round(state.score / total * 100);
  const res = markDone(state.currentTopicId, pct);
  let face, word;
  if (pct >= 90) { face = '🏆'; word = 'Отлично! Ты отлично знаешь тему!'; }
  else if (pct >= 70) { face = '👍'; word = 'Хорошо! Ещё чуть-чуть — и будет отлично.'; }
  else if (pct >= 50) { face = '🙂'; word = 'Неплохо! Полистай страницы урока и попробуй снова.'; }
  else { face = '📚'; word = 'Полистай страницы урока, загляни в словарь и пройди упражнения ещё раз.'; }
  let html = '<div class="result-card">' +
    '<div class="result-face">' + face + '</div>' +
    '<div class="result-score">Правильных ответов: ' + state.score + ' из ' + total + ' (' + pct + '%)</div>' +
    '<div class="result-word">' + word + '</div>' +
    (res.first ? '<div class="result-unlock">🎉 Следующая тема открыта!</div>' : (res.passed ? '' : '<div class="result-unlock" style="background:#fff4e0;color:#8a5800">🔒 Для перехода дальше нужно набрать не меньше ' + PASS_PCT + '% — пройди ещё раз!</div>')) +
    '</div>';
  const wrong = state.results.filter(function (r) { return !r.ok; });
  if (wrong.length) {
    html += '<h2 class="result-h">Разбор ошибок</h2>';
    wrong.forEach(function (r) {
      html += '<div class="mistake"><div class="mistake-q">' + r.text + '</div>' +
        '<div class="mistake-a">' + (r.correctText ? '✅ Правильный ответ: <b>' + r.correctText + '</b>' : '❌ Ответили неверно с первой попытки') + '</div>' +
        '<div class="mistake-e">' + termify(r.explain) + '</div></div>';
    });
  }
  html += '<div class="center row-btns">' +
    '<button class="big-btn green" id="againBtn">🔁 Пройти заново</button>' +
    '<button class="big-btn" id="browseBtn">📖 Полистать страницы</button>' +
    '<button class="big-btn" id="homeBtn">🗺 На тропу уроков</button></div>';
  app.innerHTML = html;
  bindTermLinks(app);
  document.getElementById('againBtn').addEventListener('click', startTest);
  document.getElementById('browseBtn').addEventListener('click', function () { state.page = 0; showPage(); });
  document.getElementById('homeBtn').addEventListener('click', renderCourse);
  window.scrollTo(0, 0);
}

/* ============================================================
   СЛОВАРЬ (модальное окно, доступно с любого экрана)
   ============================================================ */
const modal = document.getElementById('glossaryModal');

function openGlossary(termId) {
  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  renderGlossary(termId);
}
function closeGlossary() {
  modal.classList.add('hidden');
  document.body.style.overflow = '';
}

function renderGlossary(highlightId) {
  const search = document.getElementById('glossSearch');
  if (highlightId) search.value = '';
  const q = norm(search.value || '').trim();
  const list = document.getElementById('glossList');
  const items = GLOSSARY.slice().sort(function (a, b) { return a.term.localeCompare(b.term, 'ru'); }).filter(function (g) {
    return !q || norm(g.term).includes(q) || norm(g.def).includes(q);
  });
  list.innerHTML = items.map(function (g) {
    return '<div class="gloss-item' + (g.id === highlightId ? ' gloss-active' : '') + '" id="gl-' + g.id + '">' +
      '<div class="gloss-term">' + g.icon + ' ' + g.term + '</div>' +
      '<div class="gloss-def">' + g.def + '</div></div>';
  }).join('') || '<div class="gloss-empty">Ничего не нашлось. Попробуй другое слово.</div>';
  const elx = document.getElementById('gl-' + highlightId);
  if (elx) elx.scrollIntoView({ block: 'center' });
}

btnGlossary.addEventListener('click', function () { openGlossary(); });
document.getElementById('glossClose').addEventListener('click', closeGlossary);
document.getElementById('glossSearch').addEventListener('input', function () { renderGlossary(); });
modal.addEventListener('click', function (ev) { if (ev.target === modal) closeGlossary(); });
document.addEventListener('keydown', function (ev) {
  if (ev.key === 'Escape') {
    closeGlossary();
    const pop = document.querySelector('.topic-pop');
    if (pop) pop.remove();
  }
  if (state.view === 'browse' && document.getElementById('glossaryModal').classList.contains('hidden')) {
    if (ev.key === 'ArrowLeft') document.getElementById('prevPage').click();
    if (ev.key === 'ArrowRight') document.getElementById('nextPage').click();
  }
});

/* ---------- режим учителя: окно входа ---------- */
const btnTeacher = document.getElementById('btnTeacher');
const TEACHER_PASSWORD = 'magratea';

function showTeacherModal() {
  const old = document.querySelector('.topic-pop');
  if (old) old.remove();
  const card = document.createElement('div');
  card.className = 'topic-pop';
  const on = isTeacher();
  card.innerHTML =
    '<div class="topic-pop-card">' +
    '<button class="pop-close" id="tClose">✕</button>' +
    '<div class="pop-icon">🎓</div>' +
    '<div class="pop-title">Режим учителя</div>' +
    (on
      ? '<div class="pop-best">Включён: все темы открыты, можно листать уроки в любом порядке без упражнений.</div>' +
        '<div class="pop-btns"><button class="big-btn" id="tOff">Выключить</button></div>'
      : '<div class="pop-best">Введите пароль, чтобы открыть все темы для свободного просмотра.</div>' +
        '<div class="pop-btns">' +
        '<input id="tPass" class="answer-input" type="password" placeholder="Пароль…" autocomplete="off">' +
        '<button class="big-btn green" id="tOk">Войти</button></div>'
    ) +
    '</div>';
  document.body.appendChild(card);
  card.addEventListener('click', function (ev) { if (ev.target === card) card.remove(); });
  document.getElementById('tClose').addEventListener('click', function () { card.remove(); });
  const input = document.getElementById('tPass');
  if (input) {
    const tryPass = function () {
      if (norm(input.value) === TEACHER_PASSWORD) {
        setTeacher(true);
        card.remove();
        toast('🎓 Режим учителя включён — все темы открыты!');
        renderCourse();
      } else {
        toast('Неверный пароль 🤔');
        input.value = '';
        input.focus();
      }
    };
    document.getElementById('tOk').addEventListener('click', tryPass);
    input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') tryPass(); });
    setTimeout(function () { input.focus(); }, 60);
  }
  const off = document.getElementById('tOff');
  if (off) off.addEventListener('click', function () {
    setTeacher(false);
    card.remove();
    toast('Режим учителя выключен');
    renderCourse();
  });
}
btnTeacher.addEventListener('click', showTeacherModal);

btnHome.addEventListener('click', renderCourse);

/* кнопка «на главную сайта» */
(function () {
  const a = document.createElement('a');
  a.href = '../index.html';
  a.className = 'home-float';
  a.title = 'На главную страницу сайта';
  a.setAttribute('aria-label', 'На главную');
  a.textContent = '🏠';
  document.body.appendChild(a);
})();

/* старт: карта курса */
renderCourse();
