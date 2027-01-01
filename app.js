/* منصة لامي التعليمية للقدرات والتحصيلي — تطبيق هجين (ويب + أندرويد + آيفون) */
'use strict';

/* ========== أدوات عامة ========== */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app');
const LS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
const LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ'];
const today = () => new Date().toISOString().slice(0, 10);
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const safeUrl = u => { u = String(u ?? '').trim(); return /^(https?:\/\/|\.?\/|[\w-]+\.(png|jpe?g|svg|webp|gif|pdf|mp4)$)/i.test(u) && !/^\s*(javascript|data|vbscript):/i.test(u) ? u : ''; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

/* ========== الحالة ========== */
const DEF = {
  profile: null, done: {}, ans: {}, mistakes: {}, marks: [], history: [], days: {}, level: null,
  settings: { dark: false, hindi: true, fs: 16, remindOn: false, remind: '20:00' }
};
let S = Object.assign(JSON.parse(JSON.stringify(DEF)), LS.get('lamy_state', {}));
S.settings = Object.assign({}, DEF.settings, S.settings || {});
const save = () => LS.set('lamy_state', S);

let C = null;      // المحتوى
let X = null;      // جلسة الاختبار الحالية
let timerId = null;

/* ========== الأرقام الهندية والرياضيات ========== */
function H(s) {
  s = String(s ?? '');
  if (!S.settings.hindi) return s;
  return s.replace(/(\d)\.(\d)/g, '$1٫$2').replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]).replace(/%/g, '٪');
}
function math(s) {
  let t = H(esc(s)).replace(/\\times/g, '×').replace(/\\div/g, '÷').replace(/\\pi/g, 'π');
  let prev;
  do {
    prev = t;
    t = t.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '<span class="frac"><span>$1</span><span>$2</span></span>');
    t = t.replace(/\\sqrt\{([^{}]*)\}/g, '<span class="sqrt"><span class="rad">√</span><span class="rc">$1</span></span>');
    t = t.replace(/([0-9٠-٩.٫a-zA-Z\u0621-\u064A)°]+)\^\{([^{}]*)\}/g, '<span class="pow"><span>$1</span><sup>$2</sup></span>');
    t = t.replace(/\^\{([^{}]*)\}/g, '<sup>$1</sup>');
    t = t.replace(/_\{([^{}]*)\}/g, '<sub>$1</sub>');
  } while (t !== prev);
  return `<span class="m">${t}</span>`;
}

/* ========== تحميل المحتوى ========== */
async function loadContent() {
  const draft = LS.get('lamy_content_draft', null);
  // هيكل تحميل يظهر فقط إذا تجاوز التحميل ثانية (بدون وميض في التحميل السريع)
  const skelT = setTimeout(() => { if (!app.children.length) app.innerHTML = SKELETON; }, 1000);
  const getJSON = async u => { const r = await fetch(u, u.includes('?') ? undefined : { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); return r.json(); };
  const LOCAL_URL = new URL('content.json', location.href).href;
  // نفس رابط المحتوى البعيد المحفوظ في الإعدادات؛ نعرفه من آخر محتوى محمَّل حتى نطلب الملفين معاً
  const known = LS.get('lamy_remote_url', null);
  const same = u => { try { const x = new URL(u, location.href); x.search = ''; return x.href === LOCAL_URL; } catch { return false; } };
  const fresh = u => u + (u.includes('?') ? '&' : '?') + 't=' + Date.now();
  let local = null, remote = null, url = known;
  if (url && same(url)) {
    // الرابط البعيد هو ملف المحتوى نفسه: طلب واحد حديث (يتجاوز ذاكرة الـCDN) بدل تنزيل الملف مرتين
    try { local = remote = await getJSON(fresh(url)); } catch { try { local = await getJSON('content.json'); } catch {} }
  } else {
    // ملفان مختلفان: نطلبهما معاً بالتوازي
    const [l, r] = await Promise.allSettled([url ? getJSON('content.json') : getJSON(fresh(LOCAL_URL)).catch(() => getJSON('content.json')), url ? getJSON(fresh(url)) : Promise.reject()]);
    local = l.status === 'fulfilled' ? l.value : null;
    remote = r.status === 'fulfilled' ? r.value : null;
    const lu = local?.settings?.remoteContentUrl;
    if (!url && lu) { url = lu; if (same(lu)) remote = local; else { try { remote = await getJSON(fresh(lu)); } catch {} } }
    if (url && !remote) remote = LS.get('lamy_remote_cache', null);
  }
  const ru = (remote || local)?.settings?.remoteContentUrl;
  if (ru) LS.set('lamy_remote_url', ru); else LS.del('lamy_remote_url');
  // نسخة احتياطية للعمل دون إنترنت: عامل الخدمة يكفي حين يكون فعّالاً (يحرر ~٢٫٧ ميجا من التخزين المحلي)،
  // ونُبقي النسخة المحلية حيث لا يتوفر (مثل WKWebView في تطبيق الآيفون) أو حين يكون الملف البعيد مختلفاً
  if (remote && ru && (!same(ru) || !navigator.serviceWorker?.controller)) LS.set('lamy_remote_cache', remote);
  else if (remote) LS.del('lamy_remote_cache');
  clearTimeout(skelT);
  C = draft || remote || local || LS.get('lamy_remote_cache', null);
  if (!C) { app.innerHTML = '<div class="empty"><div class="ic">📡</div>تعذّر تحميل المحتوى. تأكد من الاتصال ثم أعد فتح التطبيق.</div>'; return false; }
  C.questions ||= []; C.tests ||= []; C.tricks ||= []; C.pdfs ||= []; C.tracks ||= [];
  return true;
}
const saveDraft = () => { LS.set('lamy_content_draft', C); };

/* ========== استعلامات المحتوى ========== */
const track = id => C.tracks.find(t => t.id === id);
const section = (t, s) => track(t)?.sections.find(x => x.id === s);
const allLessons = () => C.tracks.flatMap(t => t.sections.flatMap(s => s.units.flatMap(u => u.lessons.map(l => ({ ...l, track: t.id, section: s.id, unit: u.id, unitName: u.name, sectionName: s.name, trackName: t.name })))));
const lessonById = id => allLessons().find(l => l.id === id);
let _qIdx = null, _qArr = null;
const qById = id => {
  const a = C.questions;
  if (_qArr !== a || !_qIdx) { _qArr = a; _qIdx = new Map(); a.forEach((q, i) => _qIdx.set(q.id, i)); }
  const i = _qIdx.get(id), q = i == null ? undefined : a[i];
  if (q && q.id === id) return q;
  // تغيّرت المصفوفة (تحرير المعلم): نعيد البناء ونرجع لنفس نتيجة البحث الخطي
  _qIdx = null; const f = a.find(x => x.id === id); return f;
};
const topicsOf = (t, s) => [...new Set(C.questions.filter(q => (!t || q.track === t) && (!s || q.section === s)).map(q => q.topic).filter(Boolean))];
function pickQs(pick = {}, count = 10) {
  let pool = C.questions.filter(q =>
    (!pick.track || q.track === pick.track) && (!pick.section || q.section === pick.section) &&
    (!pick.topic || q.topic === pick.topic) && (!pick.recurring || q.recurring));
  if (pick.filter === 'new') pool = pool.filter(q => !S.ans[q.id]);
  if (pick.filter === 'mistakes') pool = pool.filter(q => S.mistakes[q.id]);
  if (pick.filter === 'marks') pool = pool.filter(q => S.marks.includes(q.id));
  // الأسئلة المتكررة أولاً ثم الباقي
  pool = shuffle(pool).sort((a, b) => (b.recurring ? 1 : 0) - (a.recurring ? 1 : 0));
  return shuffle(pool.slice(0, count)).map(q => q.id);
}

/* ========== الإحصائيات ========== */
function streak() {
  let n = 0; const d = new Date();
  if (!S.days[today()]) d.setDate(d.getDate() - 1);
  while (S.days[d.toISOString().slice(0, 10)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function topicStats(trackId) {
  const m = {};
  for (const [id, a] of Object.entries(S.ans)) {
    const q = qById(id); if (!q || (trackId && q.track !== trackId)) continue;
    const k = q.topic || 'عام'; m[k] ||= { c: 0, t: 0 }; m[k].c += a.c; m[k].t += a.c + a.w;
  }
  return Object.entries(m).map(([k, v]) => ({ topic: k, pct: Math.round(v.c / v.t * 100), t: v.t })).sort((a, b) => a.pct - b.pct);
}
function overall() {
  let c = 0, t = 0;
  for (const a of Object.values(S.ans)) { c += a.c; t += a.c + a.w; }
  return { c, t, pct: t ? Math.round(c / t * 100) : 0 };
}
function predicted() {
  const ex = S.history.filter(h => h.kind !== 'practice' && h.kind !== 'challenge').slice(-5);
  if (!ex.length) return null;
  let w = 0, s = 0; ex.forEach((h, i) => { w += i + 1; s += (i + 1) * h.pct; });
  return Math.round(s / w);
}

/* ========== واجهة عامة ========== */
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => t.hidden = true, 2600); }
function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false; }
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }
function ask(msg, okTxt = 'نعم', input = null) {
  return new Promise(res => {
    modal(`<p style="font-size:17px;font-weight:700;margin:4px 0 12px">${esc(msg)}</p>${input !== null ? `<input id="askIn" value="${esc(input)}">` : ''}
    <div class="grid2" style="margin-top:12px"><button class="btn" id="askOk">${okTxt}</button><button class="btn ghost" id="askNo">إلغاء</button></div>`);
    const done = v => { closeModal(); res(v); };
    $('#askOk').onclick = () => done(input !== null ? $('#askIn').value.trim() : true);
    $('#askNo').onclick = () => done(input !== null ? null : false);
    if (input !== null) setTimeout(() => $('#askIn')?.focus(), 50);
  });
}
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
function applySettings() {
  document.body.classList.toggle('dark', !!S.settings.dark);
  document.documentElement.style.setProperty('--fs', S.settings.fs + 'px');
  $('#streakBadge').textContent = '🔥 ' + H(streak());
}
function videoHTML(url, title = '', start = 0, auto = false) {
  if (!url) return `<div class="video"><div class="ph"><div><div style="font-size:40px">🎬</div><b>${esc(title)}</b><div class="small">سيُضاف فيديو الشرح قريباً</div></div></div></div>`;
  const vcls = /(^|\/)(shorts|vtricks)\//.test(url) ? 'video v916' : 'video';
  let m = url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/);
  if (m) return `<div class="${vcls}"><iframe src="https://www.youtube-nocookie.com/embed/${m[1]}?rel=0&modestbranding=1&playsinline=1${start ? '&start=' + (start | 0) : ''}${auto ? '&autoplay=1' : ''}" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen title="${esc(title)}"></iframe></div>`;
  m = url.match(/drive\.google\.com\/file\/d\/([^/]+)/);
  if (m) return `<div class="video"><iframe src="https://drive.google.com/file/d/${m[1]}/preview" allow="autoplay; fullscreen" allowfullscreen></iframe></div>`;
  m = url.match(/vimeo\.com\/(\d+)/);
  if (m) return `<div class="video"><iframe src="https://player.vimeo.com/video/${m[1]}" allow="fullscreen; picture-in-picture" allowfullscreen></iframe></div>`;
  return `<div class="${vcls}"><video controls playsinline ${auto ? 'autoplay ' : ''}${/^\.\/(lessons|vtricks)\/[\w-]+\.mp4$/.test(url) ? `preload="none" poster="${url.replace(/mp4$/, 'jpg')}" ` : 'preload="metadata" '}src="${esc(safeUrl(url))}${start ? '#t=' + (start | 0) : ''}"></video></div>`;
}
// غلاف الدرس: عند الضغط تعمل المقدمة المتحركة باسم الدرس، ثم يبدأ الفيديو بعد مقدمته القديمة (l.skip بالثواني)
const introCard = l => `<div class="in-card"><b class="${l.title.length > 26 ? 'long' : ''}">${esc(l.title)}</b><span>منصة لامي التعليمية</span><small>أ / عماد عويس</small></div>`;
function lessonVideo(l) {
  if (!l.video) return videoHTML(l.video, l.title);
  return `<div class="video intro"><button class="in-cover" data-act="playLesson" data-id="${esc(l.id)}" aria-label="تشغيل درس ${esc(l.title)}">${LOGO_PIC('20vw', 'alt=""')}${introCard(l)}<i class="in-play">▶</i></button></div>`;
}
function playLesson(box, l) {
  let done = false;
  const go = () => { if (done) return; done = true; clearTimeout(guard); if (box.isConnected) box.outerHTML = videoHTML(l.video, l.title, l.skip || 0, true); };
  box.innerHTML = `<video src="intro.mp4" playsinline preload="auto"></video>${introCard(l)}<button class="in-skip">تخطي ⏭</button>`;
  const v = box.querySelector('video');
  let guard = setTimeout(go, 5000);
  v.ontimeupdate = () => { clearTimeout(guard); if (!done) guard = setTimeout(go, 4000); if (v.currentTime > 3.6) box.classList.add('show'); };
  v.onended = v.onerror = go;
  box.querySelector('.in-skip').onclick = go;
  const p = v.play(); if (p) p.catch(go);
}
// فيديو شرح السؤال: رابط خاص بالسؤال، وإلا فيديو درسه عند الدقيقة المحددة
function solVideo(q) {
  if (q.explainVideo) return { url: q.explainVideo, at: q.videoAt || 0 };
  const m = String(q.id).match(/^b(\d+)l(\d+)[qt]/);
  const l = m && allLessons().find(x => x.id === `b${m[1]}-l${m[2]}`) || allLessons().find(x => x.topic && x.topic === q.topic) || C.tricks.find(x => x.video && x.topic === q.topic);
  return l && l.video ? { url: l.video, at: q.videoAt || 0, title: l.title } : null;
}
const fmtT = s => H(Math.floor(s / 60)) + ':' + H(String(s % 60).padStart(2, '0'));
const bar = p => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div>`;

/* ========== الموجّه ========== */
const TABS = ['home', 'learn', 'practice', 'tests', 'me'];
function render() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  let [r, ...args] = parts; r ||= 'home';
  if (!S.profile && r !== 'onboard' && r !== 'admin') r = 'onboard';
  if (r !== 'exam') stopTimer();
  if (!$('#modal').hidden && !render._keep) closeModal();
  document.body.classList.toggle('in-exam', r === 'exam');
  $$('#tabbar a').forEach(a => a.classList.toggle('on', a.dataset.tab === r));
  $('#backBtn').hidden = TABS.includes(r) || r === 'onboard';
  const view = VIEWS[r] || VIEWS.home;
  app.innerHTML = view(...args) || '';
  applySettings();
  window.scrollTo(0, 0);
  if (r === 'exam') startTimer();
}
$('#backBtn').onclick = async () => {
  if (X && !X.review && location.hash.startsWith('#/exam')) { if (!(await ask('هل تريد الخروج من الاختبار؟ لن تُحفظ إجاباتك.', 'خروج'))) return; X = null; }
  history.length > 1 ? history.back() : (location.hash = '#/home');
};
window.addEventListener('hashchange', render);
const go = h => { if (location.hash === h) render(); else location.hash = h; };

const LOGO_PIC = (sizes, attrs = '') => `<picture><source type="image/webp" srcset="logo-280.webp 280w, logo-560.webp 560w" sizes="${sizes}"><img src="logo.png" width="560" height="502" ${attrs}></picture>`;
const SKELETON = '<div class="skel" aria-busy="true" aria-label="جارٍ التحميل"><div class="sk sk-hero"></div><div class="sk sk-line"></div><div class="sk sk-line short"></div><div class="sk sk-card"></div><div class="sk sk-card"></div></div>';

/* ========== الشاشات ========== */
const VIEWS = {};

VIEWS.onboard = () => `
  <div class="card hero" style="text-align:center">
    ${LOGO_PIC('min(280px, 78vw)', 'fetchpriority="high" style="width:min(280px,78%);height:auto;background:#fff;border-radius:22px;padding:12px 16px" alt="شعار منصة لامي"')}
    <h2 style="margin-top:10px">أهلاً بك في ${esc(C.settings.platformName)}</h2>
    <p>${esc(C.settings.tagline || 'للقدرات والتحصيلي')}</p>
  </div>
  <div class="card">
    <label>اسمك</label><input id="obName" placeholder="مثال: محمد">
    <label>ماذا تذاكر؟</label>
    <div class="chips" id="obTrack">
      <button class="chip on" data-act="chip" data-v="qudurat">القدرات</button>
      <button class="chip" data-act="chip" data-v="tahsili">التحصيلي</button>
      <button class="chip" data-act="chip" data-v="both">الاثنين</button>
    </div>
    <label>موعد اختبارك (اختياري)</label><input type="date" id="obDate">
    <label>هدفك اليومي من الأسئلة</label>
    <div class="chips" id="obGoal">
      <button class="chip" data-act="chip" data-v="10">١٠ أسئلة</button>
      <button class="chip on" data-act="chip" data-v="20">٢٠ سؤالاً</button>
      <button class="chip" data-act="chip" data-v="40">٤٠ سؤالاً</button>
    </div>
    <button class="btn block" style="margin-top:16px" data-act="obSave">ابدأ الآن 🚀</button>
  </div>`;

VIEWS.home = () => {
  const p = S.profile, done = S.days[today()] || 0, goal = p.goal || 20;
  const pct = Math.min(100, Math.round(done / goal * 100));
  const tr = p.track === 'tahsili' ? 'tahsili' : 'qudurat';
  const next = allLessons().find(l => (p.track === 'both' || l.track === tr) && !S.done[l.id]);
  const mist = Object.keys(S.mistakes).length;
  let days = '';
  if (p.date) { const d = Math.ceil((new Date(p.date) - new Date(today())) / 864e5); if (d >= 0) days = `<div class="pill acc" style="margin-top:8px">⏳ باقي ${H(d)} يوماً على اختبارك</div>`; }
  const pr = predicted();
  return `
  <div class="card hero row between">
    <div><h2>مرحباً ${esc(p.name)} 👋</h2><p>${S.level ? 'مستواك: ' + esc(S.level) : 'ابدأ باختبار تحديد المستوى لنرسم خطتك'}</p>${days}</div>
    <div class="ring" style="--p:${pct}"><span>${H(done)}/${H(goal)}<br><small style="font-size:10px">اليوم</small></span></div>
  </div>
  ${!S.level ? `<div class="card row between"><div><b>🎯 اختبار تحديد المستوى</b><div class="small muted">١٥ دقيقة تكشف نقاط ضعفك وتحدد مستواك</div></div><button class="btn acc sm" data-act="placement">ابدأ</button></div>` : ''}
  ${next ? `<a class="list-item" href="#/lesson/${next.id}"><div class="ic">▶️</div><div class="grow"><b>أكمل: ${esc(next.title)}</b><span class="small muted">${esc(next.trackName)} · ${esc(next.sectionName)}</span></div><span>‹</span></a>` : ''}
  <h3>ابدأ بسرعة</h3>
  <div class="grid3 m4">
    <button class="tile" data-act="quick"><span class="ic">⚡</span>تدريب سريع<small>١٠ أسئلة</small></button>
    <button class="tile" data-act="recurring"><span class="ic">🔁</span>المتكررة<small>الأكثر وروداً</small></button>
    <a class="tile" href="#/review"><span class="ic">🩹</span>أخطائي<small>${H(mist)} سؤال</small></a>
    <a class="tile" href="#/tests"><span class="ic">⏱️</span>محاكي<small>بنظام الاختبار</small></a>
    <a class="tile" href="#/tricks"><span class="ic">💡</span>حيل الحل<small>فيديوهات قصيرة</small></a>
    <a class="tile" href="#/pdfs"><span class="ic">📄</span>الملازم<small>PDF</small></a>
    <a class="tile" href="#/stats"><span class="ic">📊</span>تقدّمي<small>${pr != null ? 'تقديري ' + H(pr) + '٪' : 'تحليل الأداء'}</small></a>
    <a class="tile" href="#/school"><span class="ic">🏫</span>مدرسة لامي<small>الدورات الحضورية</small></a>
  </div>
  ${weakCard()}`;
};
function weakCard() {
  const w = topicStats().filter(t => t.t >= 2 && t.pct < 70).slice(0, 3);
  if (!w.length) return '';
  return `<h3>ركّز على نقاط ضعفك</h3><div class="card">${w.map(t => `
    <div class="row between" style="margin:6px 0"><div class="grow" style="flex:1"><b>${esc(t.topic)}</b>${bar(t.pct)}</div>
    <button class="btn ghost sm" data-act="topicPractice" data-topic="${esc(t.topic)}">تدرّب ${H(t.pct)}٪</button></div>`).join('')}</div>`;
}

const VIEWS_old_learn = (tid) => {
  tid ||= S.profile.track === 'tahsili' ? 'tahsili' : 'qudurat';
  const t = track(tid);
  return `
  <div class="seg">${C.tracks.map(x => `<button class="${x.id === tid ? 'on' : ''}" data-act="nav" data-h="#/lessons/${x.id}">${x.icon || ''} ${esc(x.name)}</button>`).join('')}</div>
  ${t.sections.map(s => {
    const ls = s.units.flatMap(u => u.lessons), d = ls.filter(l => S.done[l.id]).length;
    return `<a class="list-item" href="#/section/${t.id}/${s.id}"><div class="ic">${s.icon || '📘'}</div><div class="grow"><b>${esc(s.name)}</b><span class="small muted">${H(ls.length)} درس · ${H(d)} مكتمل</span>${bar(ls.length ? d / ls.length * 100 : 0)}</div><span>‹</span></a>`;
  }).join('')}`;
};

VIEWS.section = (tid, sid) => {
  const s = section(tid, sid); if (!s) return VIEWS.learn(tid);
  return `<h3>${esc(track(tid).name)} — ${esc(s.name)}</h3>` + s.units.map(u => `
    <div class="card"><b>${esc(u.name)}</b><div style="margin-top:10px">
    ${u.lessons.map((l, i) => `<a class="list-item ${S.done[l.id] ? 'done' : ''}" href="#/lesson/${l.id}">
      <div class="ic">${S.done[l.id] ? '✅' : H(i + 1)}</div><div class="grow"><b>${esc(l.title)}</b><span class="small muted">${l.video ? '🎬 فيديو' : '⏳ قريباً'} · ${H(C.questions.filter(q => q.topic === l.topic).length)} سؤال تدريبي</span></div><span>‹</span></a>`).join('') || '<div class="muted small">لا توجد دروس بعد</div>'}
    </div></div>`).join('');
};

VIEWS.lesson = (id) => {
  const l = lessonById(id); if (!l) return '<div class="empty">الدرس غير موجود</div>';
  const list = allLessons().filter(x => x.section === l.section && x.track === l.track);
  const i = list.findIndex(x => x.id === id), nx = list[i + 1];
  const qn = C.questions.filter(q => q.topic === l.topic).length;
  const tricks = C.tricks.filter(t => t.topic && t.topic === l.topic);
  return `${lessonVideo(l)}
  <div class="card"><div class="row between"><div><span class="pill">${esc(l.sectionName)} · ${esc(l.unitName)}</span><h2 style="margin:8px 0 4px;font-size:20px">${esc(l.title)}</h2></div></div>
  <p class="muted">${esc(l.desc || '')}</p>
  <div class="grid2">
    <button class="btn ${S.done[id] ? 'ghost' : ''}" data-act="toggleDone" data-id="${id}">${S.done[id] ? '✅ تمت المشاهدة' : '✔️ أنهيت الدرس'}</button>
    ${qn ? Array.from({ length: Math.ceil(qn / 20) }, (_, k) => `<button class="btn acc" data-act="setPractice" data-topic="${esc(l.topic)}" data-k="${k}">✍️ تدريب ${H(k + 1)} (${H(Math.min(20, qn - k * 20))} سؤال)</button>`).join('') : '<button class="btn acc" disabled>✍️ تدريب (٠)</button>'}
  </div>
  ${l.pdf ? `<a class="btn ghost block" style="margin-top:10px" href="${esc(safeUrl(l.pdf))}" target="_blank" rel="noopener">📄 ملف الدرس PDF</a>` : ''}
  </div>
  ${tricks.length ? `<h3>💡 حيل لهذا الدرس</h3>` + tricks.map(t => `<div class="card"><b>${esc(t.title)}</b>${t.video ? videoHTML(t.video, t.title) : ''}</div>`).join('') : ''}
  ${nx ? `<a class="list-item" href="#/lesson/${nx.id}"><div class="ic">⏭️</div><div class="grow"><b>الدرس التالي</b><span class="small muted">${esc(nx.title)}</span></div><span>‹</span></a>` : ''}`;
};

let PB = { track: null, section: '', topic: '', count: 10, mode: 'practice', filter: 'all' };
const VIEWS_old_practice = () => {
  PB.track ||= S.profile.track === 'tahsili' ? 'tahsili' : 'qudurat';
  const t = track(PB.track);
  const tops = topicsOf(PB.track, PB.section);
  const avail = C.questions.filter(q => q.track === PB.track && (!PB.section || q.section === PB.section) && (!PB.topic || q.topic === PB.topic)).length;
  const ch = (k, v, txt) => `<button class="chip ${String(PB[k]) === String(v) ? 'on' : ''}" data-act="pb" data-k="${k}" data-v="${esc(v)}">${txt}</button>`;
  return `
  <div class="card hero"><h2>✍️ بنك الأسئلة</h2><p>${H(C.questions.length)} سؤال مع الحل — صمّم تدريبك بنفسك</p></div>
  <div class="seg">${C.tracks.map(x => `<button class="${x.id === PB.track ? 'on' : ''}" data-act="pb" data-k="track" data-v="${x.id}">${esc(x.name)}</button>`).join('')}</div>
  <div class="card">
    <b>القسم</b><div class="chips">${ch('section', '', 'الكل')}${t.sections.map(s => ch('section', s.id, esc(s.name))).join('')}</div>
    <b>الموضوع</b><div class="chips">${ch('topic', '', 'الكل')}${tops.map(x => ch('topic', x, esc(x))).join('')}</div>
    <b>نوع الأسئلة</b><div class="chips">${ch('filter', 'all', 'الكل')}${ch('filter', 'recurring', '🔁 المتكررة')}${ch('filter', 'new', '🆕 لم أحلها')}${ch('filter', 'mistakes', '🩹 أخطائي')}${ch('filter', 'marks', '⭐ المحفوظة')}</div>
    <b>عدد الأسئلة</b><div class="chips">${[5, 10, 20, 30, 50].map(n => ch('count', n, H(n))).join('')}</div>
    <b>الطريقة</b><div class="chips">${ch('mode', 'practice', '✅ تصحيح فوري مع الحل')}${ch('mode', 'exam', '⏱️ اختبار بوقت')}</div>
    <div class="small muted">المتاح: ${H(avail)} سؤال</div>
    <button class="btn block" style="margin-top:12px" data-act="pbStart">ابدأ التدريب</button>
  </div>`;
};

VIEWS.tests = () => `
  <div class="card hero"><h2>⏱️ الاختبارات المحاكية</h2><p>نفس نظام الاختبار الحقيقي: أقسام بوقت، ولا رجوع للقسم بعد تسليمه</p></div>
  <div class="card row between"><div><b>🎯 تحديد المستوى</b><div class="small muted">${S.level ? 'مستواك الحالي: ' + esc(S.level) : 'اعرف مستواك ونقاط ضعفك'}</div></div><button class="btn acc sm" data-act="placement">${S.level ? 'أعد' : 'ابدأ'}</button></div>
  <div class="card"><b>🎲 محاكي عشوائي كامل</b><div class="small muted">٢٤ سؤالاً في ٢٥ دقيقة لكل قسم، من بنك الأسئلة</div>
    <div class="grid2" style="margin-top:10px">${C.tracks.map(t => `<button class="btn ghost" data-act="randomSim" data-t="${t.id}">${esc(t.name)}</button>`).join('')}</div></div>
  <h3>اختبارات المنصة</h3>
  ${C.tests.filter(t => !t.group).map(t => {
    const best = Math.max(-1, ...S.history.filter(h => h.testId === t.id).map(h => h.pct));
    return `<div class="list-item"><div class="ic">📝</div><div class="grow"><b>${esc(t.title)}</b><span class="small muted">${H(t.sections.length)} قسم · ${H(t.sections.reduce((a, s) => a + (+s.minutes || 0), 0))} دقيقة${best >= 0 ? ' · أفضل نتيجة ' + H(best) + '٪' : ''}</span></div><button class="btn sm" data-act="startTest" data-id="${t.id}">ابدأ</button></div>`;
  }).join('') || '<div class="empty">لا توجد اختبارات بعد</div>'}
  ${histList(8)}`;
function histList(n) {
  const h = S.history.slice(-n).reverse();
  if (!h.length) return '';
  return `<h3>آخر النتائج</h3>` + h.map(x => `<div class="list-item"><div class="ic">${x.pct >= 80 ? '🏆' : x.pct >= 50 ? '👍' : '📈'}</div><div class="grow"><b>${esc(x.title)}</b><span class="small muted">${H(x.date)} · ${H(x.c)}/${H(x.t)}</span></div><span class="pill ${x.pct >= 70 ? 'ok' : x.pct < 50 ? 'bad' : ''}">${H(x.pct)}٪</span></div>`).join('');
}

VIEWS.review = () => {
  const mist = Object.keys(S.mistakes).filter(qById), marks = S.marks.filter(qById);
  return `
  <div class="card hero"><h2>🩹 بنك أخطائي</h2><p>كل سؤال تخطئ فيه يُحفظ هنا، ويخرج تلقائياً بعد حلّه صحيحاً مرتين متتاليتين</p></div>
  <div class="grid2"><button class="btn" data-act="reviewStart" data-f="mistakes" ${mist.length ? '' : 'disabled'}>راجع أخطائي (${H(mist.length)})</button>
  <button class="btn ghost" data-act="reviewStart" data-f="marks" ${marks.length ? '' : 'disabled'}>⭐ المحفوظة (${H(marks.length)})</button></div>
  <h3>الأسئلة</h3>
  ${mist.length ? mist.map(id => { const q = qById(id); return `<div class="card small"><span class="pill bad">${esc(q.topic || '')}</span><div style="margin-top:6px">${math(q.text)}</div><div class="muted">الإجابة: ${math(q.choices[q.answer])}</div></div>`; }).join('') : '<div class="empty"><div class="ic">🎉</div>لا توجد أخطاء محفوظة</div>'}`;
};

VIEWS.stats = () => {
  const o = overall(), pr = predicted(), lessons = allLessons(), d = lessons.filter(l => S.done[l.id]).length;
  const last = S.history.slice(-10);
  const ts = topicStats();
  return `
  <div class="grid2">
    <div class="card"><div class="muted small">الأسئلة المحلولة</div><div class="statnum">${H(o.t)}</div></div>
    <div class="card"><div class="muted small">نسبة الإجابات الصحيحة</div><div class="statnum">${H(o.pct)}٪</div></div>
    <div class="card"><div class="muted small">مستواك التقديري</div><div class="statnum">${pr != null ? H(pr) + '٪' : '—'}</div></div>
    <div class="card"><div class="muted small">الدروس المكتملة</div><div class="statnum">${H(d)}/${H(lessons.length)}</div></div>
  </div>
  <div class="card"><b>آخر الاختبارات</b>${last.length ? `<div class="cols">${last.map(h => `<div style="height:${Math.max(4, h.pct)}%"><span>${H(h.pct)}</span></div>`).join('')}</div>` : '<div class="muted small">لم تختبر بعد</div>'}</div>
  <div class="card"><b>أداؤك في كل موضوع</b>${ts.length ? ts.map(t => `<div class="hbar"><span class="name">${esc(t.topic)}</span>${bar(t.pct)}<span>${H(t.pct)}٪</span></div>`).join('') : '<div class="muted small">حلّ أسئلة ليظهر التحليل</div>'}</div>
  <div class="card"><b>نشاطك آخر ١٤ يوماً</b><div class="cols">${[...Array(14)].map((_, i) => { const dt = new Date(); dt.setDate(dt.getDate() - 13 + i); const v = S.days[dt.toISOString().slice(0, 10)] || 0; return `<div style="height:${Math.min(100, v / (S.profile.goal || 20) * 100)}%"><span>${v ? H(v) : ''}</span></div>`; }).join('')}</div></div>`;
};

const trickPractice = t => {
  const n = t.video && t.topic ? C.questions.filter(q => q.topic === t.topic).length : 0;
  return n ? `<button class="btn acc block" data-act="setPractice" data-topic="${esc(t.topic)}" data-k="0">✍️ تدرّب على الفكرة (${H(Math.min(20, n))} سؤال)</button>` : '';
};
VIEWS.tricks = () => `<div class="card hero"><h2>💡 حيل الحل السريع</h2><p>فيديوهات قصيرة توفّر وقتك في الاختبار</p></div>` +
  (C.tricks.map(t => `<div class="card"><b>${esc(t.title)}</b>${t.topic ? ` <span class="pill">${esc(t.topic)}</span>` : ''}<div style="margin-top:8px">${videoHTML(t.video, t.title)}</div>${trickPractice(t)}</div>`).join('') || '<div class="empty">قريباً</div>');

VIEWS.pdfs = () => `<div class="card hero"><h2>📄 الملازم والملفات</h2><p>حمّل الملازم وذاكر بدون إنترنت</p></div>` +
  (C.pdfs.map(p => `<div class="list-item"><div class="ic">📄</div><div class="grow"><b>${esc(p.title)}</b></div>${p.url ? `<a class="btn sm" href="${esc(safeUrl(p.url))}" target="_blank" rel="noopener">فتح</a>` : '<span class="pill">قريباً</span>'}</div>`).join('') || '<div class="empty">قريباً</div>');

VIEWS.school = () => {
  const s = C.settings.school || {}, wa = C.settings.whatsapp;
  return `<div class="card hero"><h2>🏫 ${esc(s.title || 'مدرسة لامي')}</h2><p>${esc(s.place || '')}</p></div>
  ${(s.levels || []).map((l, i) => `<div class="list-item"><div class="ic">${['🌱', '🚀', '🏆'][i] || '⭐'}</div><div class="grow"><b>${esc(l.name)}</b><span class="small muted">${esc(l.desc)}</span></div></div>`).join('')}
  <div class="card"><b>الرسوم:</b> ${esc(s.price || '')}<p class="muted small">${esc(s.note || '')}</p>
  ${wa ? `<a class="btn block" style="background:#25d366" href="https://wa.me/${esc(wa)}?text=${encodeURIComponent('السلام عليكم، أرغب في التسجيل في ' + (s.title || 'مدرسة لامي'))}" target="_blank" rel="noopener">💬 سجّل عبر واتساب</a>` : ''}
  <div class="row wrap" style="margin-top:10px">${(C.settings.phones || []).map(p => `<a class="btn ghost sm" href="tel:${esc(p)}">📞 ${H(p)}</a>`).join('')}</div></div>`;
};

VIEWS.me = () => {
  const p = S.profile, st = S.settings;
  return `
  <div class="card row"><div class="ic" style="font-size:40px">👤</div><div class="grow" style="flex:1"><b style="font-size:19px">${esc(p.name)}</b><div class="small muted">${p.track === 'both' ? 'القدرات والتحصيلي' : esc(track(p.track)?.name || '')}${S.level ? ' · ' + esc(S.level) : ''}</div></div><button class="btn ghost sm" data-act="editProfile">تعديل</button></div>
  <div class="grid3">
    <a class="tile" href="#/stats"><span class="ic">📊</span>تقدّمي</a>
    <a class="tile" href="#/review"><span class="ic">🩹</span>أخطائي</a>
    <a class="tile" href="#/school"><span class="ic">🏫</span>الدورات</a>
  </div>
  <h3>الإعدادات</h3>
  <div class="card">
    <div class="row between"><span>🌙 الوضع الليلي</span><input type="checkbox" style="width:auto" data-set="dark" ${st.dark ? 'checked' : ''}></div><hr>
    <div class="row between"><span>١٢٣ الأرقام الهندية</span><input type="checkbox" style="width:auto" data-set="hindi" ${st.hindi ? 'checked' : ''}></div><hr>
    <div class="row between"><span>🔠 حجم الخط</span><div class="row"><button class="btn ghost sm" data-act="fs" data-d="-1">أ−</button><button class="btn ghost sm" data-act="fs" data-d="1">أ+</button></div></div><hr>
    <div class="row between"><span>⏰ تذكير يومي بالمذاكرة</span><input type="checkbox" style="width:auto" data-set="remindOn" ${st.remindOn ? 'checked' : ''}></div>
    <input type="time" value="${st.remind}" data-set="remind" style="margin-top:8px">
  </div>
  <div class="card">
    <button class="btn ghost block" data-act="shareApp">📤 شارك التطبيق مع زملائك</button>
    <button class="btn ghost block" style="margin-top:8px" data-act="nav" data-h="#/admin">🧑‍🏫 دخول المعلم</button>
    <button class="btn danger block" style="margin-top:8px" data-act="resetAll">🗑️ مسح بياناتي وتقدّمي</button>
  </div>
  <p class="small muted" style="text-align:center">${esc(C.settings.about || '')}<br>التطبيق مستقل وأسئلته تدريبية وليست رسمية.</p>`;
};

/* ========== محرك الاختبار ========== */
function startSession({ title, kind, mode = 'exam', sections, testId }) {
  sections = sections.filter(s => s.qs.length);
  if (!sections.length) return toast('لا توجد أسئلة مطابقة لاختيارك');
  X = { title, kind, mode, testId, fbWrong: !!(testId && C.tests.find(t => t.id === testId)?.feedback === 'wrong'), si: 0, qi: 0, start: Date.now(), review: false, elimMode: false,
    secs: sections.map(s => ({ title: s.title, minutes: mode === 'exam' ? (+s.minutes || 0) : 0, left: (+s.minutes || 0) * 60, qs: s.qs, ans: {}, flags: {}, elim: {}, checked: {}, submitted: false })) };
  go('#/exam');
}
function startTimer() {
  stopTimer();
  timerId = setInterval(() => {
    if (!X || X.review) return;
    const s = X.secs[X.si];
    if (!s.minutes) return;
    s.left--;
    const el = $('#timer');
    if (el) { el.textContent = fmt(s.left); el.classList.toggle('warn', s.left <= 60); }
    if (s.left <= 0) { toast('انتهى وقت القسم'); submitSection(true); }
  }, 1000);
}
function stopTimer() { clearInterval(timerId); timerId = null; }
const fmt = s => H(String(Math.floor(Math.max(0, s) / 60)).padStart(2, '0') + ':' + String(Math.max(0, s) % 60).padStart(2, '0'));

VIEWS.exam = () => {
  if (!X) { setTimeout(() => go('#/tests')); return ''; }
  const s = X.secs[X.si], id = s.qs[X.qi], q = qById(id);
  const chosen = s.ans[id], showAns = X.review || ((X.mode === 'practice' || X.fbWrong) && s.checked[id]);
  const marked = S.marks.includes(id);
  const nav = s.qs.map((qid, i) => {
    let c = i === X.qi ? 'cur' : '';
    if (X.review || ((X.mode === 'practice' || X.fbWrong) && s.checked[qid])) c += s.ans[qid] === qById(qid).answer ? ' right' : (s.ans[qid] != null || X.review ? ' wrong' : '');
    else if (s.ans[qid] != null) c += ' ans';
    if (s.flags[qid]) c += ' flag';
    return `<button class="${c}" data-act="qgo" data-i="${i}">${H(i + 1)}</button>`;
  }).join('');
  const secTabs = X.review && X.secs.length > 1 ? `<div class="chips">${X.secs.map((x, i) => `<button class="chip ${i === X.si ? 'on' : ''}" data-act="secGo" data-i="${i}">${esc(x.title)}</button>`).join('')}</div>` : '';
  return `
  <div class="exam-head">
    <div><b>${esc(X.title)}</b><div class="small muted">${esc(s.title)} ${X.secs.length > 1 ? '(' + H(X.si + 1) + ' من ' + H(X.secs.length) + ')' : ''}</div></div>
    ${s.minutes && !X.review ? `<div class="timer" id="timer">${fmt(s.left)}</div>` : X.review ? '<span class="pill">مراجعة</span>' : '<span class="pill ok">تدريب</span>'}
  </div>
  ${secTabs}
  <div class="qnav" id="qnav">${nav}</div>
  <div class="card">
    <div class="row between"><span class="pill">${esc(q.topic || '')}</span>
      <div class="tools">
        <button class="btn ghost sm" data-act="mark" title="حفظ">${marked ? '⭐' : '☆'}</button>
        ${!X.review ? `<button class="btn ghost sm" data-act="flag" title="علامة للرجوع">${s.flags[id] ? '🚩' : '⚑'}</button>
        <button class="btn ${X.elimMode ? '' : 'ghost'} sm" data-act="elimMode" title="استبعاد خيار">✂️</button>` : ''}
        <button class="btn ghost sm" data-act="pad" title="مسودة">📝</button>
      </div></div>
    <div class="qtext">${H(X.qi + 1)}) ${math(q.text)}</div>
    ${q.image ? `<img class="qimg" src="${esc(safeUrl(q.image))}" alt="شكل السؤال">` : ''}
    ${q.choices.map((c, i) => {
      let cls = '';
      if (showAns) { if (i === q.answer) cls = 'right'; else if (i === chosen) cls = 'wrong'; }
      else if (i === chosen) cls = 'sel';
      if (!showAns && s.elim[id]?.includes(i)) cls += ' elim';
      return `<button class="choice ${cls}" data-act="choose" data-i="${i}" ${showAns ? 'disabled' : ''}><span class="lt">${LETTERS[i]}</span><span>${math(c)}</span></button>`;
    }).join('')}
    ${showAns ? `<div class="explain"><b>${chosen === q.answer ? '✅ إجابة صحيحة' : chosen == null ? 'ℹ️ لم تُجب' : '❌ الإجابة الصحيحة: ' + LETTERS[q.answer]}</b>${q.quick ? `<div class="quick">⚡ <b>الطريقة السريعة:</b> ${math(q.quick)}</div>` : ''}${q.explain ? `<div style="margin-top:6px">${math(q.explain)}</div>` : ''}${q.explainImage ? `<img class="qimg" src="${esc(safeUrl(q.explainImage))}" alt="خطوات الحل" loading="lazy">` : ''}${q.steps?.length ? `<div class="sol-steps"><b>📝 خطوات الحل:</b><ol>${q.steps.map(st => `<li>${math(st).replace(/⟦(.*?)⟧/g, '<b class="sol-ans">$1</b>')}</li>`).join('')}</ol></div>` : ''}${(sv => sv ? `<div id="solv-${esc(id)}" style="margin-top:8px"><button class="btn sm" data-act="solVid" data-id="${esc(id)}">🎬 شاهد شرح الحل بالفيديو${sv.at ? ' (من الدقيقة ' + fmtT(sv.at) + ')' : ''}</button></div>` : '')(solVideo(q))}${typeof aiExplainBtns === 'function' ? aiExplainBtns(q, chosen) : ''}</div>` : ''}
  </div>
  <div class="exam-foot">
    <button class="btn ghost" data-act="qmove" data-d="-1" ${X.qi === 0 ? 'disabled' : ''}>→ السابق</button>
    ${X.qi < s.qs.length - 1 ? `<button class="btn" data-act="qmove" data-d="1">التالي ←</button>` :
      X.review ? `<button class="btn" data-act="nav" data-h="#/result">النتيجة</button>` :
      `<button class="btn acc" data-act="submitSec">${X.si < X.secs.length - 1 ? 'تسليم القسم' : 'إنهاء وتسليم'}</button>`}
  </div>
  ${!X.review && X.secs.length > 1 ? `<div class="lock">🔒 بعد تسليم القسم لا يمكن الرجوع إليه — مثل الاختبار الحقيقي</div>` : ''}`;
};
async function submitSection(force) {
  const s = X.secs[X.si];
  const un = s.qs.filter(id => s.ans[id] == null).length;
  if (!force && un && !(await ask(`لم تُجب على ${H(un)} سؤال. هل تريد التسليم؟`, 'تسليم'))) return;
  s.submitted = true;
  if (X.si < X.secs.length - 1) { X.si++; X.qi = 0; toast('بدأ ' + X.secs[X.si].title); render(); }
  else finish();
}
function finish() {
  stopTimer();
  let c = 0, t = 0; const bySec = [], byTopic = {};
  for (const s of X.secs) {
    let sc = 0;
    for (const id of s.qs) {
      const q = qById(id), ok = s.ans[id] === q.answer; t++; if (ok) { c++; sc++; }
      const k = q.topic || 'عام'; byTopic[k] ||= { c: 0, t: 0 }; byTopic[k].t++; if (ok) byTopic[k].c++;
      if (s.ans[id] == null && X.mode === 'practice') continue; // في التدريب لا نحسب المتروك
      const a = S.ans[id] ||= { c: 0, w: 0 }; ok ? a.c++ : a.w++; a.last = Date.now();
      if (!ok) S.mistakes[id] = { s: 0, t: Date.now() };
      else if (S.mistakes[id]) { S.mistakes[id].s++; if (S.mistakes[id].s >= 2) delete S.mistakes[id]; }
    }
    bySec.push({ title: s.title, c: sc, t: s.qs.length });
  }
  const answered = X.secs.reduce((a, s) => a + Object.keys(s.ans).length, 0);
  S.days[today()] = (S.days[today()] || 0) + answered;
  const pct = t ? Math.round(c / t * 100) : 0;
  X.result = { c, t, pct, bySec, byTopic, secs: Math.round((Date.now() - X.start) / 1000) };
  S.history.push({ title: X.title, kind: X.kind, testId: X.testId, date: today(), c, t, pct });
  if (S.history.length > 200) S.history = S.history.slice(-200);
  if (X.modelKey) { S.models ||= {}; S.models[X.modelKey] = pct; }
  if (X.kind === 'challenge') { S.challenge ||= {}; S.challenge[today()] = c; }
  if (X.kind === 'placement') {
    S.level = pct < 50 ? 'مبتدئ — تأسيس' : pct < 80 ? 'متقدم — تدريب' : 'محترف — تجميعات';
    S.profile.goal = pct < 50 ? 20 : pct < 80 ? 30 : 40;
  }
  save(); go('#/result');
}
VIEWS.result = () => {
  if (!X?.result) { setTimeout(() => go('#/home')); return ''; }
  const r = X.result;
  const weak = Object.entries(r.byTopic).map(([k, v]) => ({ k, p: Math.round(v.c / v.t * 100) })).sort((a, b) => a.p - b.p);
  const msg = r.pct >= 85 ? 'ممتاز! أداء بطل 🏆' : r.pct >= 65 ? 'جيد جداً، واصل 💪' : r.pct >= 45 ? 'بداية جيدة، ركّز على نقاط الضعف 📈' : 'لا بأس، التأسيس أولاً وستتحسن بإذن الله 🌱';
  return `
  <div class="card hero" style="text-align:center">
    <div class="ring" style="--p:${r.pct};margin:0 auto 10px;width:120px;height:120px"><span style="width:96px;height:96px;font-size:26px">${H(r.pct)}٪</span></div>
    <h2>${msg}</h2><p>${H(r.c)} صحيحة من ${H(r.t)} · الوقت ${fmt(r.secs)}</p>
    ${X.kind === 'placement' ? `<div class="pill acc" style="margin-top:8px;font-size:15px">مستواك: ${esc(S.level)} · هدفك اليومي ${H(S.profile.goal)} سؤالاً</div>` : ''}
  </div>
  ${r.bySec.length > 1 ? `<div class="card"><b>حسب القسم</b>${r.bySec.map(s => `<div class="hbar"><span class="name">${esc(s.title)}</span>${bar(s.c / s.t * 100)}<span>${H(s.c)}/${H(s.t)}</span></div>`).join('')}</div>` : ''}
  <div class="card"><b>حسب الموضوع</b>${weak.map(w => `<div class="hbar"><span class="name">${esc(w.k)}</span>${bar(w.p)}<span>${H(w.p)}٪</span></div>`).join('')}</div>
  ${X.kind === 'placement' && weak[0] && weak[0].p < 70 ? `<div class="card"><b>📌 خطتك المقترحة</b><p class="small">ابدأ بدروس: ${weak.filter(w => w.p < 70).slice(0, 3).map(w => esc(w.k)).join('، ')} ثم حلّ تدريباتها يومياً.</p></div>` : ''}
  <div class="grid2">
    <button class="btn" data-act="reviewAns">🔍 مراجعة الإجابات</button>
    <button class="btn acc" data-act="shareResult">📤 شارك نتيجتك</button>
    <button class="btn ghost" data-act="retryWrong">🩹 أعد الأخطاء</button>
    <button class="btn ghost" data-act="nav" data-h="#/home">🏠 الرئيسية</button>
  </div>`;
};

/* ========== المسودة (لوحة الكتابة) ========== */
function openPad() {
  const d = document.createElement('div'); d.className = 'pad';
  d.innerHTML = `<div class="pad-bar"><button class="btn sm" id="padClose">✔️ رجوع للسؤال</button><button class="btn ghost sm" id="padClear">🧽 مسح</button><button class="btn ghost sm" id="padPen">✏️ قلم</button><button class="btn ghost sm" id="padEr">🩹 ممحاة</button></div><canvas></canvas>`;
  document.body.appendChild(d);
  const cv = d.querySelector('canvas'), ctx = cv.getContext('2d');
  const fit = () => { const r = cv.getBoundingClientRect(); const img = X?._pad; cv.width = r.width * devicePixelRatio; cv.height = r.height * devicePixelRatio; ctx.scale(devicePixelRatio, devicePixelRatio); if (img) { const im = new Image(); im.onload = () => ctx.drawImage(im, 0, 0, r.width, r.height); im.src = img; } };
  requestAnimationFrame(fit);
  let draw = false, er = false;
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.onpointerdown = e => { draw = true; cv.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pos(e)); };
  cv.onpointermove = e => { if (!draw) return; ctx.lineWidth = er ? 22 : 2.4; ctx.lineCap = 'round'; ctx.strokeStyle = '#1e3a8a'; ctx.globalCompositeOperation = er ? 'destination-out' : 'source-over'; ctx.lineTo(...pos(e)); ctx.stroke(); };
  cv.onpointerup = () => draw = false;
  d.querySelector('#padClear').onclick = () => ctx.clearRect(0, 0, cv.width, cv.height);
  d.querySelector('#padPen').onclick = () => er = false;
  d.querySelector('#padEr').onclick = () => er = true;
  d.querySelector('#padClose').onclick = () => { if (X) X._pad = cv.toDataURL(); d.remove(); };
}

/* ========== مشاركة النتيجة كصورة ========== */
async function shareResult() {
  const r = X.result, cv = document.createElement('canvas'); cv.width = cv.height = 1080;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 1080, 1080); g.addColorStop(0, '#1d5fd6'); g.addColorStop(1, '#0b3d91');
  c.fillStyle = g; c.fillRect(0, 0, 1080, 1080);
  c.direction = 'rtl'; c.textAlign = 'center'; c.fillStyle = '#fff';
  c.font = '800 64px Tajawal, sans-serif'; c.fillText(C.settings.platformName, 540, 170);
  c.font = '500 40px Tajawal, sans-serif'; c.fillText(X.title, 540, 250);
  c.beginPath(); c.arc(540, 520, 190, 0, Math.PI * 2); c.fillStyle = '#ffffff22'; c.fill();
  c.beginPath(); c.lineWidth = 26; c.strokeStyle = '#fbbf24'; c.arc(540, 520, 190, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * r.pct / 100); c.stroke();
  c.fillStyle = '#fff'; c.font = '800 130px Tajawal, sans-serif'; c.fillText(H(r.pct) + '٪', 540, 565);
  c.font = '700 48px Tajawal, sans-serif'; c.fillText(`${S.profile.name} — ${H(r.c)} من ${H(r.t)}`, 540, 800);
  c.font = '400 34px Tajawal, sans-serif'; c.fillText('حمّل تطبيق منصة لامي وتحدَّ نفسك 🚀', 540, 940);
  const P = window.Capacitor?.Plugins;
  if (P?.Share && P?.Filesystem) {
    try {
      const data = cv.toDataURL('image/png').split(',')[1];
      const w = await P.Filesystem.writeFile({ path: 'lamy-result.png', data, directory: 'CACHE' });
      await P.Share.share({ title: 'نتيجتي في منصة لامي', text: `حصلت على ${H(r.pct)}٪ في ${X.title}`, files: [w.uri] });
      return;
    } catch {}
  }
  cv.toBlob(async b => {
    const f = new File([b], 'lamy-result.png', { type: 'image/png' });
    try { if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: 'نتيجتي في منصة لامي' }); return; } } catch { return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'lamy-result.png'; a.click();
  });
}

/* ========== التذكير اليومي ========== */
async function setupReminder() {
  const st = S.settings, LN = window.Capacitor?.Plugins?.LocalNotifications;
  if (LN) {
    try {
      await LN.requestPermissions();
      await LN.cancel({ notifications: [{ id: 1 }] });
      if (st.remindOn) {
        const [h, m] = st.remind.split(':').map(Number);
        await LN.schedule({ notifications: [{ id: 1, title: 'منصة لامي 📚', body: 'حان وقت مذاكرتك اليومية — حافظ على سلسلتك 🔥', schedule: { on: { hour: h, minute: m }, repeats: true, allowWhileIdle: true } }] });
      }
      return toast(st.remindOn ? 'تم ضبط التذكير اليومي' : 'تم إيقاف التذكير');
    } catch {}
  }
  if (st.remindOn && 'Notification' in window) { await Notification.requestPermission(); toast('سيعمل التذكير كاملاً في نسخة التطبيق على الجوال'); }
}
function checkReminder() {
  const st = S.settings; if (!st.remindOn || window.Capacitor) return;
  const now = new Date(), [h, m] = st.remind.split(':').map(Number);
  if ((now.getHours() > h || (now.getHours() === h && now.getMinutes() >= m)) && !S.days[today()] && LS.get('lamy_rem', '') !== today()) {
    LS.set('lamy_rem', today()); toast('⏰ لم تذاكر اليوم بعد — ١٠ أسئلة فقط تحافظ على سلسلتك');
  }
}

/* ========== الإجراءات ========== */
const ACT = {
  nav: el => go(el.dataset.h),
  chip(el) { $$('.chip', el.parentElement).forEach(c => c.classList.remove('on')); el.classList.add('on'); },
  obSave() {
    const name = $('#obName').value.trim(); if (!name) return toast('اكتب اسمك أولاً');
    S.profile = { name, track: $('#obTrack .on').dataset.v, date: $('#obDate').value, goal: +$('#obGoal .on').dataset.v };
    save(); go('#/home');
  },
  editProfile() {
    const p = S.profile;
    modal(`<h3>تعديل بياناتي</h3><label>الاسم</label><input id="epName" value="${esc(p.name)}">
    <label>المسار</label><select id="epTrack"><option value="qudurat">القدرات</option><option value="tahsili">التحصيلي</option><option value="both">الاثنين</option></select>
    <label>موعد الاختبار</label><input type="date" id="epDate" value="${esc(p.date || '')}">
    <label>الهدف اليومي (عدد الأسئلة)</label><input type="number" id="epGoal" value="${p.goal || 20}" min="5" max="200">
    <label>الدرجة التي تستهدفها</label><input type="number" id="epTarget" value="${p.target || 75}" min="40" max="100">
    <button class="btn block" style="margin-top:14px" data-act="epSave">حفظ</button>`);
    $('#epTrack').value = p.track;
  },
  epSave() { Object.assign(S.profile, { name: $('#epName').value.trim() || S.profile.name, track: $('#epTrack').value, date: $('#epDate').value, goal: +$('#epGoal').value || 20, target: +$('#epTarget').value || 75 }); save(); closeModal(); render(); },
  placement() {
    const qq = C.questions.filter(q => q.track === 'qudurat');
    const tr = S.profile.track === 'tahsili' ? 'tahsili' : 'qudurat';
    const secs = tr === 'qudurat'
      ? [{ title: 'كمي', minutes: 10, qs: pickQs({ track: 'qudurat', section: 'quant' }, 8) }, { title: 'لفظي', minutes: 5, qs: pickQs({ track: 'qudurat', section: 'verbal' }, 6) }]
      : [{ title: 'تحصيلي', minutes: 15, qs: pickQs({ track: 'tahsili' }, 14) }];
    if (!qq.length && tr === 'qudurat') return toast('أضف أسئلة أولاً');
    startSession({ title: 'اختبار تحديد المستوى', kind: 'placement', sections: secs });
  },
  quick() { const tr = S.profile.track === 'tahsili' ? 'tahsili' : 'qudurat'; startSession({ title: 'تدريب سريع', kind: 'practice', mode: 'practice', sections: [{ title: 'أسئلة متنوعة', qs: pickQs({ track: tr }, 10) }] }); },
  recurring() { const tr = S.profile.track === 'tahsili' ? 'tahsili' : 'qudurat'; startSession({ title: 'الأسئلة المتكررة', kind: 'practice', mode: 'practice', sections: [{ title: 'تجميعات', qs: pickQs({ track: tr, recurring: true }, 20) }] }); },
  topicPractice: el => startSession({ title: 'تدريب: ' + el.dataset.topic, kind: 'practice', mode: 'practice', sections: [{ title: el.dataset.topic, qs: pickQs({ topic: el.dataset.topic }, 20) }] }),
  playLesson(el) { const l = lessonById(el.dataset.id); if (l) playLesson(el.closest('.video'), l); },
  solVid(el) { if (typeof lpStop === 'function' && LP.playing) { lpStop(); const pb = document.getElementById('lpPlay'); if (pb) pb.textContent = '▶ تشغيل الشرح'; } const q = C.questions.find(x => String(x.id) === el.dataset.id), sv = q && solVideo(q), box = document.getElementById('solv-' + el.dataset.id); if (sv && box) box.innerHTML = videoHTML(sv.url, 'شرح الحل', sv.at, true); },
  setPractice: el => { const k = +el.dataset.k, qs = C.questions.filter(q => q.topic === el.dataset.topic).slice(k * 20, k * 20 + 20).map(q => q.id); startSession({ title: 'تدريب ' + H(k + 1) + ': ' + el.dataset.topic, kind: 'practice', mode: 'practice', sections: [{ title: el.dataset.topic, qs }] }); }, toggleDone(el) { const id = el.dataset.id; S.done[id] ? delete S.done[id] : (S.done[id] = today()); save(); render(); if (S.done[id]) toast('أحسنت! 🎉 تدرّب الآن على الدرس'); },
  pb(el) { const k = el.dataset.k, v = el.dataset.v; PB[k] = k === 'count' ? +v : v; if (k === 'track') { PB.section = ''; PB.topic = ''; } if (k === 'section') PB.topic = ''; render(); },
  pbStart() {
    const f = PB.filter;
    const qs = pickQs({ track: PB.track, section: PB.section, topic: PB.topic, recurring: f === 'recurring', filter: f }, PB.count);
    startSession({ title: PB.topic || section(PB.track, PB.section)?.name || track(PB.track).name, kind: PB.mode === 'exam' ? 'custom' : 'practice', mode: PB.mode, sections: [{ title: 'تدريب', minutes: Math.ceil(PB.count * 1.05), qs }] });
  },
  randomSim(el) {
    const t = el.dataset.t;
    const secs = t === 'qudurat'
      ? [{ title: 'القسم الأول — كمي', minutes: 25, qs: pickQs({ track: t, section: 'quant' }, 24) }, { title: 'القسم الثاني — لفظي', minutes: 25, qs: pickQs({ track: t, section: 'verbal' }, 24) }]
      : [{ title: 'القسم الأول', minutes: 25, qs: pickQs({ track: t }, 24) }];
    startSession({ title: 'محاكي عشوائي — ' + track(t).name, kind: 'sim', sections: secs });
  },
  startTest(el) {
    const t = C.tests.find(x => x.id === el.dataset.id);
    startSession({ title: t.title, kind: 'test', testId: t.id, sections: t.sections.map(s => ({ title: s.title, minutes: s.minutes, qs: s.qids?.length ? s.qids.filter(qById) : pickQs(s.pick || {}, s.count || 10) })) });
  },
  reviewStart: el => startSession({ title: el.dataset.f === 'marks' ? 'الأسئلة المحفوظة' : 'مراجعة الأخطاء', kind: 'practice', mode: 'practice', sections: [{ title: 'مراجعة', qs: pickQs({ filter: el.dataset.f }, 50) }] }),
  choose(el) {
    const s = X.secs[X.si], id = s.qs[X.qi], i = +el.dataset.i;
    if (X.elimMode) { const e = s.elim[id] ||= []; e.includes(i) ? e.splice(e.indexOf(i), 1) : e.push(i); return render(); }
    if (X.fbWrong && s.checked[id]) return;
    s.ans[id] = i;
    if (X.mode === 'practice') s.checked[id] = true;
    if (X.fbWrong && i !== qById(id)?.answer) { s.checked[id] = true; render(); return; }
    render();
    if (X.mode === 'exam' && X.qi < s.qs.length - 1) setTimeout(() => { X.qi++; render(); }, 280);
  },
  qgo: el => { X.qi = +el.dataset.i; render(); },
  qmove: el => { X.qi += +el.dataset.d; render(); },
  secGo: el => { X.si = +el.dataset.i; X.qi = 0; render(); },
  flag() { const s = X.secs[X.si], id = s.qs[X.qi]; s.flags[id] = !s.flags[id]; render(); },
  mark() { const id = X.secs[X.si].qs[X.qi]; const i = S.marks.indexOf(id); i >= 0 ? S.marks.splice(i, 1) : S.marks.push(id); save(); render(); },
  elimMode() { X.elimMode = !X.elimMode; toast(X.elimMode ? 'اضغط على الخيار لاستبعاده' : 'تم إيقاف الاستبعاد'); render(); },
  pad: openPad,
  submitSec: () => submitSection(false),
  reviewAns() { X.review = true; X.si = 0; X.qi = 0; go('#/exam'); },
  retryWrong() {
    const qs = X.secs.flatMap(s => s.qs.filter(id => s.ans[id] !== qById(id).answer));
    if (!qs.length) return toast('لا توجد أخطاء 🎉');
    startSession({ title: 'إعادة الأخطاء', kind: 'practice', mode: 'practice', sections: [{ title: 'الأخطاء', qs }] });
  },
  shareResult,
  fs(el) { S.settings.fs = Math.max(13, Math.min(22, S.settings.fs + +el.dataset.d)); save(); applySettings(); },
  async shareApp() {
    const text = `${C.settings.platformName} — للقدرات والتحصيلي: شرح بالفيديو وبنك أسئلة واختبارات محاكية`;
    try { await navigator.share({ title: C.settings.platformName, text, url: C.settings.website || location.href }); } catch { navigator.clipboard?.writeText(text + ' ' + (C.settings.website || location.href)); toast('تم نسخ الرابط'); }
  },
  async resetAll() { if (await ask('سيتم حذف تقدّمك بالكامل. متأكد؟', 'حذف')) { LS.del('lamy_state'); location.hash = ''; location.reload(); } },
  close: closeModal
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const fn = ACT[el.dataset.act] || ADM[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('change', e => {
  const k = e.target.dataset.set; if (!k) return;
  S.settings[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; save(); applySettings();
  if (k === 'hindi') render();
  if (k === 'remindOn' || k === 'remind') setupReminder();
});

/* =====================================================================
   الواجهة الجديدة: الرئيسية، التدريب (ذاكر)، الاختبارات (اختبر)، الدروس (فيديوهات)
   ===================================================================== */
const TG_URL = 'https://t.me/+VGFc6X9ZTKhlOGU8';
const TG_BOT = 'https://t.me/LamiQuestionsBot?start=share';
const myTrack = () => S.profile.track === 'tahsili' ? 'tahsili' : 'qudurat';
const ytId = u => (String(u || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/|live\/)([\w-]{11})/) || [])[1];
const thumbHTML = (url, title) => { const id = ytId(url); return id ? `<img class="thumb" src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="${esc(title)}" loading="lazy">` : /^\.\/(lessons|vtricks)\/[\w-]+\.mp4$/.test(url) ? `<img class="thumb" src="${url.replace(/\.mp4$/, url.includes('/vtricks/') ? '-t.jpg' : '.jpg')}" alt="${esc(title)}" loading="lazy">` : `<div class="thumb ph">🎬</div>`; };
// عشوائية ثابتة: نفس الترتيب لكل الطلاب (للنماذج وتحدي اليوم)
function seeded(str) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; } return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
const sShuffle = (a, seed) => { const r = seeded(seed); a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// الأسئلة التي لم تُحل أولاً
const unsolvedFirst = (pool, n) => { const u = shuffle(pool.filter(q => !S.ans[q.id])), d = shuffle(pool.filter(q => S.ans[q.id])); return u.concat(d).slice(0, n).map(q => q.id); };
const isGroupTopic = t => /الأقسام الأكثر تكرار|^اختبار الدرس/.test(t || '');
const secPool = (tid, sid) => C.questions.filter(q => q.track === tid && (!sid || q.section === sid));
function accOf(qs) { let c = 0, t = 0, n = 0; for (const q of qs) { const a = S.ans[q.id]; if (a) { n++; c += a.c; t += a.c + a.w; } } return { n, pct: t ? Math.round(c / t * 100) : null }; }
function skillsOf(tid, sid) {
  const m = {};
  for (const q of secPool(tid, sid)) { if (isGroupTopic(q.topic)) continue; (m[q.topic || 'عام'] ||= []).push(q); }
  return Object.entries(m).map(([topic, qs]) => ({ topic, qs, ...accOf(qs) })).sort((a, b) => b.qs.length - a.qs.length);
}
function weakTopics(tid, sid) { return skillsOf(tid, sid).filter(s => s.n >= 2 && s.pct < 70).sort((a, b) => a.pct - b.pct); }
// الدرجة المتوقعة: متوسط دقتك في كل قسم (مع نتائج الاختبارات إن وجدت)
function expected() {
  const tid = myTrack(), t = track(tid), parts = (t?.sections || []).map(s => ({ s, ...accOf(secPool(tid, s.id)) }));
  const has = parts.filter(p => p.pct != null), n = parts.reduce((a, p) => a + p.n, 0);
  if (!has.length) return { score: null, parts, n };
  let score = Math.round(has.reduce((a, p) => a + p.pct, 0) / has.length);
  const pr = predicted(); if (pr != null) score = Math.round((score + pr) / 2);
  return { score, parts, n };
}
const ST = () => { S.challenge ||= {}; S.models ||= {}; S.rev ||= {}; return S; };
// تحدي اليوم: ٥ أسئلة متكررة ثابتة لكل الطلاب في نفس اليوم
function challengeQs() { const pool = secPool(myTrack()).filter(q => q.recurring && !q.image); const p = pool.length >= 5 ? pool : secPool(myTrack()); return sShuffle(p, 'ch-' + today()).slice(0, 5).map(q => q.id); }
function planTasks() {
  ST(); const goal = S.profile.goal || 20, done = S.days[today()] || 0, mist = Object.keys(S.mistakes).length;
  return [
    { ok: done >= goal, ic: '✍️', t: `حلّ ${H(goal)} سؤالًا`, d: `حللت ${H(Math.min(done, goal))} من ${H(goal)}`, act: 'focusGo' },
    { ok: S.challenge[today()] != null, ic: '🎯', t: 'تحدي اليوم', d: '٥ أسئلة من الأكثر تكرارًا', act: 'challenge' },
    { ok: !mist || S.rev[today()], ic: '🩹', t: 'راجع أخطاءك', d: mist ? `${H(mist)} سؤال بانتظارك` : 'لا توجد أخطاء 🎉', act: 'revToday' },
    { ok: Object.values(S.done).includes(today()), ic: '🎬', t: 'شاهد درسًا', d: 'درس واحد من التأسيس', act: 'nextLesson' }
  ];
}
function focusInfo() {
  const tid = myTrack(), w = weakTopics(tid)[0];
  if (w) return { title: 'تابع: نقاط ضعفك', sub: `${esc(w.topic)}: حللت ${H(w.n)} من ${H(w.qs.length)} سؤالًا`, topic: w.topic };
  const rec = secPool(tid).filter(q => q.recurring), solved = rec.filter(q => S.ans[q.id]).length;
  if (rec.length) return { title: 'تابع: الأكثر تكرارًا', sub: `حللت ${H(solved)} من ${H(rec.length)} سؤالًا`, recurring: true };
  return { title: 'تابع التدريب', sub: 'أسئلة متنوعة من بنك الأسئلة' };
}
const featCard = (ic, cls, title, sub, href, badge = '', act = '') => `<${act ? 'button' : 'a'} class="feat" ${act ? `data-act="${act}"` : `href="${href}"`}>
  <span class="fic ${cls}">${ic}</span><span class="grow"><b>${title}</b><span class="small muted">${sub}</span></span>${badge}<span class="chev">‹</span></${act ? 'button' : 'a'}>`;

VIEWS.home = () => {
  ST();
  const p = S.profile, done = S.days[today()] || 0, goal = p.goal || 20, pct = Math.min(100, Math.round(done / goal * 100));
  const tid = myTrack(), f = focusInfo(), mist = Object.keys(S.mistakes).filter(qById).length;
  let days = null; if (p.date) { const d = Math.ceil((new Date(p.date) - new Date(today())) / 864e5); if (d >= 0) days = d; }
  const tasks = planTasks(), tdone = tasks.filter(t => t.ok).length;
  const lessons = allLessons().filter(l => p.track === 'both' || l.track === tid), vids = lessons.filter(l => l.video);
  const recQ = secPool(tid).filter(q => /^aks/.test(q.id)), recSecs = new Set(recQ.map(q => (q.text.match(/القسم\s*([٠-٩\d]+)/) || [])[1]).filter(Boolean)).size;
  const ch = S.challenge[today()], ex = expected(), target = p.target || 75, wa = C.settings.whatsapp;
  const newVid = vids[vids.length - 1];
  return `
  <div class="greet"><b>مرحبًا ${esc(p.name)} 👋</b>${days != null ? `<span class="muted"> · باقي ${H(days)} ${days === 1 ? 'يوم' : 'يومًا'} على اختبارك</span>` : ''}</div>
  <div class="card dash">
    <div class="row between" style="align-items:flex-start">
      <div class="grow"><div class="goal">هدف اليوم: ${H(goal)} سؤالًا</div><h2>${f.title}</h2><p>${f.sub}</p></div>
      <div class="ring big" style="--p:${pct}"><span>${H(done)}<small>من ${H(goal)}</small></span></div>
    </div>
    <button class="btn block white" data-act="focusGo">تابع ‹</button>
  </div>
  ${freshCard()}
  ${typeof aiHomeCard === 'function' ? aiHomeCard() : ''}
  ${days != null ? featCard('🎯', 'teal', `خطتك: باقي ${H(days)} ${days === 1 ? 'يوم' : 'أيام'}`, `مهام اليوم: أنجزت ${H(tdone)} من ${H(tasks.length)}`, '#/plan')
    : featCard('📅', 'teal', 'حدّد موعد اختبارك', 'نرسم لك خطة يومية حتى يوم الاختبار', '', '', 'editProfile')}
  <a class="feat hl" href="central/index.html" style="text-decoration:none"><span class="fic big">📝</span><div class="grow"><b>الاختبارات المركزية</b><div class="small muted">من الأول الابتدائي إلى الأول الثانوي</div></div><span class="badge new">جديد</span></a>
  ${recQ.length ? featCard('🔥', 'red', 'الأقسام الأكثر تكرارًا', `${H(recSecs)} قسمًا بأرقامها · ${H(recQ.length)} سؤالًا بالحل`, '#/recur', '<span class="badge new">جديد</span>') : ''}
  ${mist ? featCard('🔄', 'orange', 'راجع أخطاءك', 'أسئلة أخطأت فيها وحان وقت مراجعتها', '#/review', `<span class="badge num">${H(mist)}</span>`) : ''}
  ${featCard('📘', 'blue', 'التأسيس — ابدأ من الصفر', `${H(lessons.length)} درسًا بالترتيب · ${H(vids.length)} درسًا بالفيديو`, '#/lessons', '', '').replace('class="feat"', 'class="feat hl"')}
  <div class="promo tg"><span class="fic big">✈️</span><div class="grow"><b>ملفات وكتب مجانية على تليجرام</b><span class="small">ملازم PDF بالحل وأسئلة متكررة أولًا بأول</span></div><a class="btn sm" href="${TG_URL}" target="_blank" rel="noopener">انضم</a></div>
  <div class="promo help"><span class="fic big">🤝</span><div class="grow"><b>ساعدنا نحدّث الأسئلة المتكررة</b><span class="small">اختبرت قريب؟ شاركنا الأسئلة التي تتذكرها على تليجرام ليستفيد غيرك</span></div><a class="btn sm acc" href="${TG_BOT}" target="_blank" rel="noopener">شارك</a></div>
  <div class="card">
    <div class="row"><span class="fic gold">🎯</span><div class="grow"><b style="font-size:18px">تحدي اليوم</b><div class="small muted">٥ أسئلة من الأكثر تكرارًا · الأسئلة نفسها لجميع الطلاب اليوم</div></div></div>
    ${ch != null ? `<div class="row between" style="margin-top:10px"><span class="pill ${ch >= 4 ? 'ok' : ch <= 2 ? 'bad' : ''}">نتيجتك: ${H(ch)} من ٥</span><button class="btn ghost sm" data-act="challenge">أعد التحدي</button></div>`
      : `<button class="btn block acc" style="margin-top:12px" data-act="challenge">ابدأ التحدي</button>`}
  </div>
  <a class="card row expect" href="#/stats">
    <div class="ring big green" style="--p:${ex.score ?? 0}"><span>${ex.score != null ? H(ex.score) : '—'}</span></div>
    <div class="grow"><b style="font-size:18px">درجتك المتوقعة</b>
      <div class="small muted">${ex.parts.map(x => `${esc(x.s.name)} ${x.pct != null ? H(x.pct) : '—'}`).join(' • ')} • هدفك ${H(target)}</div>
      ${ex.n < 20 ? `<div class="small" style="color:var(--ok);font-weight:700">حلّ ${H(20 - ex.n)} سؤالًا ليصبح التقدير أدق</div>` : ''}</div><span class="chev">‹</span></a>
  ${newVid ? `<a class="card newvid" href="#/lesson/${newVid.id}"><div class="grow"><b class="small" style="color:var(--bad)">جديد في الفيديوهات</b><h3 style="margin:4px 0">${esc(newVid.title)}</h3><span class="small muted">شاهد الدرس ثم تدرّب ▶</span></div>${thumbHTML(newVid.video, newVid.title)}</a>` : ''}
  ${!S.level ? `<div class="card row between"><div><b>🎯 اختبار تحديد المستوى</b><div class="small muted">يكشف نقاط ضعفك ويحدد مستواك</div></div><button class="btn acc sm" data-act="placement">ابدأ</button></div>` : ''}
  <h3>ابدأ بسرعة</h3>
  <div class="grid3 m4">
    <button class="tile" data-act="quick"><span class="ic">⚡</span>تدريب سريع<small>١٠ أسئلة</small></button>
    <a class="tile" href="#/practice"><span class="ic">✍️</span>ذاكر<small>حسب المهارة</small></a>
    <a class="tile" href="#/tests"><span class="ic">⏱️</span>اختبر<small>نماذج محاكية</small></a>
    <a class="tile" href="#/learn"><span class="ic">🎬</span>فيديوهات<small>شرح وحيل</small></a>
    <a class="tile" href="#/fresh"><span class="ic">🔥</span>الجديد شديد<small>أسئلة مؤخرًا</small></a>
    <a class="tile" href="#/pdfs"><span class="ic">📄</span>الملازم<small>PDF</small></a>
    <a class="tile" href="#/school"><span class="ic">🏫</span>مدرسة لامي<small>الدورات الحضورية</small></a>
  </div>`;
};

VIEWS.plan = () => {
  const p = S.profile, tasks = planTasks();
  const d = p.date ? Math.ceil((new Date(p.date) - new Date(today())) / 864e5) : null;
  return `<div class="card hero"><h2>🎯 خطتك اليومية</h2><p>${d != null && d >= 0 ? `باقي ${H(d)} يومًا على اختبارك` : 'حدّد موعد اختبارك من «تعديل بياناتي»'} · أنجزت ${H(tasks.filter(t => t.ok).length)} من ${H(tasks.length)}</p></div>
  ${tasks.map(t => `<div class="list-item ${t.ok ? 'done' : ''}"><div class="ic">${t.ok ? '✅' : t.ic}</div><div class="grow"><b>${t.t}</b><span class="small muted">${t.d}</span></div>${t.ok ? '<span class="pill ok">تم</span>' : `<button class="btn sm" data-act="${t.act}">ابدأ</button>`}</div>`).join('')}
  ${typeof aiPlanBtn === 'function' ? aiPlanBtn() : ''}
  <button class="btn ghost block" data-act="editProfile">📅 تعديل موعد الاختبار والهدف اليومي</button>`;
};

/* ---------- التدريب (ذاكر) ---------- */
VIEWS.practice = (sid) => {
  ST();
  const tid = myTrack(), t = track(tid); sid = section(tid, sid) ? sid : t.sections[0]?.id;
  const sec = section(tid, sid), pool = secPool(tid, sid), lessons = allLessons().filter(l => l.track === tid);
  const rec = pool.filter(q => q.recurring), recDone = rec.filter(q => S.ans[q.id]).length;
  const aks = pool.filter(q => /^aks/.test(q.id)), recSecs = new Set(aks.map(q => (q.text.match(/القسم\s*([٠-٩\d]+)/) || [])[1]).filter(Boolean)).size;
  const weak = weakTopics(tid, sid), mist = Object.keys(S.mistakes).filter(id => { const q = qById(id); return q && q.track === tid && q.section === sid; }).length;
  const skills = skillsOf(tid, sid);
  return `
  <div class="pagehead"><h1>ذاكر</h1><p class="muted">شرح بعد كل سؤال · على راحتك</p></div>
  <div class="seg big">${t.sections.map(s => `<button class="${s.id === sid ? 'on' : ''}" data-act="nav" data-h="#/practice/${s.id}">${esc(s.name)}</button>`).join('')}</div>
  ${freshCard()}
  ${featCard('📘', 'blue', 'التأسيس — ابدأ من الصفر', `${H(lessons.length)} درسًا بالترتيب · ${H(lessons.filter(l => l.video).length)} بالفيديو`, '#/lessons').replace('class="feat"', 'class="feat hl"')}
  ${aks.length ? featCard('🔥', 'red', '🔴 الأقسام الأكثر تكرارًا', `${H(recSecs)} قسمًا بأرقامها المتداولة · أسئلة بالحل خطوة بخطوة`, '#/recur', '<span class="badge new">جديد</span>') : ''}
  ${C.pdfs.length ? featCard('📖', 'teal', 'ملفات للتحميل', `${H(C.pdfs.length)} ملفًا PDF مجانيًا`, '#/pdfs', '<span class="badge new g">جديد</span>') : ''}
  ${rec.length ? `<div class="card"><div class="row"><span class="fic orange">🔥</span><div class="grow"><b style="font-size:18px">الأكثر تكرارًا في ${esc(sec.name.replace(/^ال/, ''))}</b><div class="small muted">الأسئلة الأكثر ورودًا في الاختبارات</div></div></div>
    ${bar(recDone / rec.length * 100)}<div class="small" style="margin:6px 0 10px;font-weight:700">حللت ${H(recDone)} من ${H(rec.length)} سؤالًا · كل جولة ٢٠ سؤالًا جديدًا</div>
    <button class="btn block" data-act="recRound" data-s="${sid}">${recDone ? 'تابع الجولة التالية' : 'ابدأ الجولة الأولى'}</button></div>` : ''}
  ${weak.length ? featCard('🎯', 'red', 'ركّز على نقاط ضعفك', weak.slice(0, 2).map(w => esc(w.topic)).join(' و'), '', '', 'weakGo') : ''}
  ${featCard('🔄', 'orange', 'أخطائي', mist ? `حان وقت مراجعة ${H(mist)} ${mist === 1 ? 'سؤال' : 'أسئلة'}` : 'لا توجد أخطاء محفوظة', '#/review', mist ? `<span class="badge num">${H(mist)}</span>` : '')}
  <h3 class="muted">حسب المهارة</h3>
  ${skills.length ? skills.map(s => `<button class="feat skill" data-act="skillGo" data-topic="${esc(s.topic)}">
    <span class="fic soft">${skillIcon(s.topic)}</span><span class="grow"><b>${esc(s.topic)}</b><span class="small muted">${H(s.qs.length)} سؤالًا · ${s.pct != null ? 'دقتك ' + H(s.pct) + '٪' : 'لم تبدأ بعد'}</span>${bar(s.n / s.qs.length * 100)}</span><span class="chev">‹</span></button>`).join('')
    : '<div class="empty"><div class="ic">⏳</div>أسئلة هذا القسم قريبًا</div>'}
  ${featCard('🛠️', 'soft', 'تدريب مخصّص', 'اختر القسم والموضوع وعدد الأسئلة بنفسك', '#/custom')}`;
};
function skillIcon(t) {
  const m = [[/نسب|مئوي/, '٪'], [/جبر|معادل|متغير/, '𝑥'], [/هندس|مضلع|مساح/, '📐'], [/مقارن/, '⚖️'], [/إحصاء|احتمال|متوسط/, '📊'], [/دوري|أنماط|متتابع/, '🔁'], [/عد|حياتي|منطق/, '🧠'], [/كسور|قسمة|تبسيط|عشري|مضاعف/, '➗'], [/ترتيب|جمع|عمليات/, '➕'], [/أسس|جذور/, '√'], [/تناظر/, '🔗'], [/استيعاب|مقروء/, '📖'], [/إكمال/, '✍️'], [/خطأ/, '🔍'], [/شاذ/, '🧩']];
  return (m.find(([r]) => r.test(t)) || [, '📝'])[1];
}
VIEWS.custom = () => { const h = VIEWS_old_practice(); return h; };

VIEWS.recur = () => {
  const tid = myTrack();
  const groups = [...new Set(secPool(tid).filter(q => /^aks/.test(q.id)).map(q => q.topic))];
  return `<div class="card hero"><h2>🔴 الأقسام الأكثر تكرارًا</h2><p>أسئلة الأقسام المتداولة بأرقامها، مع الحل خطوة بخطوة والطريقة السريعة</p></div>
  ${groups.map(g => {
    const qs = C.questions.filter(q => q.topic === g), d = qs.filter(q => S.ans[q.id]).length;
    const n = g.match(/المجموعة\s*([٠-٩\d]+)/)?.[1] || '';
    const tests = C.tests.filter(t => t.sections.some(s => (s.qids || []).some(id => qs[0] && String(id).split('-')[0] === String(qs[0].id).split('-')[0])));
    const range = tests.map(t => t.desc?.split('·')[0]?.trim()).filter(Boolean);
    return `<div class="card"><div class="row between"><div><b>المجموعة ${H(n)}</b><div class="small muted">${range.length ? esc(range.join(' و')) + ' · ' : ''}${H(qs.length)} سؤالًا</div></div><span class="pill ${d === qs.length ? 'ok' : ''}">${H(d)}/${H(qs.length)}</span></div>
      ${bar(d / qs.length * 100)}
      <div class="row wrap" style="margin-top:10px"><button class="btn sm" data-act="topicRound" data-topic="${esc(g)}">✍️ تدرّب (٢٠ سؤالًا)</button>${tests.map((t, i) => `<button class="btn ghost sm" data-act="startTest" data-id="${t.id}">📝 الاختبار ${['الأول', 'الثاني', 'الثالث'][i] || H(i + 1)}</button>`).join('')}</div></div>`;
  }).join('') || '<div class="empty">قريبًا</div>'}`;
};

/* ---------- الاختبارات (اختبر) ---------- */
const MODEL_N = 30, SEC_Q = 24, SEC_MIN = 25;
function modelSets(mode) {
  const tid = myTrack(), t = track(tid);
  const ids = (sid) => sShuffle(secPool(tid, sid).filter(q => !/^b\d+l\d+t/.test(q.id)), `models-${tid}-${sid}-v1`);
  if (tid === 'qudurat') {
    const qn = ids('quant'), vb = ids('verbal'), per = SEC_Q * 2;
    const mk = (pool, k, label) => [0, 1].map(j => ({ title: `القسم ${['الأول', 'الثاني', 'الثالث', 'الرابع'][j]} — ${label}`, minutes: SEC_MIN, qs: pool.slice(k * per + j * SEC_Q, k * per + (j + 1) * SEC_Q).map(q => q.id) }));
    if (mode === 'quant') return Array.from({ length: Math.min(MODEL_N, Math.floor(qn.length / per)) }, (_, k) => mk(qn, k, 'كمي'));
    if (mode === 'verbal') return Array.from({ length: Math.min(MODEL_N, Math.floor(vb.length / per)) }, (_, k) => mk(vb, k, 'لفظي'));
    const n = Math.min(MODEL_N, Math.floor(qn.length / per), Math.floor(vb.length / per));
    return Array.from({ length: n }, (_, k) => { const a = mk(qn, k, 'كمي'), b = mk(vb, k, 'لفظي'); return [a[0], b[0], a[1], b[1]].map((s, j) => ({ ...s, title: `القسم ${['الأول', 'الثاني', 'الثالث', 'الرابع'][j]} — ${s.title.split('— ')[1]}` })); });
  }
  const all = sShuffle(secPool(tid), `models-${tid}-v1`), per = SEC_Q;
  return Array.from({ length: Math.min(MODEL_N, Math.floor(all.length / per)) }, (_, k) => [{ title: 'القسم الأول', minutes: SEC_MIN, qs: all.slice(k * per, (k + 1) * per).map(q => q.id) }]);
}
const MODE_NAME = { full: 'الاختبار الكامل', quant: 'كمي فقط', verbal: 'لفظي فقط', all: 'نماذج التحصيلي' };
const MODE_SHORT = { full: 'كامل', quant: 'كمي', verbal: 'لفظي', all: 'تحصيلي' };
VIEWS.tests = (mode) => {
  ST();
  const tid = myTrack(), modes = tid === 'qudurat' ? ['full', 'quant', 'verbal'] : ['all'];
  mode = modes.includes(mode) ? mode : (tid === 'qudurat' ? 'quant' : 'all');
  const sets = modelSets(mode), key = k => `${tid}-${mode}-${k}`;
  const fin = sets.filter((_, k) => S.models[key(k)] != null).length, nextK = sets.findIndex((_, k) => S.models[key(k)] == null);
  const per = sets[0]?.reduce((a, s) => a + s.qs.length, 0) || 0, nsec = sets[0]?.length || 0;
  const pr = expected().score;
  return `
  <div class="pagehead"><h1>اختبر نفسك</h1><p class="muted">مثل الاختبار الحقيقي: تظهر الإجابات في النهاية</p></div>
  ${modes.length > 1 ? `<div class="seg pill3">${modes.map(m => `<button class="${m === mode ? 'on' : ''}" data-act="nav" data-h="#/tests/${m}">${MODE_NAME[m]}</button>`).join('')}</div>` : ''}
  ${sets.length ? `<div class="card dash">
    <div class="row between" style="align-items:flex-start"><span class="fic glass">⏱️</span><span class="pill gold">${MODE_NAME[mode]}</span></div>
    <h2 style="margin-top:14px">نماذج ${mode === 'full' ? 'الاختبار الكامل' : MODE_NAME[mode].replace(' فقط', '')}</h2>
    <p>${H(sets.length)} نموذجًا · كل نموذج ${H(per)} سؤالًا في ${H(nsec)} ${nsec === 2 ? 'قسمين' : 'أقسام'} × ${H(SEC_MIN)} دقيقة · بدون رجوع للقسم السابق، مثل الاختبار المحوسب</p>
    <div class="bar light"><i style="width:${fin / sets.length * 100}%"></i></div><p class="small" style="margin-top:6px">أنهيت ${H(fin)} من ${H(sets.length)} نموذجًا</p>
    ${nextK >= 0 ? `<button class="btn block acc" style="margin-top:10px" data-act="model" data-m="${mode}" data-k="${nextK}">ابدأ نموذج ${MODE_SHORT[mode]} ${H(nextK + 1)}</button>` : '<div class="pill ok" style="margin-top:10px">🏆 أنهيت كل النماذج</div>'}
  </div>
  <h3 class="muted">كل النماذج</h3>
  <div class="mgrid">${sets.map((_, k) => { const r = S.models[key(k)]; return `<button class="${r != null ? 'did' : k === nextK ? 'cur' : ''}" data-act="model" data-m="${mode}" data-k="${k}"><b>${H(k + 1)}</b>${r != null ? `<small>${H(r)}٪</small>` : k === nextK ? '<small>ابدأ</small>' : ''}</button>`; }).join('')}</div>`
  : `<div class="card empty"><div class="ic">⏳</div><b>${MODE_NAME[mode]}: قريبًا</b><div class="small muted">نضيف أسئلة ${mode === 'verbal' || mode === 'full' ? 'اللفظي' : ''} أولًا بأول</div></div>`}
  <div class="grid2">
    <button class="card tcard" data-act="simMode" data-m="${mode}"><span class="fic soft">🗂️</span><b>محاكي ${mode === 'full' ? 'كامل' : MODE_SHORT[mode]} عشوائي</b><span class="small muted">${H(mode === 'full' ? SEC_Q * 4 : SEC_Q * 2)} سؤالًا · أسئلة جديدة كل مرة، والتي لم تحلّها أولًا</span></button>
    <button class="card tcard" data-act="oneSec" data-m="${mode}"><span class="fic soft">⚡</span><b>قسم واحد (${H(SEC_Q)} سؤالًا)</b><span class="small muted">${mode === 'full' ? 'كمي ولفظي' : MODE_SHORT[mode] + ' فقط'} · ${H(SEC_MIN)} دقيقة</span></button>
  </div>
  <button class="card tcard wide" data-act="placement"><span class="fic soft">🎯</span><span class="grow"><b>تحديد المستوى</b><span class="small muted">${S.level ? 'مستواك الحالي: ' + esc(S.level) : 'اعرف درجتك المتوقعة'}</span></span></button>
  <div class="card"><b style="font-size:18px">آخر تقدير لدرجتك: ${pr != null ? H(pr) : '—'}</b><p class="small muted">كل اختبار يحدّث التقدير. اختبر نفسك مرة كل أسبوع وتابع تحسّن درجتك.</p><a href="#/stats" style="color:var(--pri);font-weight:700">اعرض تقدمك بالتفصيل ›</a></div>
  <h3>اختبارات المنصة</h3>
  ${C.tests.filter(t => !t.group).map(t => {
    const best = Math.max(-1, ...S.history.filter(h => h.testId === t.id).map(h => h.pct));
    return `<div class="list-item"><div class="ic">📝</div><div class="grow"><b>${esc(t.title)}</b><span class="small muted">${H(t.sections.length)} قسم · ${H(t.sections.reduce((a, s) => a + (+s.minutes || 0), 0))} دقيقة${best >= 0 ? ' · أفضل نتيجة ' + H(best) + '٪' : ''}</span></div><button class="btn sm" data-act="startTest" data-id="${t.id}">ابدأ</button></div>`;
  }).join('') || '<div class="empty">لا توجد اختبارات بعد</div>'}
  ${histList(8)}`;
};

/* ---------- الدروس (فيديوهات) ---------- */
VIEWS.learn = (sid) => {
  const tid = myTrack(), t = track(tid), lessons = allLessons().filter(l => S.profile.track === 'both' || l.track === tid);
  const tricks = C.tricks.filter(x => x.video);
  const items = lessons.filter(l => l.video && (!sid || l.section === sid));
  return `
  <div class="pagehead"><h1>فيديوهات</h1><p class="muted">شرح الدروس وحيل الحل السريع، وبعدها جرّب على أسئلتها</p></div>
  <div class="grid2">
    <a class="bigbtn" href="#/lessons">📘 دروس التأسيس (${H(lessons.length)})</a>
    <a class="bigbtn orange" href="#/tricks">⚡ حيل سريعة ${tricks.length ? '(' + H(tricks.length) + ')' : '· قريبًا'}</a>
  </div>
  <div class="chips round"><button class="chip ${!sid ? 'on' : ''}" data-act="nav" data-h="#/learn">الكل</button>${t.sections.map(s => `<button class="chip ${s.id === sid ? 'on' : ''}" data-act="nav" data-h="#/learn/${s.id}">${esc(s.name)}</button>`).join('')}</div>
  <div class="vgrid">${items.map(l => {
    const qn = C.questions.filter(q => q.topic === l.topic).length;
    return `<div class="vcard"><a href="#/lesson/${l.id}" class="vthumb">${thumbHTML(l.video, l.title)}<span class="play">▶</span><span class="tag">${esc(l.sectionName.replace(/^ال/, ''))}</span></a>
      <div class="vbody"><b>${esc(l.title)}</b><span class="small muted">${H(esc((l.desc || l.unitName || '').slice(0, 70)))}</span></div>
      ${qn ? `<button class="vbtn" data-act="oneQ" data-topic="${esc(l.topic)}">طبّق على سؤال واحد</button>` : ''}</div>`;
  }).join('') || '<div class="empty">فيديوهات هذا القسم قريبًا</div>'}</div>`;
};
VIEWS.lessons = (tid) => VIEWS_old_learn(tid);

/* ---------- الأوامر الجديدة ---------- */
Object.assign(ACT, {
  focusGo() {
    const f = focusInfo(), tid = myTrack();
    if (f.topic) return startSession({ title: 'تدريب: ' + f.topic, kind: 'practice', mode: 'practice', sections: [{ title: f.topic, qs: unsolvedFirst(C.questions.filter(q => q.topic === f.topic), S.profile.goal || 20) }] });
    if (f.recurring) return startSession({ title: 'الأكثر تكرارًا', kind: 'practice', mode: 'practice', sections: [{ title: 'جولة', qs: unsolvedFirst(secPool(tid).filter(q => q.recurring), 20) }] });
    ACT.quick();
  },
  challenge() { startSession({ title: 'تحدي اليوم', kind: 'challenge', mode: 'practice', sections: [{ title: 'تحدي ' + H(today()), qs: challengeQs() }] }); },
  revToday() { ST(); S.rev[today()] = 1; save(); go('#/review'); },
  nextLesson() { const tid = myTrack(), l = allLessons().find(x => x.track === tid && x.video && !S.done[x.id]) || allLessons().find(x => x.video); l ? go('#/lesson/' + l.id) : go('#/lessons'); },
  recRound(el) { const tid = myTrack(); startSession({ title: 'الأكثر تكرارًا — جولة جديدة', kind: 'practice', mode: 'practice', sections: [{ title: 'جولة ٢٠ سؤالًا', qs: unsolvedFirst(secPool(tid, el.dataset.s).filter(q => q.recurring), 20) }] }); },
  topicRound: el => startSession({ title: el.dataset.topic, kind: 'practice', mode: 'practice', sections: [{ title: 'جولة ٢٠ سؤالًا', qs: unsolvedFirst(C.questions.filter(q => q.topic === el.dataset.topic), 20) }] }),
  skillGo: el => startSession({ title: 'تدريب: ' + el.dataset.topic, kind: 'practice', mode: 'practice', sections: [{ title: el.dataset.topic, qs: unsolvedFirst(C.questions.filter(q => q.topic === el.dataset.topic), 20) }] }),
  weakGo() { const sid = (location.hash.split('/')[2]) || track(myTrack()).sections[0].id, w = weakTopics(myTrack(), sid).slice(0, 3).map(x => x.topic); startSession({ title: 'ركّز على نقاط ضعفك', kind: 'practice', mode: 'practice', sections: [{ title: 'نقاط الضعف', qs: unsolvedFirst(C.questions.filter(q => w.includes(q.topic)), 20) }] }); },
  oneQ: el => startSession({ title: 'طبّق الحيلة', kind: 'practice', mode: 'practice', sections: [{ title: el.dataset.topic, qs: unsolvedFirst(C.questions.filter(q => q.topic === el.dataset.topic), 1) }] }),
  model(el) { const m = el.dataset.m, k = +el.dataset.k, secs = modelSets(m)[k]; if (!secs) return; startSession({ title: `نموذج ${MODE_SHORT[m]} ${H(k + 1)}`, kind: 'model', sections: secs.map(s => ({ ...s })) }); X.modelKey = `${myTrack()}-${m}-${k}`; },
  simMode(el) {
    const m = el.dataset.m, tid = myTrack(), sec = sid => ({ title: '', minutes: SEC_MIN, qs: unsolvedFirst(secPool(tid, sid), SEC_Q) });
    const order = m === 'full' ? ['quant', 'verbal', 'quant', 'verbal'] : m === 'all' ? [''] : [m, m];
    const used = new Set(), secs = order.map((sid, j) => { const p = secPool(tid, sid || undefined).filter(q => !used.has(q.id)); const qs = unsolvedFirst(p, SEC_Q); qs.forEach(id => used.add(id)); return { title: `القسم ${['الأول', 'الثاني', 'الثالث', 'الرابع'][j]}${sid ? ' — ' + (section(tid, sid)?.name || '') : ''}`, minutes: SEC_MIN, qs }; });
    startSession({ title: 'محاكي عشوائي — ' + MODE_NAME[m], kind: 'sim', sections: secs });
  },
  oneSec(el) { const m = el.dataset.m, tid = myTrack(), pool = m === 'full' || m === 'all' ? secPool(tid) : secPool(tid, m); startSession({ title: 'قسم واحد — ' + MODE_NAME[m], kind: 'sim', sections: [{ title: 'قسم واحد', minutes: SEC_MIN, qs: unsolvedFirst(pool, SEC_Q) }] }); }
});


/* ---------- 🔥 الجديد شديد: أسئلة جاءت في الاختبارات مؤخرًا ---------- */
const freshQs = () => C.questions.filter(q => q.fresh && (S.profile.track === 'both' || q.track === myTrack())).sort((a, b) => String(b.fresh).localeCompare(String(a.fresh)));
const freshUnseen = () => { const seen = S.freshSeen || ''; return freshQs().filter(q => String(q.fresh) > seen).length; };
const fmtDay = d => { try { return new Date(d + 'T12:00:00').toLocaleDateString('ar-SA-u-nu-arab', { day: 'numeric', month: 'long' }); } catch (e) { return H(d); } };
function freshCard() {
  const qs = freshQs(), n = freshUnseen();
  return `<a class="feat fresh" href="#/fresh"><span class="fic">🔥</span><span class="grow"><b>الجديد شديد</b><span class="small">${qs.length ? `${H(qs.length)} سؤالًا جاءت في الاختبارات مؤخرًا${qs[0] ? ' · آخر إضافة ' + fmtDay(qs[0].fresh) : ''}` : (lamiTests().length ? H(lamiTests().length) + ' نموذجًا من نماذج لامي بالحل المفصل' : 'أسئلة الاختبارات الأخيرة أولًا بأول')}</span></span>${n ? `<span class="badge new">${H(n)} جديد</span>` : ''}<span class="chev">‹</span></a>`;
}
VIEWS.fresh = () => {
  const qs = freshQs();
  const last = qs[0]?.fresh; if (last && (S.freshSeen || '') < last) { S.freshSeen = last; save(); }
  const groups = {}; qs.forEach(q => (groups[q.fresh] ||= []).push(q));
  const solved = qs.filter(q => S.ans[q.id]).length;
  return `<div class="card hero fresh-hero"><h2>🔥 الجديد شديد</h2><p>أسئلة جاءت للمختبرين مؤخرًا، نضيفها أولًا بأول مع الحل</p>
    ${qs.length ? `${bar(solved / qs.length * 100)}<p class="small" style="margin-top:6px">حللت ${H(solved)} من ${H(qs.length)} سؤالًا</p>
    <button class="btn block white" data-act="freshGo">${solved < qs.length ? 'ابدأ بالأسئلة التي لم تحلّها' : 'أعد التدريب عليها'}</button>` : ''}</div>
  ${qs.length ? Object.entries(groups).map(([d, list]) => `<div class="card"><div class="row between"><b>📅 ${fmtDay(d)}</b><span class="pill">${H(list.length)} سؤالًا</span></div>
      <div class="small muted" style="margin:6px 0">${[...new Set(list.map(q => section(q.track, q.section)?.name).filter(Boolean))].join(' · ')}</div>
      <button class="btn ghost sm" data-act="freshDay" data-d="${esc(d)}">✍️ تدرّب على أسئلة هذا اليوم</button></div>`).join('')
    : lamiTests().length ? '' : `<div class="card empty"><div class="ic">⏳</div><b>لا توجد أسئلة جديدة بعد</b><div class="small muted">أول ما يرسل المختبرون أسئلتهم نضيفها هنا بالحل</div></div>`}
  ${lamiModels()}
  <div class="promo help"><span class="fic big">🤝</span><div class="grow"><b>اختبرت قريب؟</b><span class="small">أرسل لنا الأسئلة التي تتذكرها لنضيفها هنا ويستفيد غيرك</span></div><a class="btn sm acc" href="${TG_BOT}" target="_blank" rel="noopener">شارك</a></div>`;
};
const lamiTests = () => C.tests.filter(t => t.group === 'lami' && (S.profile.track === 'both' || t.track === myTrack()));
function lamiModels() {
  const ts = lamiTests(); if (!ts.length) return '';
  const done = ts.filter(t => S.history.some(h => h.testId === t.id)).length;
  return `<div class="card"><div class="row between"><b>📚 نماذج لامي — القسم الكمي</b><span class="pill">${H(ts.length)} نموذجًا</span></div>
    <p class="small muted" style="margin:6px 0">كل نموذج ٣٠ سؤالًا، والحل المفصل يظهر فور الإجابة الخاطئة. لكل نموذج شرح صوتي خطوة بخطوة وملف PDF محلول.</p>
    ${bar(done / ts.length * 100)}<p class="small" style="margin:6px 0 4px">أنهيت ${H(done)} من ${H(ts.length)} نموذجًا</p></div>
  ${ts.map(t => { const best = Math.max(-1, ...S.history.filter(h => h.testId === t.id).map(h => h.pct)), n = t.sections.reduce((a, s) => a + (s.qids || []).length, 0);
    return `<div class="list-item"><div class="ic">${best >= 0 ? '✅' : '📝'}</div><div class="grow"><b>${esc(t.title)}</b><span class="small muted">${H(n)} سؤالًا${best >= 0 ? ' · أفضل نتيجة ' + H(best) + '٪' : ''} · ${t.video ? '🎥 فيديو الحل كاملًا' : '🎬 شرح صوتي'}${t.pdf ? ' · 📄 ملف محلول' : ''}</span></div>
      <a class="btn ghost sm" href="#/lplay/${encodeURIComponent(t.id)}">🎬 الشرح</a>${t.pdf ? `<a class="btn ghost sm" href="${esc(safeUrl(t.pdf))}" target="_blank" rel="noopener">📄 الملف</a>` : ''}<button class="btn sm" data-act="startTest" data-id="${esc(t.id)}">ابدأ</button></div>`; }).join('')}`;
}
Object.assign(ACT, {
  lamiVid(el) { const t = C.tests.find(x => x.id === el.dataset.id), box = document.getElementById('lv-' + el.dataset.id); if (!t || !box) return; box.innerHTML = box.innerHTML ? '' : `<div class="card">${videoHTML(t.video, 'شرح ' + t.title)}</div>`; },
  freshGo: () => startSession({ title: '🔥 الجديد شديد', kind: 'practice', mode: 'practice', sections: [{ title: 'أسئلة جاءت مؤخرًا', qs: unsolvedFirst(freshQs(), 30) }] }),
  freshDay: el => startSession({ title: '🔥 الجديد شديد — ' + fmtDay(el.dataset.d), kind: 'practice', mode: 'practice', sections: [{ title: fmtDay(el.dataset.d), qs: unsolvedFirst(freshQs().filter(q => q.fresh === el.dataset.d), 50) }] })
});

/* =====================================================================
   لوحة المعلم: إضافة الدروس والفيديوهات والأسئلة والاختبارات ثم نشرها
   ===================================================================== */
async function pinHash(pin) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('lamy-admin-v1'), iterations: 150000 }, k, 256);
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const isAdmin = () => { const ok = sessionStorage.getItem('lamy_admin') === '1' && Date.now() - (+sessionStorage.getItem('lamy_admin_t') || 0) < 2 * 3600000; if (!ok) sessionStorage.removeItem('lamy_admin'); return ok; };
let AQ = { search: '', track: '', section: '' };
VIEWS.admin = (tab = 'home') => {
  if (!isAdmin()) return `<div class="card" style="max-width:420px;margin:30px auto;text-align:center"><div style="font-size:42px">🧑‍🏫</div><h2>دخول المعلم</h2>
    <input type="password" id="pin" placeholder="الرمز السري" autocomplete="current-password" style="text-align:center">
    <button class="btn block" style="margin-top:10px" data-act="admLogin">دخول</button></div>`;
  const tabs = [['home', '🏠 الرئيسية'], ['lessons', '🎬 الدروس'], ['questions', '❓ الأسئلة'], ['bulk', '📥 إضافة جماعية'], ['tests', '⏱️ الاختبارات'], ['extras', '💡 الحيل والملازم'], ['settings', '⚙️ الإعدادات'], ['publish', '🚀 النشر']];
  const draft = !!LS.get('lamy_content_draft', null);
  return `<div class="chips">${tabs.map(([k, n]) => `<button class="chip ${k === tab ? 'on' : ''}" data-act="nav" data-h="#/admin/${k}">${n}</button>`).join('')}</div>
  ${draft ? `<div class="card small" style="background:#fef3c7;color:#78350f;border:0">⚠️ لديك تعديلات محفوظة على هذا الجهاز فقط. اذهب إلى «🚀 النشر» لتصل للطلاب.</div>` : ''}
  ${(ADMV[tab] || ADMV.home)()}`;
};
const ADMV = {};
ADMV.home = () => {
  const ls = allLessons();
  return `<div class="grid2">
    <div class="card"><div class="muted small">الدروس</div><div class="statnum">${H(ls.length)}</div><div class="small muted">${H(ls.filter(l => l.video).length)} بفيديو</div></div>
    <div class="card"><div class="muted small">الأسئلة</div><div class="statnum">${H(C.questions.length)}</div></div>
    <div class="card"><div class="muted small">الاختبارات</div><div class="statnum">${H(C.tests.length)}</div></div>
    <div class="card"><div class="muted small">الحيل والملازم</div><div class="statnum">${H(C.tricks.length + C.pdfs.length)}</div></div></div>
  <div class="card"><b>طريقة العمل</b><ol class="small" style="padding-right:18px;margin:6px 0">
  <li>أضف الدروس وروابط فيديوهاتك (يوتيوب أو جوجل درايف أو رابط مباشر).</li>
  <li>أضف الأسئلة واحداً واحداً، أو الصق ملف أسئلة كامل من «إضافة جماعية».</li>
  <li>اصنع اختباراتك بالأقسام والوقت.</li>
  <li>من «النشر» حمّل ملف المحتوى وارفعه على GitHub فيصل لكل الطلاب فوراً دون تحديث التطبيق.</li></ol></div>
  <button class="btn danger block" data-act="admLogout">خروج من وضع المعلم</button>`;
};
const trackOpts = (v) => C.tracks.map(t => `<option value="${t.id}" ${t.id === v ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
const secOpts = (t, v) => (track(t)?.sections || []).map(s => `<option value="${s.id}" ${s.id === v ? 'selected' : ''}>${esc(s.name)}</option>`).join('');

ADMV.lessons = () => C.tracks.map(t => t.sections.map(s => `
  <div class="card"><div class="row between"><b>${esc(t.name)} — ${esc(s.name)}</b><button class="btn sm" data-act="admUnit" data-t="${t.id}" data-s="${s.id}">+ وحدة</button></div>
  ${s.units.map(u => `<div style="margin-top:12px"><div class="row between"><b class="small">📂 ${esc(u.name)}</b><div class="row"><button class="btn ghost sm" data-act="admLesson" data-t="${t.id}" data-s="${s.id}" data-u="${u.id}">+ درس</button><button class="btn danger sm" data-act="admDelUnit" data-t="${t.id}" data-s="${s.id}" data-u="${u.id}">🗑</button></div></div>
    ${u.lessons.map(l => `<div class="list-item" style="margin-top:6px"><div class="ic">${l.video ? '🎬' : '⏳'}</div><div class="grow"><b>${esc(l.title)}</b><span class="small muted">${esc(l.topic || '')}</span></div><button class="btn ghost sm" data-act="admLesson" data-t="${t.id}" data-s="${s.id}" data-u="${u.id}" data-id="${l.id}">✏️</button></div>`).join('')}</div>`).join('')}
  </div>`).join('')).join('') + `<button class="btn ghost block" data-act="admSection">+ إضافة قسم جديد (مثل: الإنجليزي)</button>`;

ADMV.questions = () => {
  const s = AQ.search.trim();
  const list = C.questions.filter(q => (!AQ.track || q.track === AQ.track) && (!AQ.section || q.section === AQ.section) && (!s || (q.text + q.topic).includes(s)));
  return `<div class="card"><div class="grid2"><select id="aqT" data-act2="aq"><option value="">كل المسارات</option>${trackOpts(AQ.track)}</select>
  <select id="aqS"><option value="">كل الأقسام</option>${AQ.track ? secOpts(AQ.track, AQ.section) : ''}</select></div>
  <input id="aqSearch" placeholder="🔍 ابحث في الأسئلة" value="${esc(AQ.search)}" style="margin-top:8px">
  <div class="row" style="margin-top:8px"><button class="btn ghost sm" data-act="aqFilter">تصفية</button><button class="btn sm" data-act="admQ">+ سؤال جديد</button></div></div>
  <div class="small muted" style="margin:0 4px 8px">${H(list.length)} سؤال</div>
  ${list.slice(0, 150).map(q => `<div class="card admin-q small"><div class="row between"><span class="pill">${esc(track(q.track)?.name || '')} · ${esc(section(q.track, q.section)?.name || '')} · ${esc(q.topic || '')}</span>${q.recurring ? '<span class="pill acc">متكرر</span>' : ''}</div>
    <div style="margin:6px 0">${math(q.text)}</div><div class="muted">✔️ ${math(q.choices[q.answer] ?? '')}</div>
    <div class="row" style="margin-top:6px"><button class="btn ghost sm" data-act="admQ" data-id="${q.id}">✏️ تعديل</button><button class="btn danger sm" data-act="admDelQ" data-id="${q.id}">🗑 حذف</button></div></div>`).join('')}
  ${list.length > 150 ? '<p class="muted small">يُعرض أول ١٥٠ — استخدم البحث</p>' : ''}`;
};

ADMV.bulk = () => `<div class="card"><b>📥 إضافة أسئلة دفعة واحدة</b>
  <p class="small muted">الصق الأسئلة بهذا الشكل، واترك سطراً فارغاً بين كل سؤال والآخر:</p>
  <pre class="preview small" style="white-space:pre-wrap;direction:rtl;unicode-bidi:plaintext;text-align:right">س: ما قيمة \\frac{1}{2} + \\frac{1}{4} ؟
أ) \\frac{3}{4}
ب) \\frac{2}{6}
ج) 1
د) \\frac{1}{8}
الإجابة: أ
الشرح: نوحّد المقامات فيصبح الناتج \\frac{3}{4}</pre>
  <p class="small muted">الكتابة الرياضية: الكسر <code>\\frac{بسط}{مقام}</code> — الجذر <code>\\sqrt{ع}</code> — الأس <code>س^{2}</code> — الضرب <code>\\times</code></p>
  <div class="grid2"><div><label>المسار</label><select id="bkT">${trackOpts('qudurat')}</select></div><div><label>القسم</label><select id="bkS">${secOpts('qudurat')}</select></div></div>
  <label>الموضوع (يربط الأسئلة بالدرس)</label><input id="bkTopic" placeholder="مثال: الكسور">
  <label class="row" style="color:var(--text)"><input type="checkbox" id="bkRec" style="width:auto"> أسئلة متكررة (تجميعات)</label>
  <label class="row" style="color:var(--text)"><input type="checkbox" id="bkFresh" style="width:auto"> 🔥 الجديد شديد (أسئلة جاءت مؤخرًا)</label>
  <label>الأسئلة</label><textarea id="bkText" style="min-height:220px"></textarea>
  <div class="grid2" style="margin-top:10px"><button class="btn ghost" data-act="bkPreview">👁️ معاينة</button><button class="btn" data-act="bkAdd">➕ إضافة</button></div>
  <div id="bkOut"></div></div>`;

ADMV.tests = () => `<button class="btn block" data-act="admTest" style="margin-bottom:12px">+ اختبار جديد</button>` +
  C.tests.map(t => `<div class="list-item"><div class="ic">📝</div><div class="grow"><b>${esc(t.title)}</b><span class="small muted">${t.sections.map(s => esc(s.title) + ' (' + H(s.minutes) + 'د)').join(' · ')}</span></div><button class="btn ghost sm" data-act="admTest" data-id="${t.id}">✏️</button><button class="btn danger sm" data-act="admDelTest" data-id="${t.id}">🗑</button></div>`).join('');

ADMV.extras = () => `<div class="card"><b>💡 حيل الحل (فيديوهات قصيرة)</b><p class="small muted">كل سطر: العنوان | رابط الفيديو | الموضوع</p>
  <textarea id="exTricks" style="min-height:140px">${esc(C.tricks.map(t => [t.title, t.video, t.topic].join(' | ')).join('\n'))}</textarea></div>
  <div class="card"><b>📄 الملازم PDF</b><p class="small muted">كل سطر: العنوان | الرابط</p>
  <textarea id="exPdfs" style="min-height:120px">${esc(C.pdfs.map(p => [p.title, p.url].join(' | ')).join('\n'))}</textarea></div>
  <button class="btn block" data-act="exSave">💾 حفظ</button>`;

ADMV.settings = () => { const s = C.settings; return `<div class="card">
  <label>اسم المنصة</label><input id="stName" value="${esc(s.platformName)}">
  <label>الشعار الفرعي</label><input id="stTag" value="${esc(s.tagline || '')}">
  <label>رقم الواتساب (بالصيغة الدولية بدون +)</label><input id="stWa" value="${esc(s.whatsapp || '')}">
  <label>أرقام التواصل (افصل بفاصلة)</label><input id="stPh" value="${esc((s.phones || []).join(', '))}">
  <label>رابط الموقع</label><input id="stWeb" value="${esc(s.website || '')}">
  <label>رابط ملف المحتوى على GitHub (للتحديث التلقائي)</label><input id="stRemote" dir="ltr" value="${esc(s.remoteContentUrl || '')}" placeholder="https://emadowis90-ui.github.io/lamy-app/content.json">
  <label>نبذة</label><textarea id="stAbout">${esc(s.about || '')}</textarea>
  <label>الرمز السري للمعلم</label><input id="stPin" type="password" autocomplete="new-password" placeholder="اتركه فارغاً لإبقاء الرمز الحالي (٨ أحرف على الأقل)">
  <button class="btn block" style="margin-top:12px" data-act="stSave">💾 حفظ</button></div>`; };

ADMV.publish = () => `<div class="card"><b>🚀 نشر المحتوى للطلاب</b><ol class="small" style="padding-right:18px">
  <li>اضغط «تحميل ملف المحتوى» فيُحفظ ملف <code>content.json</code>.</li>
  <li>افتح مستودع التطبيق على GitHub ← مجلد <code>www</code> ← Add file ← Upload files، وارفع الملف مكان القديم ثم Commit.</li>
  <li>خلال دقيقة يصل المحتوى الجديد لكل الطلاب تلقائياً (بشرط وضع رابط الملف في الإعدادات).</li></ol>
  <button class="btn block" data-act="pubDownload">⬇️ تحميل ملف المحتوى content.json</button>
  <label>أو استيراد ملف محتوى</label><input type="file" id="pubFile" accept=".json,application/json">
  <button class="btn ghost block" style="margin-top:8px" data-act="pubImport">⬆️ استيراد</button>
  <button class="btn danger block" style="margin-top:8px" data-act="pubReset">↩️ إلغاء تعديلاتي والرجوع للمنشور</button></div>`;

/* ---- منطق لوحة المعلم ---- */
function parseBulk(text) {
  const map = { 'أ': 0, 'ا': 0, 'إ': 0, 'ب': 1, 'ج': 2, 'د': 3, 'ه': 4, 'a': 0, 'b': 1, 'c': 2, 'd': 3 };
  const toW = s => s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  return text.replace(/\r/g, '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(block => {
    const q = { text: [], choices: [], answer: -1, explain: '' };
    for (let line of block.split('\n').map(l => l.trim()).filter(Boolean)) {
      let m;
      if ((m = line.match(/^(?:الإجابة|الاجابة|الجواب|الإجابة الصحيحة)\s*[:：\-]\s*(.+)$/))) {
        const v = m[1].trim(), k = v.replace(/[()\s.]/g, '')[0]?.toLowerCase();
        q.answer = k in map && v.replace(/[()\s.]/g, '').length <= 2 ? map[k] : q.choices.findIndex(c => c === v);
      } else if ((m = line.match(/^(?:الشرح|الحل|التوضيح)\s*[:：\-]\s*(.+)$/))) q.explain = m[1];
      else if ((m = line.match(/^[(\[]?([أابجدهـabcdABCD])[)\].\-:]\s*(.+)$/)) && (q.text.length || q.choices.length)) {
        let c = m[2].trim(); if (c.endsWith('*')) { c = c.slice(0, -1).trim(); q.answer = q.choices.length; }
        q.choices.push(c);
      } else if (!q.choices.length) q.text.push(line.replace(/^(?:س\s*[:：.\-]|سؤال\s*\d*\s*[:：.\-]|[0-9٠-٩]+\s*[).\-:])\s*/, ''));
      else if (q.explain) q.explain += ' ' + line;
    }
    q.text = toW(q.text.join(' ')); q.choices = q.choices.map(toW); q.explain = toW(q.explain);
    q.ok = q.text && q.choices.length >= 2 && q.answer >= 0 && q.answer < q.choices.length;
    return q;
  });
}
const ADM = {
  async admLogin() {
    const L = LS.get('lamy_pin_lock', { n: 0, until: 0 });
    if (Date.now() < L.until) return toast('محاولات كثيرة، حاول بعد ' + H(Math.ceil((L.until - Date.now()) / 60000)) + ' دقيقة');
    const ok = !!C.settings.adminPinHash && (await pinHash($('#pin').value)) === C.settings.adminPinHash;
    if (ok) { LS.set('lamy_pin_lock', { n: 0, until: 0 }); sessionStorage.setItem('lamy_admin', '1'); sessionStorage.setItem('lamy_admin_t', Date.now()); render(); }
    else { L.n++; if (L.n >= 5) { L.until = Date.now() + 15 * 60000; L.n = 0; } LS.set('lamy_pin_lock', L); toast('الرمز غير صحيح'); }
  },
  admLogout() { sessionStorage.removeItem('lamy_admin'); go('#/me'); },
  admSection() {
    modal(`<h3>قسم جديد</h3><label>المسار</label><select id="nsT">${trackOpts()}</select><label>اسم القسم</label><input id="nsN" placeholder="مثال: الإنجليزي"><label>أيقونة</label><input id="nsI" value="📘">
    <button class="btn block" style="margin-top:12px" data-act="nsSave">حفظ</button>`);
  },
  nsSave() { const n = $('#nsN').value.trim(); if (!n) return; track($('#nsT').value).sections.push({ id: uid('s'), name: n, icon: $('#nsI').value, units: [] }); saveDraft(); closeModal(); render(); },
  async admUnit(el) { const n = await ask('اسم الوحدة الجديدة:', 'إضافة', ''); if (!n) return; section(el.dataset.t, el.dataset.s).units.push({ id: uid('u'), name: n, lessons: [] }); saveDraft(); render(); },
  async admDelUnit(el) { const s = section(el.dataset.t, el.dataset.s); if (!(await ask('حذف الوحدة وكل دروسها؟', 'حذف'))) return; s.units = s.units.filter(u => u.id !== el.dataset.u); saveDraft(); render(); },
  admLesson(el) {
    const u = section(el.dataset.t, el.dataset.s).units.find(x => x.id === el.dataset.u);
    const l = u.lessons.find(x => x.id === el.dataset.id) || {};
    const topics = [...new Set(C.questions.map(q => q.topic).filter(Boolean))];
    modal(`<h3>${l.id ? 'تعديل درس' : 'درس جديد'}</h3>
    <label>عنوان الدرس</label><input id="alTitle" value="${esc(l.title || '')}">
    <label>رابط الفيديو (يوتيوب / جوجل درايف / رابط mp4)</label><input id="alVideo" dir="ltr" value="${esc(l.video || '')}">
    <label>الموضوع (لربط أسئلة التدريب)</label><input id="alTopic" list="tpl" value="${esc(l.topic || '')}"><datalist id="tpl">${topics.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
    <label>رابط ملف PDF (اختياري)</label><input id="alPdf" dir="ltr" value="${esc(l.pdf || '')}">
    <label>وصف قصير</label><textarea id="alDesc">${esc(l.desc || '')}</textarea>
    <div class="grid2" style="margin-top:12px"><button class="btn" data-act="alSave" data-t="${el.dataset.t}" data-s="${el.dataset.s}" data-u="${u.id}" data-id="${l.id || ''}">💾 حفظ</button>
    ${l.id ? `<button class="btn danger" data-act="alDel" data-t="${el.dataset.t}" data-s="${el.dataset.s}" data-u="${u.id}" data-id="${l.id}">🗑 حذف</button>` : '<button class="btn ghost" data-act="close">إلغاء</button>'}</div>`);
  },
  alSave(el) {
    const u = section(el.dataset.t, el.dataset.s).units.find(x => x.id === el.dataset.u);
    const data = { title: $('#alTitle').value.trim(), video: $('#alVideo').value.trim(), topic: $('#alTopic').value.trim(), pdf: $('#alPdf').value.trim(), desc: $('#alDesc').value.trim() };
    if (!data.title) return toast('اكتب عنوان الدرس');
    const l = u.lessons.find(x => x.id === el.dataset.id);
    l ? Object.assign(l, data) : u.lessons.push({ id: uid('l'), ...data });
    saveDraft(); closeModal(); render(); toast('تم الحفظ');
  },
  alDel(el) { const u = section(el.dataset.t, el.dataset.s).units.find(x => x.id === el.dataset.u); u.lessons = u.lessons.filter(l => l.id !== el.dataset.id); saveDraft(); closeModal(); render(); },
  aqFilter() { AQ = { track: $('#aqT').value, section: $('#aqS').value, search: $('#aqSearch').value }; render(); },
  admQ(el) {
    const q = qById(el.dataset.id) || { track: AQ.track || 'qudurat', section: AQ.section || 'quant', choices: ['', '', '', ''], answer: 0, difficulty: 1 };
    const topics = [...new Set(C.questions.map(x => x.topic).filter(Boolean))];
    modal(`<h3>${q.id ? 'تعديل سؤال' : 'سؤال جديد'}</h3>
    <div class="grid2"><div><label>المسار</label><select id="qT">${trackOpts(q.track)}</select></div>
    <div><label>القسم</label><select id="qS">${secOpts(q.track, q.section)}</select></div></div>
    <label>الموضوع</label><input id="qTopic" list="tpl2" value="${esc(q.topic || '')}"><datalist id="tpl2">${topics.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
    <label>نص السؤال</label><textarea id="qText">${esc(q.text || '')}</textarea>
    <div class="preview" id="qPrev">${math(q.text || '')}</div>
    <label>رابط صورة/شكل (اختياري)</label><input id="qImg" dir="ltr" value="${esc(q.image || '')}">
    ${[0, 1, 2, 3].map(i => `<label class="row" style="color:var(--text)"><input type="radio" name="qAns" value="${i}" style="width:auto" ${q.answer === i ? 'checked' : ''}> الخيار ${LETTERS[i]} ${i === 0 ? '<span class="muted small">(حدّد الإجابة الصحيحة)</span>' : ''}</label><input class="qCh" value="${esc(q.choices[i] || '')}">`).join('')}
    <label>الشرح / الحل</label><textarea id="qExp">${esc(q.explain || '')}</textarea>
    <label>رابط فيديو شرح الحل (اختياري)</label><input id="qVid" dir="ltr" value="${esc(q.explainVideo || '')}">
    <div class="grid2"><div><label>الصعوبة</label><select id="qDiff"><option value="1">سهل</option><option value="2">متوسط</option><option value="3">صعب</option></select></div>
    <div><label>&nbsp;</label><label class="row" style="color:var(--text)"><input type="checkbox" id="qRec" style="width:auto" ${q.recurring ? 'checked' : ''}> متكرر</label><label class="row" style="color:var(--text)"><input type="checkbox" id="qFresh" style="width:auto" ${q.fresh ? 'checked' : ''}> 🔥 الجديد شديد</label></div></div>
    <button class="btn block" style="margin-top:12px" data-act="qSave" data-id="${q.id || ''}">💾 حفظ السؤال</button>`);
    $('#qDiff').value = q.difficulty || 1;
  },
  qSave(el) {
    const ch = $$('.qCh').map(i => i.value.trim()).filter(Boolean), ans = +($('input[name=qAns]:checked')?.value ?? 0);
    const data = { track: $('#qT').value, section: $('#qS').value, topic: $('#qTopic').value.trim(), text: $('#qText').value.trim(), image: $('#qImg').value.trim(), choices: ch, answer: ans, explain: $('#qExp').value.trim(), explainVideo: $('#qVid').value.trim(), difficulty: +$('#qDiff').value, recurring: $('#qRec').checked };
    const old = qById(el.dataset.id); data.fresh = $('#qFresh').checked ? (old?.fresh || today()) : undefined;
    if (!data.text || ch.length < 2) return toast('أكمل نص السؤال وخيارين على الأقل');
    if (ans >= ch.length) return toast('الإجابة الصحيحة على خيار فارغ');
    const q = qById(el.dataset.id);
    q ? Object.assign(q, data) : C.questions.push({ id: uid('q'), ...data });
    saveDraft(); closeModal(); render(); toast('تم حفظ السؤال');
  },
  async admDelQ(el) { if (!(await ask('حذف السؤال؟', 'حذف'))) return; C.questions = C.questions.filter(q => q.id !== el.dataset.id); saveDraft(); render(); },
  bkPreview() {
    const r = parseBulk($('#bkText').value);
    $('#bkOut').innerHTML = `<p class="small"><b>${H(r.filter(q => q.ok).length)}</b> سؤال سليم، و<b>${H(r.filter(q => !q.ok).length)}</b> يحتاج تصحيح</p>` + r.map((q, i) => `<div class="card small admin-q" style="${q.ok ? '' : 'border-right-color:var(--bad)'}"><b>${H(i + 1)})</b> ${math(q.text)}<div>${q.choices.map((c, j) => `<div class="${j === q.answer ? 'pill ok' : ''}">${LETTERS[j]}) ${math(c)}</div>`).join('')}</div>${q.ok ? '' : '<div class="pill bad">ناقص: تأكد من الخيارات وسطر «الإجابة:»</div>'}</div>`).join('');
  },
  bkAdd() {
    const r = parseBulk($('#bkText').value).filter(q => q.ok);
    if (!r.length) return toast('لا توجد أسئلة سليمة — اضغط معاينة');
    const base = { track: $('#bkT').value, section: $('#bkS').value, topic: $('#bkTopic').value.trim(), recurring: $('#bkRec').checked, difficulty: 1, ...($('#bkFresh')?.checked ? { fresh: today() } : {}) };
    r.forEach(q => C.questions.push({ id: uid('q'), ...base, text: q.text, choices: q.choices, answer: q.answer, explain: q.explain }));
    saveDraft(); toast(`تمت إضافة ${H(r.length)} سؤال ✅`); $('#bkText').value = ''; $('#bkOut').innerHTML = '';
  },
  admTest(el) {
    const lt = C.tests.find(x => x.id === el.dataset.id && x.group === 'lami');
    if (lt) return modal(`<h3>${esc(lt.title)}</h3>
    <label>العنوان</label><input id="tsName" value="${esc(lt.title)}"><label>وصف</label><input id="tsDesc" value="${esc(lt.desc || '')}">
    <label>رابط فيديو شرح النموذج (يوتيوب / جوجل درايف / mp4)</label><input id="tsVideo" dir="ltr" value="${esc(lt.video || '')}">
    <p class="small muted">أسئلة النموذج ثابتة (${H(lt.sections[0].qids.length)} سؤالًا) ولا تتغير من هنا.</p>
    <button class="btn block" style="margin-top:10px" data-act="tsSave" data-id="${lt.id}">💾 حفظ</button>`);
    const t = C.tests.find(x => x.id === el.dataset.id) || { title: '', track: 'qudurat', desc: '', sections: [{ title: 'القسم الأول — كمي', minutes: 25, pick: { track: 'qudurat', section: 'quant' }, count: 24 }] };
    const row = (s, i) => `<div class="card" style="background:var(--soft)"><b class="small">القسم ${H(i + 1)}</b>
      <input class="tsTitle" placeholder="عنوان القسم" value="${esc(s.title)}" style="margin-top:6px">
      <div class="grid3" style="margin-top:6px"><input class="tsMin" type="number" value="${s.minutes}" title="الدقائق" placeholder="دقائق">
      <input class="tsCount" type="number" value="${s.count || 10}" placeholder="عدد الأسئلة">
      <select class="tsPick"><option value="">كل الأسئلة</option>${C.tracks.flatMap(tr => tr.sections.map(se => `<option value="${tr.id}|${se.id}" ${s.pick?.track === tr.id && s.pick?.section === se.id ? 'selected' : ''}>${esc(tr.name)} - ${esc(se.name)}</option>`)).join('')}</select></div>
      <input class="tsTopic" placeholder="موضوع محدد (اختياري)" value="${esc(s.pick?.topic || '')}" style="margin-top:6px"></div>`;
    window.__tsRow = row;
    modal(`<h3>${t.id ? 'تعديل اختبار' : 'اختبار جديد'}</h3>
    <label>العنوان</label><input id="tsName" value="${esc(t.title)}"><label>وصف</label><input id="tsDesc" value="${esc(t.desc || '')}">
    <p class="small muted">الأسئلة تُسحب عشوائياً من بنك الأسئلة حسب القسم والموضوع — فيأخذ كل طالب نسخة مختلفة.</p>
    <div id="tsRows">${t.sections.map(row).join('')}</div>
    <button class="btn ghost block" data-act="tsAddRow">+ قسم</button>
    <button class="btn block" style="margin-top:10px" data-act="tsSave" data-id="${t.id || ''}">💾 حفظ الاختبار</button>`);
  },
  tsAddRow() { const d = document.createElement('div'); d.innerHTML = window.__tsRow({ title: 'القسم ' + ($$('.tsTitle').length + 1), minutes: 25, count: 24 }, $$('.tsTitle').length); $('#tsRows').appendChild(d.firstElementChild); },
  tsSave(el) {
    const lt = C.tests.find(x => x.id === el.dataset.id && x.group === 'lami');
    if (lt) { lt.title = $('#tsName').value.trim() || lt.title; lt.desc = $('#tsDesc').value.trim(); lt.video = $('#tsVideo').value.trim(); saveDraft(); closeModal(); render(); toast('تم الحفظ'); return; }
    const titles = $$('.tsTitle'), mins = $$('.tsMin'), cnts = $$('.tsCount'), picks = $$('.tsPick'), tops = $$('.tsTopic');
    const sections = titles.map((x, i) => { const [tr, se] = (picks[i].value || '|').split('|'); return { title: x.value || 'قسم', minutes: +mins[i].value || 10, count: +cnts[i].value || 10, pick: { track: tr || undefined, section: se || undefined, topic: tops[i].value.trim() || undefined } }; });
    const data = { title: $('#tsName').value.trim() || 'اختبار', desc: $('#tsDesc').value.trim(), track: sections[0]?.pick.track || 'qudurat', sections };
    const t = C.tests.find(x => x.id === el.dataset.id);
    t ? Object.assign(t, data) : C.tests.push({ id: uid('t'), ...data });
    saveDraft(); closeModal(); render(); toast('تم حفظ الاختبار');
  },
  async admDelTest(el) { if (!(await ask('حذف الاختبار؟', 'حذف'))) return; C.tests = C.tests.filter(t => t.id !== el.dataset.id); saveDraft(); render(); },
  exSave() {
    const rows = id => $(id).value.split('\n').map(l => l.split('|').map(x => x.trim())).filter(r => r[0]);
    C.tricks = rows('#exTricks').map(([title, video = '', topic = '']) => ({ title, video, topic }));
    C.pdfs = rows('#exPdfs').map(([title, url = '']) => ({ title, url }));
    saveDraft(); toast('تم الحفظ');
  },
  async stSave() {
    Object.assign(C.settings, { platformName: $('#stName').value, tagline: $('#stTag').value, whatsapp: $('#stWa').value.replace(/\D/g, ''), phones: $('#stPh').value.split(/[,،]/).map(x => x.trim()).filter(Boolean), website: $('#stWeb').value.trim(), remoteContentUrl: $('#stRemote').value.trim(), about: $('#stAbout').value });
    const np = $('#stPin').value;
    if (np) { if (np.length < 8) return toast('الرمز يجب أن يكون ٨ أحرف على الأقل'); C.settings.adminPinHash = await pinHash(np); }
    delete C.settings.adminPin;
    saveDraft(); toast('تم الحفظ');
  },
  pubDownload() {
    C.version = (C.version || 0) + 1;
    const b = new Blob([JSON.stringify(C, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'content.json'; a.click();
    toast('تم التحميل — ارفعه على GitHub');
  },
  async pubImport() {
    const f = $('#pubFile').files[0]; if (!f) return toast('اختر ملفاً');
    try { const d = JSON.parse(await f.text()); if (!d.tracks || !d.questions) throw 0; C = d; saveDraft(); toast('تم الاستيراد'); render(); } catch { toast('الملف غير صالح'); }
  },
  async pubReset() { if (!(await ask('إلغاء كل التعديلات غير المنشورة على هذا الجهاز؟', 'إلغاء التعديلات'))) return; LS.del('lamy_content_draft'); location.reload(); }
};
window.__secOpts = t => secOpts(t);
document.addEventListener('input', e => { if (e.target.id === 'qText') window.__prev(); });
window.__prev = () => { const p = $('#qPrev'); if (p) p.innerHTML = math($('#qText').value); };
document.addEventListener('change', e => {
  if (e.target.id === 'aqT') { AQ.track = e.target.value; AQ.section = ''; $('#aqS').innerHTML = '<option value="">كل الأقسام</option>' + (AQ.track ? secOpts(AQ.track) : ''); }
  if (e.target.id === 'qT') $('#qS').innerHTML = secOpts(e.target.value);
  if (e.target.id === 'bkT') $('#bkS').innerHTML = secOpts(e.target.value);
});

/* ========== التشغيل ========== */
(async function init() {
  applySettings();
  if (!(await loadContent())) return;
  document.title = C.settings.platformName;
  render();
  checkReminder();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    try { navigator.serviceWorker.register('sw.js'); } catch {}
  }
})();

/* =====================================================================
   مشغّل شرح نماذج لامي: يعرض كل سؤال ثم خطوات حله واحدة بعد الأخرى
   ويقرؤها بصوت عربي من جهاز الطالب (Web Speech API)
   ===================================================================== */
const LP = { tid: null, qi: 0, si: -1, playing: false, tok: 0, rate: 1, mute: false };
const lpVoice = () => { try { const vs = speechSynthesis.getVoices(); return vs.find(v => /^ar[-_]SA/i.test(v.lang)) || vs.find(v => /^ar/i.test(v.lang)) || null; } catch { return null; } };
try { speechSynthesis.onvoiceschanged = () => {}; speechSynthesis.getVoices(); } catch {}
function lpSay(s) {
  let t = String(s || '').replace(/⟦|⟧/g, '');
  let prev;
  do { prev = t;
    t = t.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, ' $1 على $2 ')
         .replace(/\\sqrt\{([^{}]*)\}/g, ' الجذر التربيعي لـ $1 ')
         .replace(/\^\{٢\}|\^\{2\}/g, ' تربيع ').replace(/\^\{٣\}|\^\{3\}/g, ' تكعيب ')
         .replace(/\^\{([^{}]*)\}/g, ' أس $1 ').replace(/_\{([^{}]*)\}/g, ' $1 ');
  } while (t !== prev);
  return t.replace(/\\times|×/g, ' ضرب ').replace(/\\div|÷/g, ' على ').replace(/\\pi|π/g, ' باي ')
    .replace(/⟸|⇐|⟹|⇒|←|→/g, '، إذن ').replace(/≠/g, ' لا يساوي ').replace(/≤/g, ' أصغر من أو يساوي ').replace(/≥/g, ' أكبر من أو يساوي ')
    .replace(/</g, ' أصغر من ').replace(/>/g, ' أكبر من ').replace(/=/g, ' يساوي ').replace(/\+/g, ' زائد ').replace(/[−–-](?=\s*[0-9٠-٩(س-ي])/g, ' ناقص ')
    .replace(/[٪%]/g, ' بالمئة ').replace(/°/g, ' درجة ').replace(/[()\[\]{}\\]/g, ' ').replace(/\s+/g, ' ').trim();
}
function lpSpeak(text, tok) {
  return new Promise(res => {
    const words = lpSay(text), wait = Math.max(1800, words.length * 75) / LP.rate;
    const v = lpVoice();
    if (LP.mute || !v || !('speechSynthesis' in window)) return setTimeout(res, wait);
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(words); u.voice = v; u.lang = v.lang; u.rate = 0.95 * LP.rate;
      let done = false; const fin = () => { if (!done) { done = true; setTimeout(res, 450 / LP.rate); } };
      u.onend = fin; u.onerror = fin; setTimeout(fin, wait * 3 + 4000);
      speechSynthesis.speak(u);
    } catch { setTimeout(res, wait); }
  });
}
const lpSleep = ms => new Promise(r => setTimeout(r, ms / LP.rate));
const lpTest = () => C.tests.find(t => t.id === LP.tid);
const lpQs = () => { const t = lpTest(); return t ? t.sections.flatMap(s => s.qids || []).map(id => C.questions.find(q => q.id === id)).filter(Boolean) : []; };
const lpStop = () => { LP.playing = false; LP.tok++; try { speechSynthesis.cancel(); } catch {} };
VIEWS.lplay = (tid, qi) => {
  if (LP.tid !== tid) { lpStop(); Object.assign(LP, { tid, qi: 0, si: -1 }); }
  if (qi != null && !isNaN(+qi)) LP.qi = +qi;
  const t = lpTest(); if (!t) return VIEWS.fresh ? VIEWS.fresh() : VIEWS.home();
  return `<div class="card hero"><h2>🎬 شرح ${esc(t.title)}</h2><p>شرح كل سؤال خطوة بخطوة بالصوت</p></div>
  ${t.video ? `<div class="card">${videoHTML(t.video, 'شرح ' + t.title)}</div>` : ''}
  <div class="lp card" id="lp">${lpStage()}</div>
  <div class="lp-ctl card">
    <div class="lp-bar"><i id="lpProg"></i></div>
    <div class="row lp-btns">
      <button class="btn ghost sm" data-act="lpPrev" aria-label="السؤال السابق">⏮</button>
      <button class="btn sm lp-play" id="lpPlay" data-act="lpToggle">${LP.playing ? '⏸ إيقاف' : '▶ تشغيل الشرح'}</button>
      <button class="btn ghost sm" data-act="lpNext" aria-label="السؤال التالي">⏭</button>
      <button class="btn ghost sm" data-act="lpRate" id="lpRate">⏩ ${LP.rate === 1 ? '١×' : H(String(LP.rate)) + '×'}</button>
      <button class="btn ghost sm" data-act="lpMute" id="lpMute">${LP.mute ? '🔇' : '🔊'}</button>
    </div>
    <div class="lp-dots">${lpQs().map((q, i) => `<button class="lp-dot${i === LP.qi ? ' on' : ''}" data-act="lpGo" data-i="${i}">${H(i + 1)}</button>`).join('')}</div>
    ${lpVoice() ? '' : '<p class="small muted" style="margin:8px 0 0">لا يوجد صوت عربي على هذا الجهاز، فيعرض الشرح مكتوبًا بالتتابع. لتفعيل الصوت ثبّت اللغة العربية في إعدادات تحويل النص إلى كلام.</p>'}
    <div class="row" style="margin-top:10px;gap:8px"><button class="btn sm" data-act="startTest" data-id="${esc(t.id)}">📝 ابدأ اختبار النموذج</button>${t.pdf ? `<a class="btn ghost sm" href="${esc(safeUrl(t.pdf))}" target="_blank" rel="noopener">📄 ملف النموذج المحلول</a>` : ''}</div>
  </div>`;
};
function lpStage() {
  const qs = lpQs(), q = qs[LP.qi]; if (!q) return '';
  const st = q.steps || [];
  return `<div class="row between"><b class="lp-num">السؤال ${H(LP.qi + 1)} من ${H(qs.length)}</b>${LP.si >= st.length ? `<span class="pill ok">الإجابة: ${LETTERS[q.answer]}</span>` : ''}</div>
    ${q.image ? `<img class="qimg lp-img" src="${esc(safeUrl(q.image))}" alt="السؤال ${H(LP.qi + 1)}">` : `<div class="qtext">${math(q.text)}</div>`}
    <div class="lp-steps"><ol>${st.map((s, i) => `<li class="${i < LP.si ? 'done' : i === LP.si ? 'cur' : 'hid'}">${math(s).replace(/⟦(.*?)⟧/g, '<b class="sol-ans">$1</b>')}</li>`).join('')}</ol>
    ${LP.si >= st.length ? `<div class="lp-ans">✅ الإجابة الصحيحة: <b>${LETTERS[q.answer]}</b></div>${q.quick ? `<div class="quick lp-quick">⚡ <b>الطريقة السريعة:</b> ${math(q.quick)}</div>` : ''}` : ''}</div>${q.explainVideo ? `<div id="solv-${esc(q.id)}" style="margin-top:8px"><button class="btn ghost sm" data-act="solVid" data-id="${esc(q.id)}">🎥 حل هذا السؤال بالفيديو (من الدقيقة ${fmtT(q.videoAt || 0)})</button></div>` : ''}`;
}
function lpPaint() {
  const box = document.getElementById('lp'); if (!box) return false;
  box.innerHTML = lpStage();
  const qs = lpQs(), q = qs[LP.qi], n = (q?.steps || []).length + 1;
  const p = document.getElementById('lpProg'); if (p) p.style.width = ((LP.qi + Math.min(1, (LP.si + 1) / n)) / qs.length * 100) + '%';
  $$('.lp-dot').forEach((d, i) => d.classList.toggle('on', i === LP.qi));
  const b = document.getElementById('lpPlay'); if (b) b.textContent = LP.playing ? '⏸ إيقاف' : '▶ تشغيل الشرح';
  const cur = box.querySelector('li.cur, .lp-ans'); if (cur && LP.playing) cur.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  return true;
}
async function lpRun() {
  const tok = ++LP.tok; LP.playing = true;
  const alive = () => tok === LP.tok && LP.playing && document.getElementById('lp');
  while (alive()) {
    const qs = lpQs(), q = qs[LP.qi]; if (!q) break;
    const st = q.steps || [];
    if (LP.si < 0) { lpPaint(); await lpSpeak('السؤال ' + (LP.qi + 1), tok); if (!alive()) return; await lpSleep(2500); if (!alive()) return; LP.si = 0; }
    while (LP.si < st.length) { lpPaint(); await lpSpeak(st[LP.si], tok); if (!alive()) return; LP.si++; }
    lpPaint(); await lpSpeak('الإجابة الصحيحة ' + LETTERS[q.answer] + (q.quick ? '. الطريقة السريعة: ' + q.quick : ''), tok); if (!alive()) return;
    await lpSleep(1200); if (!alive()) return;
    if (LP.qi >= qs.length - 1) { LP.playing = false; lpPaint(); toast('انتهى شرح النموذج 👏'); return; }
    LP.qi++; LP.si = -1;
  }
}
Object.assign(ACT, {
  lpToggle() { if (LP.playing) { lpStop(); lpPaint(); } else lpRun(); },
  lpNext() { const was = LP.playing; lpStop(); LP.qi = Math.min(lpQs().length - 1, LP.qi + 1); LP.si = -1; lpPaint(); if (was) lpRun(); },
  lpPrev() { const was = LP.playing; lpStop(); LP.qi = Math.max(0, LP.qi - 1); LP.si = -1; lpPaint(); if (was) lpRun(); },
  lpGo(el) { const was = LP.playing; lpStop(); LP.qi = +el.dataset.i; LP.si = -1; lpPaint(); if (was) lpRun(); },
  lpRate(el) { LP.rate = LP.rate === 1 ? 1.25 : LP.rate === 1.25 ? 1.5 : LP.rate === 1.5 ? 0.75 : 1; el.textContent = '⏩ ' + (LP.rate === 1 ? '١' : H(String(LP.rate))) + '×'; },
  lpMute(el) { LP.mute = !LP.mute; el.textContent = LP.mute ? '🔇' : '🔊'; if (LP.mute) try { speechSynthesis.cancel(); } catch {} },
  lamiVid(el) { go('#/lplay/' + encodeURIComponent(el.dataset.id)); }
});
window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/lplay')) lpStop(); });
