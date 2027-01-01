/* =====================================================================
   📢 آخر ما جاء للمختبرين — التسريبات اليومية
   مصدران: ملف leaks.json في المستودع (يضيفه المعلم)، وبوت تليجرام (بعد موافقة المعلم)
   ===================================================================== */
const LEAKS_BOT = 'https://lami-bot.emadowis90.workers.dev/leaks';
const LK = { items: [], loaded: false, tab: '', open: {}, pick: {} };

async function leaksLoad() {
  const get = u => fetch(u, { cache: 'no-cache' }).then(r => r.ok ? r.json() : []).catch(() => []);
  const [a, b] = await Promise.all([get('leaks.json?t=' + Date.now()), get(LEAKS_BOT)]);
  const map = {};
  [].concat(Array.isArray(a) ? a : a.items || [], Array.isArray(b) ? b : b.items || []).forEach(x => { if (x && x.id && x.date && (x.text || x.image)) map[x.id] = Object.assign(map[x.id] || {}, x); });
  LK.items = Object.values(map).sort((x, y) => String(y.date).localeCompare(String(x.date)) || String(y.t || '').localeCompare(String(x.t || '')));
  LK.loaded = true;
  const h = location.hash;
  if (h.startsWith('#/leaks') || h === '#/home' || h === '' || h === '#/') { try { render(); } catch (e) {} }
}
const leaksMine = () => LK.items.filter(x => S.profile.track === 'both' || !x.track || x.track === myTrack());
const leaksUnseen = () => { const s = S.leaksSeen || ''; return leaksMine().filter(x => (x.date + (x.t || '')) > s).length; };
const qn = n => n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : H(n) + (n <= 10 ? ' أسئلة' : ' سؤالًا');
const leakDay = d => { const t = today(); if (d === t) return 'اليوم'; const y = new Date(new Date(t + 'T12:00:00') - 864e5).toISOString().slice(0, 10); return d === y ? 'أمس' : fmtDay(d); };

function leaksCard() {
  const qs = leaksMine(), n = leaksUnseen(), td = qs.filter(x => x.date === today()).length;
  const sub = !LK.loaded ? 'أسئلة جاءت للمختبرين يومًا بيوم' : qs.length ? (td ? `اليوم: ${qn(td)} جديد` : `آخر إضافة: ${leakDay(qs[0].date)}`) : 'أسئلة جاءت للمختبرين يومًا بيوم';
  return `<a class="feat leaks" href="#/leaks"><span class="fic">📢</span><span class="grow"><b>آخر ما جاء للمختبرين</b><span class="small">التسريبات اليومية — ${sub}</span></span>${n ? `<span class="badge new">${H(n)} جديد</span>` : '<span class="badge live">يوميًا</span>'}<span class="chev">‹</span></a>`;
}

function leakItem(x, i) {
  const ch = Array.isArray(x.choices) && x.choices.length > 1, ans = Number.isInteger(x.answer) ? x.answer : -1, p = LK.pick[x.id], open = LK.open[x.id] || p != null;
  const sec = x.section ? esc(x.section) : x.track === 'tahsili' ? 'تحصيلي' : 'قدرات';
  return `<div class="card leak">
    <div class="row between"><span class="pill">السؤال ${H(i + 1)} — ${sec}</span>${x.src === 'bot' ? '<span class="small muted">🤝 من المختبرين</span>' : ''}</div>
    ${x.text ? `<div class="qtext" style="margin:10px 0">${math(x.text)}</div>` : ''}
    ${x.image && safeUrl(x.image) ? `<img class="leak-img" src="${esc(safeUrl(x.image))}" alt="صورة السؤال" loading="lazy">` : ''}
    ${ch ? `<div style="margin-top:10px">${x.choices.map((c, k) => { const cls = p == null ? '' : k === ans ? 'right' : k === p ? 'wrong' : ''; return `<button class="choice ${cls}" data-act="leakPick" data-id="${esc(x.id)}" data-k="${k}" ${p != null ? 'disabled' : ''}><span class="lt">${LETTERS[k]}</span><span>${math(c)}</span></button>`; }).join('')}</div>` : ''}
    ${p != null && ans >= 0 ? `<div class="small" style="margin-top:8px;font-weight:700;color:var(${p === ans ? '--ok' : '--bad'})">${p === ans ? '✅ إجابة صحيحة' : '❌ الإجابة الصحيحة: ' + LETTERS[ans]}</div>` : ''}
    ${x.explain ? (open ? `<div class="leak-sol"><b>💡 الحل</b><div>${math(x.explain)}</div></div>` : `<button class="btn ghost sm" style="margin-top:10px" data-act="leakSol" data-id="${esc(x.id)}">💡 اعرض الحل</button>`)
      : `<div class="small muted" style="margin-top:8px">⏳ الحل يُضاف قريبًا</div>`}
  </div>`;
}

VIEWS.leaks = () => {
  ST();
  if (!LK.loaded) { leaksLoad(); return `<div class="card hero leaks-hero"><h2>📢 آخر ما جاء للمختبرين</h2><p>جارٍ التحميل...</p></div>`; }
  let qs = leaksMine();
  const last = qs[0] ? qs[0].date + (qs[0].t || '') : ''; if (last && (S.leaksSeen || '') < last) { S.leaksSeen = last; save(); }
  const tracks = [...new Set(LK.items.map(x => x.track || 'qudurat'))];
  if (LK.tab) qs = qs.filter(x => (x.track || 'qudurat') === LK.tab);
  const groups = {}; qs.forEach(x => (groups[x.date] ||= []).push(x));
  return `<div class="card hero leaks-hero"><h2>📢 آخر ما جاء للمختبرين</h2><p>التسريبات اليومية: أسئلة تذكّرها المختبرون بعد اختبارهم، نراجعها وننشرها يومًا بيوم</p></div>
  ${S.profile.track === 'both' && tracks.length > 1 ? `<div class="chips">${[['', 'الكل'], ['qudurat', 'القدرات'], ['tahsili', 'التحصيلي']].map(([k, t]) => `<button class="chip ${LK.tab === k ? 'on' : ''}" data-act="leakTab" data-k="${k}">${t}</button>`).join('')}</div>` : ''}
  ${qs.length ? Object.entries(groups).map(([d, list]) => `<div class="row between leak-day"><h3>📅 ${leakDay(d)}</h3><span class="pill">${qn(list.length)}</span></div>${list.map(leakItem).join('')}`).join('')
    : `<div class="card empty"><div class="ic">⏳</div><b>لا توجد أسئلة بعد</b><div class="small muted">أول ما يرسل المختبرون أسئلتهم ونراجعها تظهر هنا</div></div>`}
  <div class="promo help"><span class="fic big">🤝</span><div class="grow"><b>اختبرت اليوم؟</b><span class="small">أرسل الأسئلة التي تتذكرها (نص أو صورة) لنضيفها هنا ويستفيد غيرك</span></div><a class="btn sm acc" href="${TG_BOT}" target="_blank" rel="noopener">شارك</a></div>`;
};

Object.assign(ACT, {
  leakPick(el) { LK.pick[el.dataset.id] = +el.dataset.k; render(); },
  leakSol(el) { LK.open[el.dataset.id] = true; render(); },
  leakTab(el) { LK.tab = el.dataset.k; render(); }
});

// البطاقة فوق «الجديد شديد» في الرئيسية
(function () {
  const fc = freshCard;
  freshCard = function () { return leaksCard() + fc(); };
  leaksLoad();
})();
