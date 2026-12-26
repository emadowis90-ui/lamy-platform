/* =====================================================================
   ميزات الذكاء الاصطناعي (مساعد لامي)
   تعمل فقط عند ضبط رابط الخادم في إعدادات المحتوى: settings.aiUrl
   ===================================================================== */
const aiOn = () => typeof C !== 'undefined' && !!C?.settings?.aiUrl;
let aiCtl = null; // لإلغاء الطلب الجاري عند الانتقال لشاشة أخرى
const AI_CHAT = { msgs: [], img: null, busy: false };

// تنسيق رد المساعد: نفس محوّل الرياضيات في التطبيق + غامق + أسطر
const aiFmt = t => String(t).split('\n').map(l => { l = l.trim().replace(/^#{1,4}\s*/, '').replace(/^[*\-•]\s+/, '• '); return l ? math(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>') : ''; }).join('<br>').replace(/(<br>){3,}/g, '<br><br>');

async function aiStream(body, box, onDone) {
  aiCtl?.abort(); aiCtl = new AbortController(); const ctl = aiCtl;
  box.innerHTML = '<span class="ai-typing" aria-label="المساعد يكتب"><i></i><i></i><i></i></span>';
  box.setAttribute('aria-busy', 'true');
  let text = '';
  try {
    const r = await fetch(C.settings.aiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
    if (!r.ok) { let m = 'تعذّر الاتصال بالمساعد الآن'; try { m = (await r.json()).error || m; } catch {} throw new Error(m); }
    const rd = r.body.getReader(), dec = new TextDecoder();
    let pending = false;
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      text += dec.decode(value, { stream: true });
      // نحدّث الشاشة مرة واحدة لكل إطار حتى تبقى الحركة سلسة
      if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; if (box.isConnected) box.innerHTML = aiFmt(text) + '<span class="ai-caret"></span>'; }); }
    }
    if (box.isConnected) box.innerHTML = aiFmt(text) || 'لم يصل رد، حاول مرة أخرى.';
  } catch (e) {
    if (e.name === 'AbortError') return;
    if (box.isConnected) box.innerHTML = `<span class="ai-err">⚠️ ${esc(navigator.onLine === false ? 'لا يوجد اتصال بالإنترنت' : e.message)}</span>`;
    text = '';
  } finally { box.removeAttribute('aria-busy'); if (ctl === aiCtl) aiCtl = null; }
  onDone?.(text);
}
window.addEventListener('hashchange', () => aiCtl?.abort());

const aiQ = (q, chosen) => ({ text: q.text, choices: q.choices, answer: q.answer, chosen: chosen ?? null, topic: q.topic, explain: q.explain || (q.steps || []).join(' — ') });

// أزرار تحت حل كل سؤال
function aiExplainBtns(q, chosen) {
  if (!aiOn()) return '';
  return `<div class="ai-row"><button class="btn sm ai" data-act="aiExplain" data-id="${esc(q.id)}" data-c="${chosen ?? ''}">🤖 اشرح لي الحل</button><button class="btn ghost sm" data-act="aiSimilar" data-id="${esc(q.id)}">🔁 سؤال مشابه</button></div><div class="ai-box" id="aib-${esc(q.id)}" hidden></div>`;
}
const aiHomeCard = () => aiOn() ? featCard('🤖', 'blue', 'مساعد لامي الذكي', 'اسأل أو صوّر أي سؤال واحصل على الحل خطوة بخطوة', '#/ai', '<span class="badge new">جديد</span>') : '';
const aiPlanBtn = () => aiOn() ? `<button class="btn block ai" data-act="aiPlan" style="margin-top:10px">🤖 اصنع لي خطة ذكية حسب مستواي</button><div class="ai-box card" id="aiPlanBox" hidden></div>` : '';

Object.assign(ACT, {
  aiExplain(el) {
    const q = qById(el.dataset.id), box = $('#aib-' + CSS.escape(el.dataset.id)); if (!q || !box) return;
    box.hidden = false; el.disabled = true;
    aiStream({ type: 'explain', q: aiQ(q, el.dataset.c === '' ? null : +el.dataset.c) }, box, () => { el.disabled = false; });
  },
  async aiSimilar(el) {
    const q = qById(el.dataset.id), box = $('#aib-' + CSS.escape(el.dataset.id)); if (!q || !box) return;
    box.hidden = false; el.disabled = true;
    box.innerHTML = '<span class="ai-typing" aria-label="جارٍ إنشاء سؤال"><i></i><i></i><i></i></span> <span class="small muted">نجهّز لك سؤالًا مشابهًا…</span>';
    try {
      const r = await fetch(C.settings.aiUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'similar', q: aiQ(q) }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error || 'تعذّر إنشاء السؤال');
      box.dataset.sim = JSON.stringify(d);
      box.innerHTML = `<div class="ai-sim"><div class="small muted">🔁 سؤال مشابه من مساعد لامي (للتدريب فقط)</div><div class="qtext">${math(d.text)}</div>
        ${d.choices.map((c, i) => `<button class="choice" data-act="aiSimPick" data-i="${i}" data-box="${esc(box.id)}"><span class="lt">${LETTERS[i]}</span><span>${math(c)}</span></button>`).join('')}
        <div class="ai-sim-ans" hidden></div></div>`;
    } catch (e) { box.innerHTML = `<span class="ai-err">⚠️ ${esc(navigator.onLine === false ? 'لا يوجد اتصال بالإنترنت' : e.message)}</span>`; }
    el.disabled = false;
  },
  aiSimPick(el) {
    const box = $('#' + CSS.escape(el.dataset.box)), d = JSON.parse(box.dataset.sim || '{}'), i = +el.dataset.i;
    $$('[data-act=aiSimPick]', box).forEach((b, k) => { b.disabled = true; if (k === d.answer) b.classList.add('right'); else if (k === i) b.classList.add('wrong'); });
    const a = $('.ai-sim-ans', box); a.hidden = false;
    a.innerHTML = `<div class="explain"><b>${i === d.answer ? '✅ إجابة صحيحة' : '❌ الإجابة الصحيحة: ' + LETTERS[d.answer]}</b><div style="margin-top:6px">${aiFmt(d.explain || '')}</div></div>`;
  },
  aiPlan(el) {
    const box = $('#aiPlanBox'); if (!box) return; box.hidden = false; el.disabled = true;
    const p = S.profile || {}, tid = myTrack(), all = allLessons().filter(l => p.track === 'both' || l.track === tid), o = overall();
    const days = p.date ? Math.ceil((new Date(p.date) - new Date(today())) / 864e5) : null;
    const weak = weakTopics(tid).slice(0, 12).map(w => ({ topic: w.topic, pct: w.pct, n: w.n }));
    aiStream({ type: 'plan', profile: { track: p.track, days: days != null && days >= 0 ? days : null, goal: p.goal }, weak, overall: o.pct, answered: o.t, lessonsDone: all.filter(l => S.done[l.id]).length, lessonsTotal: all.length }, box, () => { el.disabled = false; });
  },
  aiPickImg() { $('#aiFile')?.click(); },
  aiClearImg() { AI_CHAT.img = null; aiChatPreview(); },
  aiSend() {
    const inp = $('#aiInput'); if (!inp || AI_CHAT.busy) return;
    const t = inp.value.trim(); if (!t && !AI_CHAT.img) return toast('اكتب سؤالك أو أرفق صورة');
    const img = AI_CHAT.img;
    AI_CHAT.msgs.push({ role: 'user', content: t || 'حلّ السؤال في الصورة', img: img ? img.url : null });
    AI_CHAT.img = null; inp.value = ''; AI_CHAT.busy = true;
    const log = $('#aiLog'); log.insertAdjacentHTML('beforeend', aiMsgHTML(AI_CHAT.msgs[AI_CHAT.msgs.length - 1]) + '<div class="ai-msg bot"><div class="ai-bubble" id="aiLast"></div></div>');
    aiChatPreview(); $('#aiLast').scrollIntoView({ block: 'end', behavior: 'smooth' });
    const box = $('#aiLast'); box.removeAttribute('id');
    aiStream({ type: 'chat', messages: AI_CHAT.msgs.map(m => ({ role: m.role, content: m.content })), image: img ? { type: img.type, data: img.data } : null }, box, text => {
      AI_CHAT.busy = false;
      if (text) AI_CHAT.msgs.push({ role: 'assistant', content: text }); else AI_CHAT.msgs.pop();
    });
  },
  aiReset() { aiCtl?.abort(); AI_CHAT.msgs = []; AI_CHAT.img = null; AI_CHAT.busy = false; render(); },
});

const aiMsgHTML = m => `<div class="ai-msg ${m.role === 'user' ? 'me' : 'bot'}"><div class="ai-bubble">${m.img ? `<img src="${m.img}" alt="صورة السؤال">` : ''}${m.role === 'user' ? esc(m.content).replace(/\n/g, '<br>') : aiFmt(m.content)}</div></div>`;
function aiChatPreview() {
  const p = $('#aiPrev'); if (!p) return;
  p.innerHTML = AI_CHAT.img ? `<span class="ai-thumb"><img src="${AI_CHAT.img.url}" alt="الصورة المرفقة"><button class="icon-btn" data-act="aiClearImg" aria-label="إزالة الصورة">✕</button></span>` : '';
}

VIEWS.ai = () => {
  if (!aiOn()) return '<div class="empty"><div class="ic">🤖</div>مساعد لامي غير متاح حاليًا.</div>';
  const tips = ['كيف أحل أسئلة النسبة المئوية بسرعة؟', 'اشرح لي قاعدة الفرق بين مربعين', 'ما الفرق بين التناسب الطردي والعكسي؟'];
  return `<div class="pagehead"><h1>🤖 مساعد لامي</h1><p class="muted">اسأل أي سؤال في القدرات أو التحصيلي، أو صوّر السؤال من كتابك</p></div>
  <div id="aiLog" class="ai-log">${AI_CHAT.msgs.length ? AI_CHAT.msgs.map(aiMsgHTML).join('') :
    `<div class="card"><b>جرّب أن تسأل:</b>${tips.map(t => `<button class="list-item" data-act="aiTip" style="width:100%;margin-top:8px;text-align:right">${esc(t)}</button>`).join('')}</div>`}</div>
  <div class="ai-compose">
    <div id="aiPrev"></div>
    <div class="row"><button class="btn ghost" data-act="aiPickImg" aria-label="إرفاق صورة سؤال">📷</button>
      <textarea id="aiInput" rows="1" placeholder="اكتب سؤالك هنا…" aria-label="سؤالك"></textarea>
      <button class="btn" data-act="aiSend">إرسال</button></div>
    <input type="file" id="aiFile" accept="image/*" hidden>
    ${AI_CHAT.msgs.length ? '<button class="btn ghost sm" data-act="aiReset" style="margin-top:6px">🗑️ محادثة جديدة</button>' : ''}
    <div class="small muted" style="margin-top:6px">المساعد قد يخطئ أحيانًا؛ راجع الحل مع شرح المعلم.</div>
  </div>`;
};
ACT.aiTip = el => { const i = $('#aiInput'); if (i) { i.value = el.textContent; ACT.aiSend(); } };

// تصغير الصورة قبل الإرسال (أسرع وأوفر): أقصى ضلع ١٢٨٠ بكسل
document.addEventListener('change', async e => {
  if (e.target.id !== 'aiFile' || !e.target.files[0]) return;
  try {
    const bmp = await createImageBitmap(e.target.files[0]);
    const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    const url = cv.toDataURL('image/jpeg', 0.85);
    AI_CHAT.img = { type: 'image/jpeg', data: url.split(',')[1], url };
    aiChatPreview();
  } catch { toast('تعذّر قراءة الصورة'); }
  e.target.value = '';
});
document.addEventListener('keydown', e => { if (e.target.id === 'aiInput' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ACT.aiSend(); } });

// إذا رُسمت الشاشة قبل تحميل هذا الملف (يحدث في أول فتح بعد التحديث)، نعيد رسمها لتظهر أزرار المساعد
try { if (typeof C !== 'undefined' && C && aiOn() && document.querySelector('#app')?.children.length) render(); } catch {}
