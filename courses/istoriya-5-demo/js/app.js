"use strict";
/* Оболочка курса: тропа + обычные уроки (теория-страницы + тесты) + словарь.
   Прогресс в localStorage, звёзды 3★≥90/2★≥70/1★≥50, гейты (узлы «готовится»
   гейт не блокируют), режим учителя. Сюжетные уроки — отдельные файлы,
   возвращают процент через localStorage[reportKey]. */

var PKEY = COURSE.progressKey;
var RKEY = COURSE.reportKey;

/* Демо-режим: в демо-копии курса window.DEMO_MODE=true (ставится в start.html).
   Бесплатные узлы — из COURSE.free; остальные узлы ведут на платный курс. */
var DEMO = !!window.DEMO_MODE;
var PAY_URL = window.DEMO_PAY_URL || "../";
var FREESET = {};
(COURSE.free || []).forEach(function(id){ FREESET[id] = true; });

/* Режим тестировщика: общий код TEST-… (keys/tester.code), флаг pw-tester
   ставит страница-замок курса при входе по тестировщицкой лицензии.
   Все уроки открыты (и в демо), тест темы — все её вопросы по порядку. */
var TESTER = false;
try { TESTER = localStorage.getItem("pw-tester") === "1"; } catch(e){}

function loadP(){
  var p = {};
  try { p = JSON.parse(localStorage.getItem(PKEY)) || {}; } catch(e){}
  p.done = p.done || {};
  p.teacher = !!p.teacher;
  return p;
}
var P = loadP();
function saveP(){ try{ localStorage.setItem(PKEY, JSON.stringify(P)); }catch(e){} }

var FLAT = [];
COURSE.parts.forEach(function(p){
  p.chapters.forEach(function(c){ c.sections.forEach(function(s){ FLAT.push(s); }); });
});
var BUILT = FLAT.filter(function(s){ return s.href || TOPICS[s.id]; });
/* в демо играть можно только бесплатные уроки */
var PLAY = (DEMO && !TESTER) ? BUILT.filter(function(s){ return FREESET[s.id]; }) : BUILT;
(function(){
  var ok = {};
  FLAT.forEach(function(s){ if (P.done[s.id]) ok[s.id] = P.done[s.id]; });
  P.done = ok;
})();

function builtPos(id){
  for (var i=0;i<PLAY.length;i++) if (PLAY[i].id===id) return i;
  return -1;
}
function starsFor(pct){ return pct>=90?3 : pct>=70?2 : pct>=50?1 : 0; }
function starsStr(n){ return n===3?"⭐⭐⭐":n===2?"⭐⭐":n===1?"⭐":""; }
var PASS_PCT = 86; /* минимальный % для зачёта урока */
function isOpen(id){
  if (TESTER) return true;                     /* тестировщик: все уроки открыты */
  if (P.teacher && !DEMO) return true;
  var i = builtPos(id);
  if (i<0) return false;
  if (i===0) return true;
  var pd = P.done[PLAY[i-1].id]; return !!(pd && pd.pct >= PASS_PCT);
}
function totalStars(){ var s=0; for (var k in P.done) s += P.done[k].stars||0; return s; }
function doneBuilt(){ var n=0; PLAY.forEach(function(b){ var d = P.done[b.id]; if (d && d.pct >= PASS_PCT) n++; }); return n; }
function esc(s){ return (s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }
function shuffle(a){
  for (var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t; }
  return a;
}
function norm(s){
  return (s||"").toLowerCase().replace(/ё/g,"е").replace(/[.,!?;:"«»()\-]/g," ").replace(/\s+/g," ").trim();
}
function toast(msg){
  var t = document.getElementById("toast");
  if (!t) return;
  t.textContent = msg; t.className = "toast show";
  clearTimeout(t._tm); t._tm = setTimeout(function(){ t.className = "toast"; }, 4000);
}

/* ================= ТРОПА ================= */
var reportToast = null;
function processReport(){
  var raw = null;
  try { raw = localStorage.getItem(RKEY); } catch(e){}
  if (!raw) return;
  var r; try { r = JSON.parse(raw); } catch(e){ return; }
  if (!r || !r.id || typeof r.pct!=="number") return;
  var sec = FLAT.filter(function(s){ return (s.lid && s.lid===r.id) || s.id===r.id; })[0];
  if (!sec) { try { localStorage.removeItem(RKEY); } catch(e){} return; }
  var d = P.done[sec.id] || {};
  var best = Math.max(d.pct||0, r.pct);
  d.pct = best; d.stars = starsFor(best); d.ts = r.ts || Date.now();
  P.done[sec.id] = d;
  saveP();
  try { localStorage.removeItem(RKEY); } catch(e){}
  reportToast = "Засчитано: " + sec.num + " " + (sec.lesson||"") + " — " + starsStr(d.stars) + " " + d.pct + "%";
}

function renderTrail(){
  var h = "";
  var done = doneBuilt(), total = PLAY.length;
  var pct = total ? Math.round(done/total*100) : 0;
  h += '<div class="head no-print">';
  h += '<div class="headrow"><div><h1>🏺 '+esc(COURSE.title)+'</h1><div class="sub">'+esc(COURSE.sub)+'</div></div>'+
       '<div class="headbtns"><button class="btn" id="btn-gloss" title="Словарь терминов">📖 Словарь</button>'+
       (DEMO?"":'<button class="btn teacher'+(P.teacher?" on":"")+'" id="btn-teacher" title="Режим учителя: все уроки открыты">🎓</button>')+'</div></div>';
  h += '<div class="progrow"><div class="bar"><i style="width:'+pct+'%"></i></div>'+
       '<div class="score">⭐ '+totalStars()+' · '+done+' из '+total+(DEMO?' бесплатных':' уроков')+(TESTER?' · 🎓 тестировщик':'')+'</div></div>';
  h += '</div>';
  if (DEMO && !TESTER){
    h += '<div class="demobanner">🆓 Это бесплатная демо-версия: открыт первый раздел и урок-игра. '+
      'Полный курс — <b>58 параграфов</b> от первобытных людей до падения Рима. '+
      '<a href="'+PAY_URL+'">Открыть полный курс →</a></div>';
  }
  if (reportToast) h += '<div class="toast show">🎉 '+esc(reportToast)+'</div>';

  COURSE.parts.forEach(function(part){
    h += '<div class="part"><div class="part-title">'+esc(part.title)+'</div>';
    part.chapters.forEach(function(ch){
      h += '<div class="chap-title">'+esc(ch.title)+'</div>';
      ch.sections.forEach(function(s){
        var d = P.done[s.id];
        var cls, dot, meta;
        if (DEMO && !TESTER && !FREESET[s.id] && !d){
          /* платный узел демо-версии */
          cls = "node pay"; dot = "💳";
          meta = '<span class="golink">Открыть курс →</span>';
        } else if (s.href || TOPICS[s.id]){
          if (d && d.pct >= PASS_PCT){
            cls = "node done"; dot = "✓";
            meta = '<span class="stars">'+starsStr(d.stars)+'</span><span class="pct">'+d.pct+"%</span>";
          } else if (isOpen(s.id)){
            cls = "node open"; dot = s.em || "▶";
            meta = '<span class="go">Пройти →</span>';
          } else {
            cls = "node locked"; dot = "🔒";
            meta = '<span class="locklbl">Сдай предыдущий урок</span>';
          }
        } else {
          cls = "node stub"; dot = s.num;
          meta = '<span class="stublbl">🎨 готовится</span>';
        }
        h += '<div class="'+cls+'" data-id="'+s.id+'">'+
          '<div class="dot">'+dot+'</div>'+
          '<div class="body"><b>'+esc(s.num)+'.</b> '+esc(s.title)+
          (s.href && s.lesson? '<span class="lesson-name"> · игра «'+esc(s.lesson)+'»</span>':"")+'</div>'+
          '<div class="meta">'+meta+'</div></div>';
      });
    });
    h += '</div>';
  });
  h += '<div class="foot no-print">Тропа по учебнику Ф.П. Коровкина «История древнего мира» (1984) · ' +
    '<a href="#" id="lnk-reset">Сбросить прогресс</a></div>';
  document.getElementById("app").innerHTML = h;

  var tb = document.getElementById("btn-teacher");
  if (tb) tb.onclick = teacherClick;
  document.getElementById("btn-gloss").onclick = function(){ openGloss(null); };
  document.getElementById("lnk-reset").onclick = function(ev){
    ev.preventDefault();
    if (confirm("Сбросить весь прогресс курса?")){ P.done = {}; saveP(); render(); }
  };
  var rows = document.querySelectorAll(".node");
  for (var i=0;i<rows.length;i++){
    rows[i].onclick = (function(row){
      return function(){
        var id = row.getAttribute("data-id");
        var s = FLAT.filter(function(x){ return x.id===id; })[0];
        if (!s) return;
        if (DEMO && !TESTER && (s.href || TOPICS[s.id]) && !FREESET[s.id] && !P.done[s.id]){
          location.href = PAY_URL; return;
        }
        if (TOPICS[s.id]){
          if (isOpen(s.id)) openTopic(s.id);
          else toast("🔒 Сначала сдай предыдущий урок — так тропа и работает!");
          return;
        }
        if (s.href && isOpen(s.id)){ location.href = s.href; return; }
        if (s.href && !isOpen(s.id)){ toast("🔒 Сначала сдай предыдущий урок — так тропа и работает!"); return; }
        toast("🎨 Этот параграф ещё готовится — следи за обновлениями курса!");
      };
    })(rows[i]);
  }
}

function teacherClick(){
  if (P.teacher){
    if (confirm("Выключить режим учителя?")){ P.teacher=false; saveP(); render(); }
    return;
  }
  var pw = prompt("Режим учителя. Введите пароль:");
  if (pw === null) return;
  if (pw === COURSE.teacherPassword){
    P.teacher = true; saveP();
    toast("🎓 Режим учителя включён — все уроки открыты.");
    render();
  } else if (pw !== ""){
    alert("Не тот пароль.");
  }
}

/* ================= СЛОВАРЬ ================= */
function glosFind(term){
  var t = norm(term);
  for (var i=0;i<GLOSSARY.length;i++){
    if (norm(GLOSSARY[i].t).indexOf(t)>=0 || t.indexOf(norm(GLOSSARY[i].t))>=0) return GLOSSARY[i];
  }
  /* грубое совпадение по первым буквам первого слова: «родовые общины» найдёт «Родовая община», «племена» — «Племя» */
  function stem(s){ var w = s.split(" ")[0]; return w.length>4 ? w.slice(0,4) : w; }
  var st = stem(t);
  if (st.length>=4){
    for (var j=0;j<GLOSSARY.length;j++){
      if (stem(norm(GLOSSARY[j].t))===st) return GLOSSARY[j];
    }
  }
  return null;
}
function openGloss(highlightTerm){
  var panel = document.getElementById("glosspanel");
  if (!panel){
    panel = document.createElement("div");
    panel.id = "glosspanel";
    panel.className = "gloss";
    document.body.appendChild(panel);
  }
  panel.style.display = "flex"; /* flex, а не block: иначе gloss-list не сжимается и не листается */
  var items = GLOSSARY.slice().sort(function(a,b){ return a.t.localeCompare(b.t,"ru"); });
  var h = '<div class="gloss-head"><b>📖 Словарь курса</b><button class="btn" id="gloss-close">✕ Закрыть</button></div>'+
    '<input class="gloss-search" id="gloss-search" placeholder="Поиск термина…">'+
    '<div class="gloss-list" id="gloss-list">';
  items.forEach(function(g,gi){
    h += '<div class="gloss-item'+(highlightTerm && norm(g.t)===norm(highlightTerm)?" hi":"")+'" data-gi="'+gi+'"><b>'+esc(g.t)+'</b><div>'+esc(g.d)+'</div></div>';
  });
  h += '</div>';
  panel.innerHTML = h;
  document.getElementById("gloss-close").onclick = function(){ panel.style.display="none"; };
  if (!panel._esc){ /* Esc тоже закрывает словарь */
    panel._esc = true;
    document.addEventListener("keydown", function(ev){
      if (ev.key==="Escape" && panel.style.display!=="none") panel.style.display="none";
    });
  }
  document.getElementById("gloss-search").oninput = function(){
    var q = norm(this.value);
    var rows = panel.querySelectorAll(".gloss-item");
    for (var i=0;i<rows.length;i++){
      var gi = rows[i].getAttribute("data-gi");
      var hit = norm(GLOSSARY[gi].t+" "+GLOSSARY[gi].d).indexOf(q)>=0;
      rows[i].style.display = hit ? "" : "none";
    }
  };
  if (highlightTerm){
    var hi = panel.querySelector(".gloss-item.hi");
    if (hi) hi.scrollIntoView({block:"center"});
  }
}
function bindTterms(root){
  var spans = (root||document).querySelectorAll(".tterm");
  for (var i=0;i<spans.length;i++){
    spans[i].onclick = (function(sp){ return function(){ openGloss(sp.getAttribute("data-g")); }; })(spans[i]);
  }
}
/* оборачивает термины: явная <tm>разметка</tm> + автопоиск терминов из GLOSSARY */
function markTerms(html){
  var out = String(html).replace(/<tm>([^<]+)<\/tm>/g, function(_, term){
    return '<span class="tterm" data-g="'+term+'">'+term+'</span>';
  });
  GLOSSARY.forEach(function(g){
    var t = g.t;
    if (t.length<4) return;
    var re = new RegExp("(?<![\\w>\"])" + t.replace(/[.*+?^${}()|[\]\\]/g,"\\$&") + "(?![\\w<])","g");
    out = out.replace(re, '<span class="tterm" data-g="'+t+'">'+t+'</span>');
  });
  return out;
}

/* ================= УРОК-ТЕМА ================= */
var T = null; // состояние открытого урока
function openTopic(sid){
  var tp = TOPICS[sid];
  T = { sid:sid, tp:tp, mode:"theory", page:0, list:null, qi:0, solved:[], qstate:{} };
  render();
  window.scrollTo(0,0);
}
function toTrail(){ T = null; reportToast = null; render(); window.scrollTo(0,0); }

function buildTest(tp, sid){
  /* тестировщику: все вопросы темы по порядку */
  var list = (TESTER ? tp.questions.slice() : shuffle(tp.questions.slice())).map(function(q){
    var c = JSON.parse(JSON.stringify(q));
    c._rev = false;
    if (c.type==="choice" || c.type==="tf"){
      if (c.type==="tf") c.opts = [{t:"Верно", ok:!!c.ans},{t:"Неверно", ok:!c.ans}];
      else c.opts = c.opts.map(function(o){ return {t:o.t, ok:!!o.ok, fb:o.fb}; });
      c._order = shuffle(c.opts.map(function(_,i){ return i; }));
    }
    if (c.type==="ordering" || c.type==="timeline"){
      if (c.items.length && typeof c.items[0]==="string") c.items = c.items.map(function(s){ return {t:s}; });
      c._order = shuffle(c.items.map(function(_,i){ return i; }));
    }
    if (c.type==="match"){ c._right = shuffle(c.pairs.map(function(_,i){ return i; })); }
    if (c.type==="sentence"){ c._order = shuffle(c.words.map(function(_,i){ return i; })); }
if (c.type==="syllables"){ if (!c.words){ c.words = c.parts.concat(c.decoys||[]); c.ans = c.parts.join(" "); } c._order = shuffle(c.words.map(function(_,i){ return i; })); }
    if (c.type==="why"){ c._order = shuffle(c.items.map(function(_,i){ return i; })); }
    return c;
  });
  /* повторения из уже сданных тем — до 5 вопросов (тестировщику не подмешиваем) */
  if (!TESTER) {
  var pool = [];
  FLAT.forEach(function(s){
    if (s.id!==sid && P.done[s.id] && TOPICS[s.id]) pool = pool.concat(TOPICS[s.id].questions);
  });
  shuffle(pool).slice(0,5).forEach(function(q){
    var c = JSON.parse(JSON.stringify(q));
    c._rev = true;
    if (c.type==="choice"){
      c.opts = c.opts.map(function(o){ return {t:o.t, ok:!!o.ok, fb:o.fb}; });
      c._order = shuffle(c.opts.map(function(_,i){ return i; }));
    }
    if (c.type==="tf"){ c.opts = [{t:"Верно", ok:!!c.ans},{t:"Неверно", ok:!c.ans}]; c._order = shuffle([0,1]); }
    if (c.type==="ordering" || c.type==="timeline"){ if (c.items.length && typeof c.items[0]==="string") c.items = c.items.map(function(s){ return {t:s}; }); c._order = shuffle(c.items.map(function(_,i){ return i; })); }
    if (c.type==="match"){ c._right = shuffle(c.pairs.map(function(_,i){ return i; })); }
    if (c.type==="sentence"){ c._order = shuffle(c.words.map(function(_,i){ return i; })); }
if (c.type==="syllables"){ if (!c.words){ c.words = c.parts.concat(c.decoys||[]); c.ans = c.parts.join(" "); } c._order = shuffle(c.words.map(function(_,i){ return i; })); }
    /* подмешать внутрь списка, а не в конец */
    list.splice(Math.floor(Math.random()*(list.length+1)), 0, c);
  });
  }
  return list;
}

function renderTopic(){
  var tp = T.tp, s = FLAT.filter(function(x){ return x.id===T.sid; })[0];
  var h = '<div class="lessonhead no-print"><button class="btn" id="back-trail">← На тропу</button>'+
    '<div class="ltitle"><b>'+esc(tp.num||s.num)+'.</b> '+esc(tp.title)+'</div>'+
    '<button class="btn" id="lbtn-gloss">📖 Словарь</button></div>';

  if (T.mode==="theory"){
    var pg = tp.pages[T.page];
    h += '<div class="pagehead"><span class="pgem">'+(pg.icon||"📖")+'</span> <b>'+esc(pg.title)+'</b></div>';
    h += '<div class="pagebody">';
    (pg.blocks||[]).forEach(function(b){
      if (b.t==="p") h += '<p class="tp">'+markTerms(b.html)+'</p>';
      else if (b.t==="list"){ h += '<ul class="tlist">'; b.items.forEach(function(it){ h += '<li>'+markTerms(it)+'</li>'; }); h += '</ul>'; }
      else if (b.t==="fact") h += '<div class="tfact">'+markTerms(b.html)+'</div>';
      else if (b.t==="quote") h += '<div class="tquote">«'+esc(b.text)+'»<div class="qsrc">— '+esc(b.src||"")+'</div></div>';
      else if (b.t==="tl"){ /* лента времени: этапы с эмодзи — на них потом опираются вопросы-цепочки */
        h += '<div class="tline">';
        (b.items||[]).forEach(function(it){
          h += '<div class="tline-item"><div class="tline-em">'+(it.em||"•")+'</div><div class="tline-body">'+
            (it.y?'<div class="tline-y">'+esc(it.y)+'</div>':'')+
            '<div class="tline-t">'+esc(it.t)+'</div>'+
            (it.d?'<div class="tline-d">'+esc(it.d)+'</div>':'')+
          '</div></div>';
        });
        h += '</div>';
      }
      else if (b.t==="img") h += '<figure class="tfig"><img src="'+b.src+'" alt=""><figcaption>'+esc(b.cap||"")+'</figcaption></figure>';
    });
    h += '</div>';
    var last = T.page >= tp.pages.length-1;
    h += '<div class="pagerow">'+
      '<button class="btn" id="pg-prev"'+(T.page===0?" disabled":"")+'>← Назад</button>'+
      '<span class="pgnum">Страница '+(T.page+1)+' из '+tp.pages.length+'</span>'+
      (last ? '<button class="btnbig" id="to-test">✅ Пройти тест →</button>' :
              '<button class="btn" id="pg-next">Вперёд →</button>')+
      '</div>';
    if (!last) h += '<div class="pagerow2"><button class="btnsec" id="to-test-early">✅ Сразу к тесту</button></div>';
  }
  else if (T.mode==="test"){
    var q = T.list[T.qi];
    var solvedN = T.solved.filter(Boolean).length;
    h += '<div class="testhead"><div class="bar"><i style="width:'+Math.round(T.qi/T.list.length*100)+'%"></i></div>'+
      '<span class="qcount">Вопрос '+(T.qi+1)+' из '+T.list.length+' · решено '+solvedN+'</span></div>';
    h += qHtml(q, T.qi);
    h += '<div class="qnav"><button class="btnsec" id="q-skip">Пропустить →</button></div>';
  }
  else { /* result */
    var total = T.list.length;
    var solvedN = T.solved.filter(Boolean).length;
    var pct = Math.round(solvedN/total*100);
    var st = starsFor(pct);
    var d = P.done[T.sid] || {};
    var best = Math.max(d.pct||0, pct);
    d.pct = best; d.stars = starsFor(best); d.ts = Date.now();
    P.done[T.sid] = d; saveP();
    var verdict = st===3 ? "🌟 Блестяще — тема твоя!" : st===2 ? "👍 Хорошо! До трёх звёзд — совсем чуть-чуть." : st===1 ? "Начало положено. Пройди тест ещё раз!" : "Пройди тест ещё раз — всё получится!";
    if (pct < PASS_PCT) verdict += '<br><span class="locklbl">🔒 Для перехода к следующему уроку нужно минимум '+PASS_PCT+'%. Пройди тест ещё раз!</span>';
    h += '<div class="result"><div class="bigstars">'+(st?starsStr(st):"☆☆☆")+'</div>'+
      '<div class="bigpct">'+pct+'%</div>'+
      '<div class="verdict">'+verdict+(d.pct>pct?'<br><span class="bestline">Лучший результат: '+d.pct+'%</span>':"")+'</div>'+
      '<div class="navrow2"><button class="btn" id="res-retry">🔄 Пройти ещё раз</button>'+
      '<button class="btnbig" id="res-trail">На тропу →</button></div>'+
      (DEMO?'<div class="demobanner">🎁 Это была бесплатная часть курса. Полный курс — <b>58 параграфов</b>, тесты, карты и уроки-игры. <a href="'+PAY_URL+'">Открыть полный курс →</a></div>':"")+'</div>';
  }
  document.getElementById("app").innerHTML = h;

  document.getElementById("back-trail").onclick = toTrail;
  document.getElementById("lbtn-gloss").onclick = function(){ openGloss(null); };

  if (T.mode==="theory"){
    bindTterms(document.getElementById("app"));
    var prev = document.getElementById("pg-prev");
    if (prev) prev.onclick = function(){ T.page--; render(); window.scrollTo(0,0); };
    var next = document.getElementById("pg-next");
    if (next) next.onclick = function(){ T.page++; render(); window.scrollTo(0,0); };
    var tt = document.getElementById("to-test");
    if (tt) tt.onclick = startTest;
    var te = document.getElementById("to-test-early");
    if (te) te.onclick = startTest;
  }
  else if (T.mode==="test"){
    bindQuestion(q, T.qi);
    document.getElementById("q-skip").onclick = function(){
      T.qi++;
      if (T.qi>=T.list.length){ T.mode="result"; }
      T.qstate = {};
      render(); window.scrollTo(0,0);
    };
  }
  else {
    var rr = document.getElementById("res-retry");
    if (rr) rr.onclick = function(){ startTest(); };
    var rt = document.getElementById("res-trail");
    if (rt) rt.onclick = toTrail;
  }
}

function startTest(){
  T.mode = "test";
  T.list = buildTest(T.tp, T.sid);
  T.qi = 0; T.solved = T.list.map(function(){ return false; }); T.qstate = {};
  render(); window.scrollTo(0,0);
}

/* ================= ЗАДАНИЯ ================= */
function qHtml(q, idx){
  var h = '<div class="qcard">';
  h += '<p class="qq">'+esc(q.q)+'</p>';
  if (q.type==="choice" || q.type==="tf"){
    var st = T.qstate;
    (q._order||q.opts.map(function(_,i){return i;})).forEach(function(oi){
      var o = q.opts[oi];
      var cls = "opt";
      if (st.solvedThis && o.ok) cls += " good";
      if ((st.wrong||[]).indexOf(oi)>=0) cls += " bad";
      var dis = st.solvedThis || (st.wrong||[]).indexOf(oi)>=0;
      h += '<button class="'+cls+'" data-oi="'+oi+'" '+(dis?"disabled":"")+'>'+esc(o.t)+'</button>';
    });
    h += '<div class="fb" id="qfb"></div>';
  }
  else if (q.type==="input"){
    var st = T.qstate;
    h += '<div class="inputrow"><input class="qinput" id="qinput" placeholder="Впиши ответ…" value="'+esc(st.value||"")+'">'+
      '<button class="btnbig" id="qinput-ok">Ответить</button></div>';
    if (st.hintShown){
      var a0 = q.acc[0];
      var hw = /^\d+$/.test(a0) ? ["Первая цифра","цифр"] : /\d/.test(a0) ? ["Первый знак","знаков"] : ["Первая буква","букв"];
      h += '<div class="hintbox">'+hw[0]+': «'+esc(a0[0].toUpperCase())+'», '+hw[1]+': '+a0.length+'</div>';
    }
    h += '<button class="btnhint" id="qinput-hint">💡 Подсказка</button>';
    h += '<div class="fb" id="qfb"></div>';
  }
  else if (q.type==="match"){
    var st = T.qstate;
    h += '<div class="instr">Нажми слово слева, затем его значение справа.</div><div class="matchcols">';
    h += '<div class="mcol">';
    q.pairs.forEach(function(p,li){
      var matched = st.matched && st.matched[li]!==undefined;
      var sel = st.selLeft===li;
      h += '<button class="mitem'+(matched?" good":sel?" sel":"")+'" data-li="'+li+'" '+(matched?"disabled":"")+'>'+esc(p[0])+'</button>';
    });
    h += '</div><div class="mcol">';
    q._right.forEach(function(ri){
      var matched = false, ml = -1;
      if (st.matched) for (var k in st.matched){ if (st.matched[k]===ri){ matched=true; ml=+k; } }
      h += '<button class="mitem'+(matched?" good":"")+'" data-ri="'+ri+'" '+(matched?"disabled":"")+'>'+esc(q.pairs[ri][1])+'</button>';
    });
    h += '</div></div><div class="fb" id="qfb"></div>';
  }
  else if (q.type==="ordering" || q.type==="timeline"){
    var st = T.qstate;
    var inSeq = {};
    (st.seq||[]).forEach(function(i){ inSeq[i]=true; });
    function chipInn(it, isTl){
      return (isTl?'<b class="y">'+esc(it.y)+'</b> ':"")+
        (it.em?'<span class="em">'+it.em+'</span> ':"")+esc(it.t);
    }
    h += '<div class="instr">Нажимай карточки по одной, в правильном порядке: каждая встанет в цепочку под своим номером. Затем «Проверить». Ошиблись — нажми на карточку в цепочке, и она вернётся вниз.</div>';
    h += '<div class="seqstrip ord" id="seqstrip">';
    (st.seq||[]).forEach(function(i,k){
      var it = q.items[i];
      h += '<span class="chip" data-un="'+k+'"'+(q.type==="timeline"?' data-year="1"':'')+'><i class="pos">'+(k+1)+'</i>'+chipInn(it,q.type==="timeline")+'</span>';
    });
    if (!(st.seq||[]).length) h += '<span class="tray-label">Цепочка пуста — нажимай карточки ниже по порядку</span>';
    h += '</div>';
    h += '<div class="tray ord">';
    q._order.forEach(function(i){
      if (!inSeq[i]){
        var it = q.items[i];
        h += '<span class="chip" data-pick="'+i+'">'+chipInn(it,q.type==="timeline")+'</span>';
      }
    });
    h += '</div><div class="navrow2"><button class="checkbtn" id="ord-check">✔ Проверить</button>'+
      '<button class="btnhint" id="ord-reset">↺ Заново</button></div><div class="fb" id="qfb"></div>';
  }
  else if (q.type==="sentence" || q.type==="syllables"){
    var st = T.qstate;
    var used = {};
    (st.seq||[]).forEach(function(i){ used[i]=true; });
    h += '<div class="seqstrip" id="seqstrip">';
    (st.seq||[]).forEach(function(i){
      h += '<span class="chip" data-un="'+k0(i,st)+'">'+esc(q.words[i])+'</span>';
    });
    function k0(i, stt){ return stt.seq.indexOf(i); }
    if (!(st.seq||[]).length) h += '<span class="tray-label">'+(q.type==="syllables"?"Собери слово из слогов — лишние слоги не нужны":"Нажимай слова по порядку")+'</span>';
    h += '</div><div class="tray">';
    q._order.forEach(function(i){
      if (!used[i]) h += '<span class="chip" data-pick="'+i+'">'+esc(q.words[i])+'</span>';
    });
    h += '</div><div class="navrow2"><button class="checkbtn" id="ord-check">✔ Проверить</button>'+
      '<button class="btnhint" id="ord-reset">↺ Заново</button></div><div class="fb" id="qfb"></div>';
  }
  else if (q.type==="why"){
    var st = T.qstate;
    h += '<div class="instr">Нажми карточку, затем корзину.</div><div class="tray">';
    var placed = st.placed || {};
    q._order.forEach(function(i){
      if (placed[i]===undefined) h += '<span class="chip" data-wi="'+i+'">'+esc(q.items[i].t)+'</span>';
    });
    h += '</div><div class="bins">';
    q.cats.forEach(function(c){
      h += '<div class="bin" data-cat="'+c.id+'"><div class="bin-title">'+(c.em||"🗂")+" "+esc(c.t)+'</div><div class="bin-inner">';
      q.items.forEach(function(it,i){
        if (placed[i]===c.id) h += '<span class="chip">✓ '+esc(it.t)+'</span>';
      });
      h += '</div></div>';
    });
    h += '</div><div class="fb" id="qfb"></div>';
  }
  else if (q.type==="map"){
    var st = T.qstate;
    var spots = q.spots;
    var target = spots[st.targetIdx||0];
    h += '<div class="instr">Нажми на карте: <b>'+(target? esc(target.label):"всё найдено!")+'</b> ('+((st.found||[]).length+1)+' из '+spots.length+')</div>';
    h += '<div class="mapwrap" id="mapwrap"><img id="qmap" src="'+q.img+'" alt="">';
    (st.found||[]).forEach(function(fi){
      var sp = spots[fi];
      h += '<div class="spot" style="left:'+sp.x+'%;top:'+sp.y+'%">✓</div>';
    });
    (st.misses||[]).slice(-4).forEach(function(m){
      h += '<div class="miss" style="left:'+m.x+'%;top:'+m.y+'%"></div>';
    });
    h += '</div><div class="fb" id="qfb"></div>';
  }
  h += '</div>';
  return h;
}

function setFb(good, text){
  var el = document.getElementById("qfb");
  if (el){ el.className = "fb show "+(good?"good":"bad"); el.innerHTML = text; }
}

function bindQuestion(q, idx){
  var st = T.qstate;
  if (q.type==="choice" || q.type==="tf"){
    var opts = document.querySelectorAll(".opt");
    for (var i=0;i<opts.length;i++){
      opts[i].onclick = (function(btn){
        return function(){
          var oi = +btn.getAttribute("data-oi");
          var o = q.opts[oi];
          if (o.ok){
            st.solvedThis = true;
            T.solved[idx] = true;
            render();
            setFb(true, "✅ "+(o.fb||"Верно!"));
            nextBtn("Следующий вопрос →");
          } else {
            st.wrong = st.wrong||[]; if (st.wrong.indexOf(oi)<0) st.wrong.push(oi);
            render();
            /* неверный выбор не раскрывает ответ: показываем направление мысли (fb варианта или hint вопроса) */
            setFb(false, "❌ "+(o.fb || q.hint || "Не то. Подумай ещё — в теории этой темы есть ответ."));
          }
        };
      })(opts[i]);
    }
  }
  else if (q.type==="input"){
    var inp = document.getElementById("qinput");
    inp.oninput = function(){ st.value = this.value; };
    inp.onkeydown = function(ev){ if (ev.key==="Enter") check(); };
    function check(){
      var v = norm(inp.value);
      var ok = (q.acc||[]).some(function(a){ return norm(a)===v; });
      if (ok){
        st.ok = true; T.solved[idx] = true;
        setFb(true, "✅ "+(q.why||"Верно!"));
        nextBtn("Следующий вопрос →");
      } else {
        st.tries = (st.tries||0)+1;
        var msg = "❌ Не то. "+(q.hint ? q.hint+" " : "");
        msg += st.tries>=2 ? "Возьми 💡 подсказку — она покажет первую букву и число знаков." : "Подумай ещё и попробуй снова.";
        setFb(false, msg);
      }
    }
    document.getElementById("qinput-ok").onclick = check;
    document.getElementById("qinput-hint").onclick = function(){ st.hintShown = true; render(); };
  }
  else if (q.type==="match"){
    var lefts = document.querySelectorAll('.mitem[data-li]');
    for (var i=0;i<lefts.length;i++){
      lefts[i].onclick = (function(btn){
        return function(){ st.selLeft = +btn.getAttribute("data-li"); render(); };
      })(lefts[i]);
    }
    var rights = document.querySelectorAll('.mitem[data-ri]');
    for (var j=0;j<rights.length;j++){
      rights[j].onclick = (function(btn){
        return function(){
          if (st.selLeft===null || st.selLeft===undefined) { setFb(false, "Сначала нажми слово слева."); return; }
          var ri = +btn.getAttribute("data-ri"), li = st.selLeft;
          st.matched = st.matched || {};
          if (q.pairs[li][1]===q.pairs[ri][1]){
            st.matched[li]=ri; st.selLeft=null;
            render();
            setFb(true, "✅ Верно!");
            if (Object.keys(st.matched).length===q.pairs.length){
              T.solved[idx] = true;
              setFb(true, "✅ Все пары верно! "+(q.why||""));
              nextBtn("Следующий вопрос →");
            }
          } else {
            st.selLeft=null;
            render();
            setFb(false, "❌ Не эта пара. "+(q.hint || "Подумай, к чему слово по смыслу относится, и найди ему пару."));
          }
        };
      })(rights[j]);
    }
  }
  else if (q.type==="ordering" || q.type==="timeline" || q.type==="sentence" || q.type==="syllables"){
    var picks = document.querySelectorAll('.chip[data-pick]');
    for (var i2=0;i2<picks.length;i2++){
      picks[i2].onclick = (function(btn){
        return function(){ st.seq = st.seq||[]; st.seq.push(+btn.getAttribute("data-pick")); render(); };
      })(picks[i2]);
    }
    var uns = document.querySelectorAll('.chip[data-un]');
    for (var j2=0;j2<uns.length;j2++){
      uns[j2].onclick = (function(btn){
        return function(){ st.seq.splice(+btn.getAttribute("data-un"),1); render(); };
      })(uns[j2]);
    }
    document.getElementById("ord-reset").onclick = function(){ st.seq = []; setFb(null,""); render(); };
    document.getElementById("ord-check").onclick = function(){
      var seq = st.seq||[];
      var ok;
      if (q.type==="sentence" || q.type==="syllables"){
        ok = norm(seq.map(function(i){ return q.words[i]; }).join(" "))===norm(q.ans);
      } else {
        ok = seq.length===q.items.length && seq.every(function(v,k){ return v===k; });
      }
      if (ok){
        T.solved[idx] = true;
        setFb(true, "✅ Верно! "+(q.why||""));
        nextBtn("Следующий вопрос →");
        var nb = document.getElementById("qnext");
        if (nb) nb.focus();
      } else {
        /* не называем правильный порядок — показываем, сколько карточек уже на своих местах, и направление мысли */
        var msg = "❌ ";
        if (q.type==="ordering" || q.type==="timeline"){
          var fixed = 0;
          seq.forEach(function(v,k){ if (v===k) fixed++; });
          if (seq.length<q.items.length) msg += "В цепочке пока не все карточки. ";
          msg += "На своих местах: "+fixed+" из "+q.items.length+". ";
        }
        msg += q.hint ? q.hint : (q.type==="syllables" ? "Проверь слоги ещё раз." : "Подумай, что было самым ранним, и поправь цепочку.");
        setFb(false, msg);
      }
    };
  }
  else if (q.type==="why"){
    var chips = document.querySelectorAll('.chip[data-wi]');
    for (var i3=0;i3<chips.length;i3++){
      chips[i3].onclick = (function(btn){
        return function(){ st.selItem = +btn.getAttribute("data-wi"); render(); };
      })(chips[i3]);
    }
    var bins = document.querySelectorAll('.bin[data-cat]');
    for (var j3=0;j3<bins.length;j3++){
      bins[j3].onclick = (function(bin){
        return function(){
          if (st.selItem===undefined || st.selItem===null) { setFb(false, "Сначала нажми карточку."); return; }
          var ii = st.selItem, it = q.items[ii];
          st.placed = st.placed || {};
          if (it.c===bin.getAttribute("data-cat")){
            st.placed[ii]=it.c; st.selItem=null;
            render();
            setFb(true, "✅ "+(it.why||"Верно!"));
            if (q.items.every(function(x,k){ return st.placed[k]!==undefined; })){
              T.solved[idx] = true;
              nextBtn("Следующий вопрос →");
            }
          } else {
            st.selItem=null;
            render();
            /* не раскрываем правильную корзину: даём направление (поле no у карточки или hint вопроса) */
            setFb(false, "❌ Не в эту корзину. "+(it.no || q.hint || "Подумай, к какой группе это относится по смыслу."));
          }
        };
      })(bins[j3]);
    }
  }
  else if (q.type==="map"){
    var img = document.getElementById("qmap");
    img.onclick = function(ev){
      if (!img.naturalWidth){ setFb(false, "Карта ещё загружается — секунду!"); return; }
      var r = img.getBoundingClientRect();
      var fx = (ev.clientX-r.left)/r.width*100;
      var fy = (ev.clientY-r.top)/r.height*100;
      var spots = q.spots;
      var best=-1, bd=1e9;
      for (var i=0;i<spots.length;i++){
        var dx=fx-spots[i].x, dy=fy-spots[i].y;
        var dd = Math.sqrt(dx*dx*(spots[i].r>0?1:1) + dy*dy*0.7);
        if (dd<bd){ bd=dd; best=i; }
      }
      if (best>=0 && bd<=spots[best].r+2){
        st.found = st.found||[];
        if (st.found.indexOf(best)<0){
          st.found.push(best);
          if (spots[best].label===spots[st.targetIdx||0].label){
            st.targetIdx = (st.targetIdx||0)+1;
          }
        }
        st.misses = [];
        render();
        if ((st.found.length)>=spots.length){
          T.solved[idx] = true;
          setFb(true, "✅ Все объекты найдены! "+(spots[st.targetIdx-1]?spots[st.targetIdx-1].why:""));
          nextBtn("Следующий вопрос →");
        } else {
          setFb(true, "✅ Найдено: «"+spots[best].label+"»");
        }
      } else {
        st.misses = st.misses||[];
        st.misses.push({x:fx,y:fy});
        render();
        /* мимо — но не называем место: даём направление (dir искомой точки или hint вопроса) */
        var tg = spots[st.targetIdx||0];
        setFb(false, "Мимо. "+(tg && tg.dir ? tg.dir : (q.hint || "Ищи внимательнее!")));
      }
    };
  }
}
function nextBtn(label){
  var el = document.getElementById("qfb");
  if (!el) return;
  var b = document.createElement("button");
  b.className = "btnbig"; b.id = "qnext"; b.textContent = label;
  b.onclick = function(){
    T.qi++;
    if (T.qi>=T.list.length){ T.mode="result"; }
    T.qstate = {};
    render(); window.scrollTo(0,0);
  };
  el.appendChild(document.createElement("br"));
  el.appendChild(b);
}

/* ================= СТАРТ ================= */
var V = "trail";
function render(){
  if (V==="trail" || !T) renderTrail();
  else renderTopic();
}
/* openTopic должен переключать V */
(function(){
  var old = openTopic;
  openTopic = function(sid){ V = "topic"; old(sid); };
  var oldTrail = toTrail;
  toTrail = function(){ V = "trail"; oldTrail(); };
})();

processReport();
render();

/* ---------- сменить код доступа ----------
   Кнопка поднята на bottom:60px: в углу (bottom:12px) стоит кнопка «на главную
   сайта» (в start.html и bogi.html; в платном курсе она вшивается при сборке). */
(function () {
  function addCodeBtn() {
    if (location.protocol === "file:") return; // локальная версия — коды не нужны
    var b = document.createElement("button");
    b.textContent = "\uD83D\uDD11";
    b.title = "Сменить код доступа";
    b.setAttribute("aria-label", "Сменить код доступа");
    b.style.cssText = "position:fixed;left:12px;bottom:60px;z-index:2147483000;width:40px;height:40px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.93);border:1.5px solid #d3e0f2;border-radius:50%;box-shadow:0 3px 12px rgba(20,40,80,.2);font-size:17px;line-height:1;cursor:pointer;padding:0";
    b.addEventListener("click", function () {
      if (!window.confirm("Ввести другой код доступа? Прогресс курса сохранится.")) return;
      try {
        localStorage.removeItem("pw-istoriya-5-code");
        localStorage.removeItem("pw-istoriya-5-ver");
      } catch (e) {}
      location.href = "./";
    });
    document.body.appendChild(b);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addCodeBtn);
  else addCodeBtn();
})();
