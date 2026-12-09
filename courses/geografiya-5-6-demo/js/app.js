'use strict';
/* ============================================================
   ГЕОГРАФИЯ 5–6. ЛОГИКА ПРИЛОЖЕНИЯ
   Тропа курса (принцип Дуолинго) + новые типы заданий
   ============================================================ */

const app = document.getElementById('app');

/* Демо-режим v2: window.DEMO_MODE=true и window.DEMO_FREE_TOPICS ставятся в демо-копии.
   Не-free уроки ведут на платный курс; прогресс — общий с платной версией. */
const DEMO = !!window.DEMO_MODE;
const PAY_URL = window.DEMO_PAY_URL || "../";
const FREE_TOPICS = window.DEMO_FREE_TOPICS || [];
const topTitle = document.getElementById('topTitle');
const btnHome = document.getElementById('btnHome');
const btnGlossary = document.getElementById('btnGlossary');

const state = { view: 'home', topic: null, page: 0, questions: [], qi: 0, score: 0, results: [], answered: false, qRecorded: false, qWrong: false, currentTopicId: null };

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
   { done: { topicId: true }, stars: { topicId: 1..3 }, best: { topicId: % } } */
function progLoad() {
  try { return JSON.parse(localStorage.getItem('geo56v2-progress') || '{}'); }
  catch (e) { return {}; }
}
function progSave(p) {
  try { localStorage.setItem('geo56v2-progress', JSON.stringify(p)); } catch (e) {}
}
function markDone(topicId, pct) {
  const p = progLoad();
  p.done = p.done || {}; p.best = p.best || {};
  const first = !p.done[topicId];
  p.done[topicId] = true;
  if (!p.best[topicId] || p.best[topicId] < pct) p.best[topicId] = pct;
  progSave(p);
  return { first: first };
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
    t.questions.forEach(function (q) {
      q._topicShort = t.short;
      /* v2: «верно/неверно» — это выбор из двух вариантов */
      if (q.type === 'tf') {
        q.type = 'choice';
        q.options = ['Верно', 'Неверно'];
        q.correct = q.ans ? 0 : 1;
      }
      if (q.type === 'timeline') {
        q.type = 'ordering';
        q.timeline = true;
      }
    });
  });
})();

function contentNodes() { return NODES.filter(function (n) { return n.kind === 'topic' && n.topic; }); }
function currentTopicNode() {
  const p = progLoad();
  const done = p.done || {};
  return contentNodes().find(function (n) { return !done[n.topicId]; }) || null;
}
function nodeState(n) {
  const p0 = progLoad();
  if (DEMO && FREE_TOPICS.indexOf(n.topicId) < 0) {
    return (p0.done || {})[n.topicId] ? 'done' : 'pay';   // демо: платные узлы видны всегда
  }
  if ((p0.done || {})[n.topicId]) return 'done';
  if (n.kind !== 'topic' || !n.topic) return 'soon';      // «скоро»: не блокирует тропу
  if (isTeacher()) return 'open';                         // учитель: всё открыто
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
   ЭКРАН: КАРТА КУРСА (змейка кружков, как в «Test your grammar»)
   ============================================================ */
function renderCourse() {
  state.view = 'home';
  state.topic = null;
  setHeader('География 5–6. Тропа уроков', false);
  const compact = window.innerHeight <= 520;
  const wrapW = Math.min(app.clientWidth || 900, 900);
  const cols = wrapW >= 760 ? 10 : wrapW >= 560 ? 7 : 4;
  const rowH = compact ? 64 : 78;
  const colW = 100 / cols;                                  // в % ширины
  const nodes = NODES;
  const rows = Math.ceil(nodes.length / cols);
  const H = rows * rowH + 20;
  let doneCount = topicsDoneCount();
  let total = contentNodes().length;
  if (DEMO) {
    total = contentNodes().filter(function (n) { return FREE_TOPICS.indexOf(n.topicId) >= 0; }).length;
    const p0 = progLoad();
    doneCount = contentNodes().filter(function (n) { return FREE_TOPICS.indexOf(n.topicId) >= 0 && (p0.done || {})[n.topicId]; }).length;
  }

  const pts = [];
  let items = '';
  nodes.forEach(function (n, i) {
    const row = Math.floor(i / cols);
    const pos = i % cols;
    const col = (row % 2 === 0) ? pos : (cols - 1 - pos);   // змейка
    const x = col * colW + colW / 2;
    const y = 10 + row * rowH + rowH / 2;
    pts.push([x, y]);
    const st = nodeState(n);
    const inner = (st === 'pay') ? '<span class="node-icon">💳</span>'
      : (n.kind === 'topic' || n.kind === 'soon')
      ? (n.badge ? '<span class="node-icon">' + n.badge + '</span>' : '<span class="node-num">' + n.num + '</span>')
      : '<span class="node-icon">' + (n.kind === 'praktikum' ? '🎒' : n.kind === 'kontur' ? '🗺️' : '📓') + '</span>';
    items += '<button class="circle node-' + st + '" style="left:' + x + '%;top:' + y + 'px" data-node="' + n.id + '" title="' +
      (n.kind === 'topic' ? '§' + n.num + '. ' + n.title : n.title) + '">' + inner + '</button>';
  });

  const d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' ');
  let html = '<div class="course-head">' +
    '<div class="course-title">🌍 Тропа уроков географии</div>' +
    '<div class="course-sub">Пройдено: <b>' + doneCount + '</b> из ' + total + (DEMO ? ' бесплатных' : '') + '</div>' +
    (DEMO ? '<div class="demo-banner">🆓 Бесплатная демо-версия: открыт первый параграф и урок-игра «Один день плавания Магеллана». Полный курс — <b>55 параграфов</b>. <a href="' + PAY_URL + '">Открыть полный курс →</a></div>' : '') +
    (isTeacher() ? '<div class="course-legend" style="color:#2f855a;font-weight:700">🎓 Режим учителя: все параграфы открыты для свободного просмотра</div>' : '') +
    '<div class="course-legend">🟢 сдан · 🔵 открыт · 💳 по коду · ⚪ пока закрыт. Коснись кружка, чтобы начать.</div>' +
    '</div>' +
    '<div class="trail" style="height:' + H + 'px">' +
    '<svg class="trail-svg" viewBox="0 0 100 ' + H + '" preserveAspectRatio="none">' +
    '<path d="' + d + '" fill="none" stroke="#9dc3e6" stroke-width="0.5" stroke-dasharray="0.8 2.2"/></svg>' +
    items + '</div>' +
    '<div class="footer-note">Финиш — за тобой! 🏁</div>';
  app.innerHTML = html;
  app.querySelectorAll('.circle').forEach(function (el) {
    el.addEventListener('click', function () { nodeClick(el.dataset.node); });
  });
  window.scrollTo(0, 0);
}

function nodeClick(id) {
  const n = NODES.find(function (x) { return x.id === id; });
  if (!n) return;
  if (DEMO && FREE_TOPICS.indexOf(n.topicId) < 0) {
    location.href = PAY_URL;                              // платные узлы демо -> замок курса
    return;
  }
  if (n.kind !== 'topic') {
    toast(n.kind === 'kontur' ? '🗺️ Материалы контурной карты скоро появятся — пришли фото, и я их добавлю!' :
      n.kind === 'praktikum' ? '🎒 Материалы практической работы скоро появятся!' :
      n.kind === 'review' ? '📓 Этот узел повторения появится вместе с новыми параграфами.' :
      '📘 Материалы этого параграфа скоро появятся — пришли фото страниц!');
    return;
  }
  if (!n.topic) {
    toast('📘 Материалы этого параграфа скоро появятся!');
    return;
  }
  const st = nodeState(n);
  if (st === 'lock' && !isTeacher()) { toast('🔒 Сначала сдай предыдущий параграф!'); return; }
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
    '<div class="pop-section">' + n.sectionIcon + ' ' + n.sectionTitle + (n.num ? ' · §' + n.num : '') + '</div>' +
    '<div class="pop-title">' + t.title + '</div>' +
    (best !== undefined
      ? '<div class="pop-best">Лучший результат: ' + best + '%</div>'
      : '<div class="pop-best">Ещё не пройден</div>') +
    '<div class="pop-btns">' +
    '<button class="big-btn" id="popBrowse">📖 Листать</button>' +
    '<button class="big-btn green" id="popTest">✅ Тест</button>' +
    '</div></div>';
  document.body.appendChild(card);
  card.addEventListener('click', function (ev) { if (ev.target === card) card.remove(); });
  document.getElementById('popClose').addEventListener('click', function () { card.remove(); });
  document.getElementById('popBrowse').addEventListener('click', function () { card.remove(); state.topic = t; state.page = 0; showPage(); });
  document.getElementById('popTest').addEventListener('click', function () { card.remove(); state.topic = t; startTest(); });
}

/* ============================================================
   МАРШРУТЫ ПУТЕШЕСТВЕННИКОВ (TRAVELERS) НА КАРТЕ МИРА
   ============================================================ */
function routePolylines(route) {
  /* Разбивает маршрут на отрезки-полилинии; сегменты, пересекающие
     180-й меридиан, разрезаются по краям карты. */
  const lines = [];
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1], b = route[i];
    let b0 = b[0];
    if (Math.abs(b0 - a[0]) > 180) b0 += b0 > a[0] ? -360 : 360;  // кратчайший путь
    if (b0 > 180 || b0 < -180) {
      const latM = (a[1] + b[1]) / 2;
      const edgeA = a[0] >= 0 ? 180 : -180;
      lines.push([a.slice(), [edgeA, latM]]);
      lines.push([[-edgeA, latM], [b[0], b[1]]]);
    } else {
      lines.push([a.slice(), [b0, b[1]]]);
    }
  }
  return lines;
}

/* Позиции номеров на карте маршрутов: раскладывает badgeAt по viewBox и
   разводит пересекающиеся кружки попарно, пока между центрами не станет
   >= диаметра кружка, — иначе верхний номер накрывает нижний и нажать
   его нельзя (Магеллан и Кук в Тихом океане). */
function routeBadgePoints() {
  const MIN = 35;  // диаметр кружка (r=16) с белой обводкой
  const pts = TRAVELERS.map(function (tr) { return project(tr.badgeAt[0], tr.badgeAt[1]); });
  for (let pass = 0; pass < 40; pass++) {
    let moved = false;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        let dx = pts[j][0] - pts[i][0], dy = pts[j][1] - pts[i][1];
        let d = Math.hypot(dx, dy);
        if (d >= MIN) continue;
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }  // точки совпали — разводим строго врозь
        const push = (MIN - d) / 2;
        pts[i][0] -= dx / d * push; pts[i][1] -= dy / d * push;
        pts[j][0] += dx / d * push; pts[j][1] += dy / d * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  /* номер не должен уехать за край карты */
  pts.forEach(function (p) {
    p[0] = Math.max(18, Math.min(982, p[0]));
    p[1] = Math.max(18, Math.min(482, p[1]));
  });
  return pts;
}

function routeSvgMarkup() {
  let s = '<image href="assets/worldmap.png" x="0" y="0" width="1000" height="500"/>';
  MAP_REGIONS.forEach(function (r) {
    const pts = r.poly.map(function (p) { const c = project(p[0], p[1]); return c[0].toFixed(1) + ',' + c[1].toFixed(1); }).join(' ');
    s += '<polygon class="region ' + r.kind + '" points="' + pts + '" data-id="' + r.id + '" data-name="' + r.name + '"/>';
  });
  TRAVELERS.forEach(function (tr) {
    routePolylines(tr.route).forEach(function (ln) {
      const pts = ln.map(function (p) { const c = project(p[0], p[1]); return c[0].toFixed(1) + ',' + c[1].toFixed(1); }).join(' ');
      s += '<polyline class="route-line" data-traveler="' + tr.id + '" points="' + pts + '" stroke="' + tr.color + '" stroke-width="3.5" opacity="0.92"/>';
      s += '<polyline class="route-hit" data-traveler="' + tr.id + '" points="' + pts + '"/>';
    });
  });
  const badgePts = routeBadgePoints();
  TRAVELERS.forEach(function (tr, idx) {
    const c = badgePts[idx];
    s += '<g class="route-badge-g" data-traveler="' + tr.id + '">' +
      '<circle cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="16" fill="' + tr.color + '" stroke="#fff" stroke-width="2.5"/>' +
      '<text x="' + c[0].toFixed(1) + '" y="' + (c[1] + 6).toFixed(1) + '" text-anchor="middle" class="route-badge">' + (idx + 1) + '</text></g>';
  });
  return s;
}

function routeMapSvg(id) {
  return '<div class="map-wrap"><svg id="' + id + '" viewBox="0 0 1000 500" preserveAspectRatio="xMidYMid meet">' + routeSvgMarkup() + '</svg></div>';
}

function travelerInfoHtml(tr) {
  return (tr.img ? '<img src="' + tr.img + '" alt="">' : '') +
    '<div class="ri-title"><span class="legend-num" style="background:' + tr.color + '">' + (TRAVELERS.indexOf(tr) + 1) + '</span> ' + tr.name + '</div>' +
    '<div class="ri-years">' + tr.voyage + ' · ' + tr.country + (tr.life ? ' · ' + tr.life : '') + '</div>' +
    '<div>' + tr.fact + '</div>';
}

function highlightRoute(svg, trId) {
  svg.querySelectorAll('.route-line').forEach(function (l) {
    l.classList.toggle('hl', l.dataset.traveler === trId);
  });
}

function bindRouteInteractions(root) {
  /* информационная карта на странице урока + легенда */
  const info = root.querySelector('#routeInfo');
  root.querySelectorAll('.route-hit, .route-badge-g').forEach(function (el) {
    el.addEventListener('click', function () {
      const tr = TRAVELERS.find(function (t) { return t.id === el.dataset.traveler; });
      if (!tr) return;
      const svg = root.querySelector('.map-wrap svg');
      if (svg) highlightRoute(svg, tr.id);
      root.querySelectorAll('.legend-row').forEach(function (r) {
        r.classList.toggle('sel', r.dataset.traveler === tr.id);
      });
      if (info) info.innerHTML = travelerInfoHtml(tr);
    });
  });
  root.querySelectorAll('.legend-row').forEach(function (row) {
    row.addEventListener('click', function () {
      const tr = TRAVELERS.find(function (t) { return t.id === row.dataset.traveler; });
      if (!tr) return;
      const svg = root.querySelector('.map-wrap svg');
      if (svg) highlightRoute(svg, tr.id);
      root.querySelectorAll('.legend-row').forEach(function (r) {
        r.classList.toggle('sel', r.dataset.traveler === tr.id);
      });
      if (info) info.innerHTML = travelerInfoHtml(tr);
    });
  });
}

function renderTravelerLegend() {
  return '<div class="route-legend">' + TRAVELERS.map(function (tr, idx) {
    return '<div class="legend-row" data-traveler="' + tr.id + '">' +
      '<span class="legend-num" style="background:' + tr.color + '">' + (idx + 1) + '</span>' +
      '<span><span class="legend-name">' + tr.name + '</span> · <span class="legend-voyage">' + tr.voyage + '</span><br>' +
      '<span class="legend-fact">' + tr.fact + '</span></span></div>';
  }).join('') + '</div>';
}

/* ============================================================
   ЭКРАН: ЛИСТАНИЕ СТРАНИЦ (стрелки вперёд-назад, без заданий)
   ============================================================ */
function renderBlock(b) {
  if (b.t === 'routemap') {
    return '<div class="map-hint">👆 Коснись линии маршрута или номера на карте — покажу путешественника.</div>' +
      routeMapSvg('routeMapSvg') +
      '<div class="route-info" id="routeInfo">Коснись любой линии на карте…</div>' +
      renderTravelerLegend();
  }
  if (b.t === 'legend') return renderTravelerLegend();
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
  if (b.t === 'quizlink') return '<div class="center"><button class="big-btn green xl" id="goTest">✅ Пройти тест</button></div>';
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
    '<button class="arrow" id="nextPage" ' + (state.page === t.pages.length - 1 ? 'disabled' : '') + '>Вперёд ›</button>' +
    '</div>';
  app.innerHTML = html;
  bindTermLinks(app);
  bindRouteInteractions(app);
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
   ЭКРАН: ТЕСТ (+ подмешивание повторений)
   ============================================================ */
function startTest() {
  state.view = 'test';
  state.currentTopicId = state.topic.id;
  const p = progLoad();
  /* вопросы темы */
  const own = shuffle(state.topic.questions.slice());
  /* подмешиваем повторение из уже сданных тем (принцип Дуолинго) */
  const doneTopics = TOPICS.filter(function (t) {
    return t.id !== state.topic.id && t.questions.length && (p.done || {})[t.id];
  });
  let review = [];
  if (doneTopics.length) {
    const want = Math.min(5, Math.ceil(own.length / 6));
    review = shuffle(doneTopics.reduce(function (acc, t) { return acc.concat(t.questions); }, []))
      .slice(0, want)
      .map(function (q) { const c = Object.assign({}, q); c._review = true; return c; });
  }
  state.questions = shuffle(own.concat(review));
  state.qi = 0; state.score = 0; state.results = []; state.answered = false;
  renderQuestion();
}

function progressHtml() {
  const pct = Math.round(state.qi / state.questions.length * 100);
  return '<div class="progress"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
    '<div class="q-counter">Вопрос ' + (state.qi + 1) + ' из ' + state.questions.length + '</div>';
}

function termChip(id) {
  if (!id) return '';
  const g = GLOSSARY.find(function (x) { return x.id === id; });
  if (!g) return '';
  return '<button class="term-chip" data-term="' + id + '">' + g.icon + ' Термин: ' + g.term + '</button>';
}

function renderQuestion() {
  const q = state.questions[state.qi];
  state.answered = false;
  state.qRecorded = false;
  state.qWrong = false;
  setHeader(state.topic.icon + ' Тест', true);
  let html = progressHtml();
  html += '<div class="q-card"><div class="q-text">' + termify(q.text) + '</div>';

  if (q.type === 'choice') html += '<div class="options" id="optionsBox"></div>';
  else if (q.type === 'map') html += '<div class="map-hint">👆 Коснись нужного места на карте</div><div id="mapBox"></div>';
  else if (q.type === 'coord') html += '<div class="map-hint">👆 Коснись нужной точки на карте</div><div id="coordBox"></div>';
  else if (q.type === 'route') html += '<div class="map-hint">👆 Коснись нужной линии маршрута на карте</div><div id="routeBox"></div>';
  else if (q.type === 'compass') html += '<div id="compassBox"></div><div class="options dirs" id="optionsBox"></div>';
  else if (q.type === 'image') html += '<div class="duo clickable" id="imgBox"></div>';
  else if (q.type === 'match') html += '<div class="match-hint">👆 Коснись карточки слева, затем её пары справа. Пары одного цвета.</div><div id="matchBox"></div>';
  else if (q.type === 'sentence') html += '<div class="match-hint">👆 Коснись слов в нужном порядке — они соберутся в предложение.</div><div id="sentenceBox"></div>';
  else if (q.type === 'ordering') html += '<div class="match-hint">' + (q.timeline ? '🕐 От раннего к позднему:' : '👆 Коснись пунктов в правильном порядке:') + '</div><div id="orderingBox" class="' + (q.timeline ? 'timeline' : '') + '"></div>';
  else if (q.type === 'input') html += '<div id="inputBox"></div>';
  else if (q.type === 'why') html += '<div class="map-hint">👆 Коснись карточки, затем корзины.</div><div id="whyTray" class="why-tray"></div><div id="whyBins" class="why-bins"></div><div class="fb-line" id="fbLine"></div>';
  else if (q.type === 'plan') html += '<div id="planBox"></div>';

  html += '<div id="feedback"></div></div>';
  app.innerHTML = html;
  bindTermLinks(app);

  if (q.type === 'choice') {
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
        finishAnswer(o.correct, o.t, q.options[q.correct]);
      });
      box.appendChild(b);
    });
  } else if (q.type === 'map') renderMap(q);
  else if (q.type === 'coord') renderCoordQuestion(q);
  else if (q.type === 'route') renderRouteQuestion(q);
  else if (q.type === 'compass') renderCompass(q);
  else if (q.type === 'image') {
    const box = document.getElementById('imgBox');
    shuffle(q.images).forEach(function (im) {
      const f = document.createElement('figure');
      f.className = 'duo-item pick';
      f.innerHTML = '<img src="' + im.src + '" alt=""><figcaption>' + im.label + '</figcaption>';
      f.addEventListener('click', function () {
        if (state.answered) return;
        if (!im.correct) {
          f.classList.add('no');
          recordWrong(q);
          showWrongFeedback(q);
          return;
        }
        Array.prototype.forEach.call(box.children, function (x) {
          x.disabled = true;
          if (x.querySelector('img').getAttribute('src') === q.images.find(function (i2) { return i2.correct; }).src) x.classList.add('ok');
        });
        finishAnswer(true, im.name, q.correctText);
      });
      box.appendChild(f);
    });
  } else if (q.type === 'match') renderMatch(q);
  else if (q.type === 'sentence') renderSentence(q);
  else if (q.type === 'ordering') renderOrdering(q);
  else if (q.type === 'input') renderInput(q);
  else if (q.type === 'why') renderWhy(q);
  else if (q.type === 'plan') renderPlan(q);
  window.scrollTo(0, 0);
}

function finishAnswer(ok, chosenText, correctText) {
  if (state.answered) return;
  state.answered = true;
  const q = state.questions[state.qi];
  /* в зачёт идёт первая попытка: если ошибались — результат уже записан, повторное верное решение очков не добавляет */
  if (!state.qRecorded) {
    state.qRecorded = true;
    state.results.push({ text: q.text, ok: true, correctText: correctText, explain: q.explain });
    state.score++;
  }
  showFeedback(ok, chosenText, correctText, q.explain, q.term);
}

/* первый неверный ответ фиксируем (он попадёт в разбор ошибок), но вопрос не закрываем */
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
    '<div class="explain">' + termify(hint) + '</div>' +
    (q.term ? termChip(q.term) : '');
  bindTermLinks(fb);
  const chip = fb.querySelector('.term-chip');
  if (chip) chip.addEventListener('click', function () { openGlossary(q.term); });
  fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function showFeedback(ok, chosenText, correctText, explain, termId) {
  const fb = document.getElementById('feedback');
  const last = state.qi === state.questions.length - 1;
  const q = state.questions[state.qi];
  if (q.type === 'compass' && q._correctName) {
    explain = explain.replace('{dir}', q._correctName.toLowerCase());
  }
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

/* ---------- тип: СОВМЕЩЕНИЕ (пары) ---------- */
const PAIR_COLORS = ['#38a169', '#3182ce', '#d69e2e', '#805ad5', '#e53e3e', '#dd6b20', '#319795'];
function renderMatch(q) {
  const box = document.getElementById('matchBox');
  const left = shuffle(q.pairs.map(function (p, i) { return { text: p[0], pi: i }; }));
  let right = shuffle(q.pairs.map(function (p, i) { return { text: p[1], pi: i }; }));
  // чтобы правая колонка не стояла напротив своих пар (иначе пары угадываются по порядку)
  for (let tries = 0; tries < 20 && right.some(function (r, i) { return r.pi === left[i].pi; }); tries++) {
    right = shuffle(right);
  }
  const linked = {};   // li -> ri
  const riToLi = {};   // ri -> li
  let selectedLi = null;
  box.innerHTML =
    '<div class="match-cols">' +
    '<div class="match-col" id="matchLeft">' + left.map(function (l, li) {
      return '<button class="match-item" data-li="' + li + '">' + l.text + '</button>';
    }).join('') + '</div>' +
    '<div class="match-col" id="matchRight">' + right.map(function (r, ri) {
      return '<button class="match-item" data-ri="' + ri + '">' + r.text + '</button>';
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
    if (linked[li] !== undefined) {          // отвязать пару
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
    if (riToLi[ri] !== undefined) {          // отвязать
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
      /* красные линии показывают, какие пары не сходятся: разъедини их и пересобери */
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
  const pool = shuffle(q.words.map(function (w, i) { return { w: w, id: i }; }));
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
      /* подсказка: слова, которые стоят уже на своих местах, не называем целиком — только их количество */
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

/* ---------- тип: ПОСЛЕДОВАТЕЛЬНОСТЬ / ЛЕНТА ВРЕМЕНИ ---------- */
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
      slotEl.classList.remove('row-ok', 'row-no'); /* метки прошлой проверки гаснут, как только меняешь раскладку */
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
      /* зелёные/красные метки строк показывают, какие шаги на месте; порядок не раскрываем */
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
      /* не закрываем вопрос: поле остаётся редактируемым, показываем направление */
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

/* ---------- интерактивная контурная карта ---------- */
function project(lon, lat) {
  // карта точно равнопромежуточная: 180°з..180°в / 90°с..90°ю -> viewBox 1000x500
  return [ (lon + 180) / 360 * 1000, (90 - lat) / 180 * 500 ];
}
function renderMap(q) {
  const box = document.getElementById('mapBox');
  let polys = '';
  MAP_REGIONS.forEach(function (r) {
    const pts = r.poly.map(function (p) { const c = project(p[0], p[1]); return c[0].toFixed(1) + ',' + c[1].toFixed(1); }).join(' ');
    polys += '<polygon class="region ' + r.kind + '" points="' + pts + '" data-id="' + r.id + '" data-name="' + r.name + '"/>';
  });
  box.innerHTML = '<div class="map-wrap"><svg id="mapSvg" viewBox="0 0 1000 500" preserveAspectRatio="xMidYMid meet">' +
    '<image href="assets/worldmap.png" x="0" y="0" width="1000" height="500"/>' +
    polys + '</svg></div>';
  const svg = document.getElementById('mapSvg');
  svg.addEventListener('click', function (ev) {
    const t = ev.target;
    if (!t.classList || !t.classList.contains('region')) return;
    if (state.answered) return;
    const targets = Array.isArray(q.target) ? q.target : [q.target];
    const ok = targets.indexOf(t.dataset.id) >= 0;
    const chosen = t.dataset.name;
    const target = MAP_REGIONS.find(function (r) { return r.id === targets[0]; });
    if (!ok) {
      /* мимо: помечаем только нажатое и даём пробовать дальше, правильный регион не подсвечиваем */
      svg.querySelectorAll('.region.hit-no').forEach(function (p) { p.classList.remove('hit-no'); });
      t.classList.add('hit-no');
      recordWrong(q);
      showWrongFeedback(q, (q.hint || 'Найди на карте «адрес» из вопроса: относительно экватора, меридианов и известных тебе объектов.'));
      return;
    }
    t.classList.add('hit-ok');
    svg.querySelectorAll('.region').forEach(function (p) { p.style.pointerEvents = 'none'; });
    finishAnswer(true, chosen, target.name);
  });
}

/* ---------- тип: ТОЧКА ПО КООРДИНАТАМ ---------- */
function gridSvgMarkup() {
  let s = '<image href="assets/worldmap.png" x="0" y="0" width="1000" height="500"/>';
  /* градусная сетка: линии через каждые 30°, экватор и нулевой меридиан выделены */
  for (let lon = -150; lon <= 150; lon += 30) {
    const x = project(lon, 0)[0];
    s += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="500" stroke="' + (lon === 0 ? '#2b6cb0' : '#8fa8c8') + '" stroke-width="' + (lon === 0 ? 3 : 1.5) + '" opacity="' + (lon === 0 ? 0.9 : 0.5) + '" stroke-dasharray="' + (lon === 0 ? 'none' : '8 6') + '"/>';
    s += '<text x="' + (x + 6) + '" y="490" class="grid-label">' + Math.abs(lon) + '°' + (lon === 0 ? '' : lon > 0 ? 'в' : 'з') + '</text>';
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = project(0, lat)[1];
    s += '<line x1="0" y1="' + y + '" x2="1000" y2="' + y + '" stroke="' + (lat === 0 ? '#2b6cb0' : '#8fa8c8') + '" stroke-width="' + (lat === 0 ? 3 : 1.5) + '" opacity="' + (lat === 0 ? 0.9 : 0.5) + '" stroke-dasharray="' + (lat === 0 ? 'none' : '8 6') + '"/>';
    s += '<text x="8" y="' + (y - 6) + '" class="grid-label">' + Math.abs(lat) + '°' + (lat === 0 ? '' : lat > 0 ? 'с' : 'ю') + '</text>';
  }
  return s;
}

function renderCoordQuestion(q) {
  const box = document.getElementById('coordBox');
  box.innerHTML = '<div class="map-wrap"><svg id="coordSvg" viewBox="0 0 1000 500" preserveAspectRatio="xMidYMid meet">' +
    gridSvgMarkup() + '<rect class="coord-tap" x="0" y="0" width="1000" height="500" fill="transparent"/></svg></div>';
  const svg = document.getElementById('coordSvg');
  const tol = q.tol || 30;                                  /* допуск в единицах viewBox (1 ед. ≈ 0,36°) */
  svg.querySelector('.coord-tap').addEventListener('click', function (ev) {
    if (state.answered) return;
    const rect = svg.getBoundingClientRect();
    const vx = (ev.clientX - rect.left) / rect.width * 1000;
    const vy = (ev.clientY - rect.top) / rect.height * 500;
    const [tx, ty] = project(q.target[0], q.target[1]);
    const ok = Math.hypot(vx - tx, vy - ty) <= tol;
    if (!ok) {
      svg.querySelectorAll('.coord-mark').forEach(function (m) { m.remove(); });
      svg.insertAdjacentHTML('beforeend', '<circle class="coord-mark" cx="' + vx.toFixed(1) + '" cy="' + vy.toFixed(1) + '" r="10" fill="#e53e3e" stroke="#fff" stroke-width="3"/>');
      recordWrong(q);
      showWrongFeedback(q, (q.hint || 'Вспомни правило отсчёта: широта — от экватора к полюсам, долгота — от нулевого меридиана. Пройдись по сетке шаг за шагом.'));
      return;
    }
    const marks = '<circle cx="' + vx.toFixed(1) + '" cy="' + vy.toFixed(1) + '" r="10" fill="#38a169" stroke="#fff" stroke-width="3"/>' +
      '<circle cx="' + tx.toFixed(1) + '" cy="' + ty.toFixed(1) + '" r="12" fill="none" stroke="#38a169" stroke-width="4"/>' +
      '<circle cx="' + tx.toFixed(1) + '" cy="' + ty.toFixed(1) + '" r="5" fill="#38a169"/>';
    svg.insertAdjacentHTML('beforeend', marks);
    svg.querySelector('.coord-tap').style.pointerEvents = 'none';
    finishAnswer(true, Math.round(vx / 1000 * 360 - 180) + '° / ' + Math.round(90 - vy / 500 * 180) + '°', q.correctText);
  });
}

/* ---------- тип: МАРШРУТ ПУТЕШЕСТВЕННИКА ---------- */
function renderRouteQuestion(q) {
  const box = document.getElementById('routeBox');
  box.innerHTML = routeMapSvg('routeQSvg');
  const svg = document.getElementById('routeQSvg');
  svg.querySelectorAll('.route-hit, .route-badge-g').forEach(function (el) {
    el.addEventListener('click', function () {
      if (state.answered) return;
      const tr = TRAVELERS.find(function (t) { return t.id === el.dataset.traveler; });
      if (!tr) return;
      const ok = tr.id === q.target;
      if (!ok) {
        svg.querySelectorAll('.route-line.hl').forEach(function (l) {
          if (l.dataset.traveler === tr.id) l.setAttribute('stroke', '#e53e3e');
          else { l.classList.remove('hl'); }
        });
        recordWrong(q);
        showWrongFeedback(q, (q.hint || 'Перечитай в теории, где начал и где закончил путь этот путешественник, и сравни с маршрутами на карте.'));
        return;
      }
      svg.querySelectorAll('.route-line').forEach(function (l) {
        if (l.dataset.traveler === q.target) {
          l.classList.add('hl');
          l.setAttribute('stroke', '#38a169');
          l.setAttribute('opacity', '1');
        }
      });
      svg.querySelectorAll('.route-hit').forEach(function (h) { h.style.pointerEvents = 'none'; h.style.display = 'none'; });
      finishAnswer(true, tr.name, q.correctText);
    });
  });
}

/* ---------- интерактивный компас ---------- */
function renderCompass(q) {
  const box = document.getElementById('compassBox');
  const deg = [0, 90, 180, 270][Math.floor(Math.random() * 4)];
  box.innerHTML =
    '<div class="compass-wrap">' +
    '<svg viewBox="0 0 200 200" class="compass-svg">' +
    '<circle cx="100" cy="100" r="92" fill="#fdf6e3" stroke="#8d6e63" stroke-width="4"/>' +
    '<circle cx="100" cy="100" r="78" fill="none" stroke="#d7ccc8" stroke-width="2"/>' +
    Array.from({length: 24}, function (_, i) {
      const a = i * 15 * Math.PI / 180;
      const r1 = 86, r2 = i % 6 === 0 ? 74 : 80;
      return '<line x1="' + (100 + r1 * Math.sin(a)) + '" y1="' + (100 - r1 * Math.cos(a)) + '" x2="' + (100 + r2 * Math.sin(a)) + '" y2="' + (100 - r2 * Math.cos(a)) + '" stroke="#a1887f" stroke-width="2"/>';
    }).join('') +
    '<text x="100" y="38" text-anchor="middle" class="compass-letter">С</text>' +
    '<text x="168" y="108" text-anchor="middle" class="compass-letter">В</text>' +
    '<text x="100" y="176" text-anchor="middle" class="compass-letter">Ю</text>' +
    '<text x="32" y="108" text-anchor="middle" class="compass-letter">З</text>' +
    '<g id="needle" style="transform-origin:100px 100px; transform:rotate(' + deg + 'deg); transition: transform 1.2s ease;">' +
    '<polygon points="100,30 112,100 88,100" fill="#e53935"/>' +
    '<polygon points="100,170 112,100 88,100" fill="#90a4ae"/>' +
    '<circle cx="100" cy="100" r="9" fill="#6d4c41" stroke="#4e342e" stroke-width="2"/>' +
    '</g></svg></div>';
  const box2 = document.getElementById('optionsBox');
  const names = ['С', 'В', 'Ю', 'З'];
  const full = ['Север', 'Восток', 'Юг', 'Запад'];
  const correctIdx = deg / 90;
  q._correctName = full[correctIdx];
  names.forEach(function (n, i) {
    const b = document.createElement('button');
    b.className = 'option dir-btn';
    b.innerHTML = '<span class="dir-letter">' + n + '</span> ' + full[i];
    b.addEventListener('click', function () {
      if (state.answered) return;
      if (i !== correctIdx) {
        b.disabled = true;
        b.classList.add('no');
        recordWrong(q);
        showWrongFeedback(q, (q.hint || 'Стрелка показывает НАПРАВЛЕНИЕ: представь, что ты стоишь в центре компаса и смотришь, куда указывает красный конец.'));
        return;
      }
      Array.prototype.forEach.call(box2.children, function (x) { x.disabled = true; });
      box2.children[correctIdx].classList.add('ok');
      finishAnswer(true, full[i], q._correctName);
    });
    box2.appendChild(b);
  });
}

/* ============================================================
   ЭКРАН: РЕЗУЛЬТАТЫ (+ звёзды и открытие следующего параграфа)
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
  else { face = '📚'; word = 'Полистай страницы урока, загляни в словарь и пройди тест ещё раз.'; }
  let html = '<div class="result-card">' +
    '<div class="result-face">' + face + '</div>' +
    '<div class="result-score">Правильных ответов: ' + state.score + ' из ' + total + ' (' + pct + '%)</div>' +
    '<div class="result-word">' + word + '</div>' +
    (res.first ? '<div class="result-unlock">🎉 Следующий параграф открыт!</div>' : '') +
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
  if (DEMO) html += '<div class="demo-banner">🎁 Это была бесплатная часть. Полный курс — <b>55 параграфов</b>, карты, словарь и уроки-игры. <a href="' + PAY_URL + '">Открыть полный курс →</a></div>';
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
  const q = (search.value || '').trim().toLowerCase();
  const list = document.getElementById('glossList');
  const items = GLOSSARY.filter(function (g) {
    return !q || g.term.toLowerCase().includes(q) || g.def.toLowerCase().includes(q);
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
      ? '<div class="pop-best">Включён: все параграфы открыты, можно листать уроки в любом порядке без тестов.</div>' +
        '<div class="pop-btns"><button class="big-btn" id="tOff">Выключить</button></div>'
      : '<div class="pop-best">Введите пароль, чтобы открыть все параграфы для свободного просмотра.</div>' +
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
        toast('🎓 Режим учителя включён — все параграфы открыты!');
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
if (btnTeacher) btnTeacher.addEventListener('click', showTeacherModal);

btnHome.addEventListener('click', renderCourse);


/* ============================================================
   НОВОЕ v2: тип ПОЧЕМУ-КОРЗИНЫ (ловушки-анахронизмы, интерпретация)
   q: {type:'why', text, cats:[{id,t,em}], items:[{t,c,why}]}
   ============================================================ */
function renderWhy(q) {
  const tray = document.getElementById('whyTray');
  const binsBox = document.getElementById('whyBins');
  const fbLine = document.getElementById('fbLine');
  const st = { placed: {}, sel: null };
  const items = shuffle(q.items.map(function (it, i) { return { it: it, i: i }; }));

  function draw() {
    let h = '<span class="tray-label">Карточки:</span>';
    let rest = 0;
    items.forEach(function (x) {
      if (st.placed[x.i] === undefined) { rest++; h += '<span class="why-chip" data-i="' + x.i + '">' + x.it.t + '</span>'; }
    });
    if (!rest) h += '<span class="tray-label">Все карточки разложены ✔</span>';
    tray.innerHTML = h;
    binsBox.innerHTML = q.cats.map(function (c) {
      let inner = items.filter(function (x) { return st.placed[x.i] === c.id; })
        .map(function (x) { return '<span class="why-in">✓ ' + x.it.t + '</span>'; }).join('');
      return '<div class="why-bin" data-cat="' + c.id + '"><div class="why-bin-t">' + (c.em || '🗂') + ' ' + c.t + '</div><div class="why-bin-in">' + inner + '</div></div>';
    }).join('');
    tray.querySelectorAll('.why-chip').forEach(function (el) {
      el.addEventListener('click', function () {
        st.sel = Number(el.dataset.i);
        tray.querySelectorAll('.why-chip').forEach(function (x) { x.classList.remove('sel'); });
        el.classList.add('sel');
        fbLine.textContent = 'Теперь коснись корзины.';
      });
    });
    binsBox.querySelectorAll('.why-bin').forEach(function (el) {
      el.addEventListener('click', function () {
        if (st.sel === null) { fbLine.textContent = 'Сначала выбери карточку.'; return; }
        const wrap = items.filter(function (x) { return x.i === st.sel; })[0];
        const it = wrap ? wrap.it : null;
        if (!it) { st.sel = null; return; }
        if (it.c === el.dataset.cat) {
          st.placed[st.sel] = it.c; st.sel = null;
          const doneAll = q.items.every(function (_, i) { return st.placed[i] !== undefined; });
          draw();
          fbLine.textContent = '✅ ' + (it.why || 'Верно!');
          if (doneAll) {
            fbLine.textContent = '✅ Отлично, всё на своих местах!';
            finishAnswer(true, 'Всё разложено верно', q.text);
          }
        } else {
          fbLine.textContent = '❌ ' + (it.wwhy || 'Не сюда. Подумай ещё!');
        }
      });
    });
  }
  draw();
}

/* ============================================================
   НОВОЕ v2: тип ПЛАН-КОНСТРУКТОР (сочинение с ловушками)
   q: {type:'plan', text, resultTitle, resultSub, tips,
       parts:[{id,title,hello,cards:[{em,t,txt,start,why,ok,wwhy}]}]}
   ============================================================ */
function renderPlan(q) {
  const box = document.getElementById('planBox');
  const st = { sel: {}, trap: {} };
  q.parts.forEach(function (p) { st.sel[p.id] = []; st.trap[p.id] = []; });

  function draw() {
    let h = '<div class="plan-ex"><p class="plan-note">' + esc2(q.text) + '</p>';
    q.parts.forEach(function (p) {
      h += '<h2 class="plan-h">' + p.title + '</h2><div class="plan-hello">' + p.hello + '</div><div class="plan-grid">';
      p.cards.forEach(function (c, ci) {
        const sel = st.sel[p.id].indexOf(ci) >= 0;
        const trap = !c.ok && st.trap[p.id].indexOf(ci) >= 0;
        h += '<button class="plan-card' + (sel ? ' sel' : '') + (trap ? ' bad' : '') + '" data-p="' + p.id + '" data-ci="' + ci + '">' +
          '<span class="plan-em">' + c.em + '</span><b>' + c.t + '</b><div class="plan-txt">' + c.txt + '</div>' +
          (sel ? '<div class="plan-why">💡 ' + c.why + '</div>' : '') +
          (trap ? '<div class="plan-wwhy">⚠️ ' + c.wwhy + '</div>' : '') + '</button>';
      });
      h += '</div>';
    });
    const ready = q.parts.every(function (p) { return st.sel[p.id].length >= 1; });
    h += '<div class="center"><button class="big-btn green" id="planCollect" ' + (ready ? '' : 'disabled') + '>⚓ Собрать донесение →</button></div>';
    h += '<div id="planResult"></div></div>';
    box.innerHTML = h;

    box.querySelectorAll('.plan-card').forEach(function (el) {
      el.addEventListener('click', function () {
        const pid = el.dataset.p, ci = Number(el.dataset.ci);
        const part = q.parts.filter(function (x) { return x.id === pid; })[0];
        const c = part.cards[ci];
        if (c.ok) {
          const arr = st.sel[pid], k = arr.indexOf(ci);
          if (k >= 0) { arr.splice(k, 1); }
          else { if (arr.length >= 2) arr.shift(); arr.push(ci); }
        } else {
          const tr = st.trap[pid], k2 = tr.indexOf(ci);
          if (k2 >= 0) tr.splice(k2, 1); else tr.push(ci);
        }
        draw();
      });
    });
    document.getElementById('planCollect').addEventListener('click', function () {
      let h2 = '<div class="plan-card-out" id="planOutCard"><h2>' + esc2(q.resultTitle || 'Донесение капитану') + '</h2>';
      q.parts.forEach(function (p) {
        h2 += '<h3>' + p.title.toUpperCase() + '</h3>';
        st.sel[p.id].forEach(function (ci) {
          const c = p.cards[ci];
          h2 += '<div class="plan-motif"><b>' + c.em + ' ' + c.t + '</b><div class="plan-start">Начни так: «' + c.start + '»</div><div class="plan-fact">Запомни: ' + c.why + '</div></div>';
        });
      });
      h2 += '<div class="plan-tips">' + (q.tips || '') + '</div></div>' +
        '<div class="center row-btns no-print"><button class="big-btn green" id="planCopy">📋 Скопировать план</button>' +
        '<button class="big-btn" id="planPrint">🖨 Распечатать</button></div><span class="copy-ok" id="copyOk"></span>';
      document.getElementById('planResult').innerHTML = h2;
      finishAnswer(true, 'Донесение собрано', q.text);
      document.getElementById('planCopy').addEventListener('click', function () {
        const lines = [q.resultTitle || 'Донесение капитану'];
        q.parts.forEach(function (p) {
          lines.push('', p.title.toUpperCase());
          st.sel[p.id].forEach(function (ci) {
            const c = p.cards[ci];
            lines.push('• ' + c.t);
            lines.push('  Начни так: «' + c.start + '»');
            lines.push('  Запомни: ' + c.why);
          });
        });
        lines.push('', (q.tips || '').replace(/<[^>]+>/g, ''));
        const txt = lines.join('\n');
        function done(ok) { document.getElementById('copyOk').textContent = ok ? 'Скопировано ✔' : 'Не вышло — выдели вручную'; }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { done(true); }, function () { fallback(); });
        else fallback();
        function fallback() {
          const ta = document.createElement('textarea');
          ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          let ok = false; try { ok = document.execCommand('copy'); } catch (e) { }
          document.body.removeChild(ta); done(ok);
        }
      });
      document.getElementById('planPrint').addEventListener('click', function () { window.print(); });
      document.getElementById('planResult').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  draw();
}
function esc2(s) { return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

/* старт: карта курса */
renderCourse();
