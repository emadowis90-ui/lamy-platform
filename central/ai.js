/* مساعد لامي الذكي داخل الاختبارات المركزية
   يستعمل خادم المساعد نفسه في منصة لامي، ويضيف:
   - «اشرح لي الحل» و«سؤال مشابه» بعد الإجابة في التدريب حسب المهارة
   - «اشرح لي» لكل إجابة خاطئة في مراجعة الاختبار
   - بطاقة «اسأل المساعد» في الصفحة الرئيسية */
const AI_URL = "https://lami-ai.emadowis90.workers.dev/";
const AI_L = ["أ", "ب", "ج", "د"];
let aiCtl = null;

// تحويل صيغة رد المساعد إلى صيغة الرياضيات في هذا القسم ثم إلى HTML
const aiMath = t => String(t)
  .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, "{$1|$2}")
  .replace(/\\sqrt\{([^{}]*)\}/g, "√($1)")
  .replace(/\^\{([^{}]*)\}/g, "^($1)")
  .replace(/\\times|\\cdot/g, "×").replace(/\\div/g, "÷")
  .replace(/\\left|\\right/g, "").replace(/\$/g, "")
  .replace(/[0-9]/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);
const aiFmt = t => aiMath(t).split("\n").map(l => {
  l = l.trim().replace(/^#{1,4}\s*/, "").replace(/^[*\-•]\s+/, "• ");
  return l ? math(l).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>") : "";
}).join("<br>").replace(/(<br>){3,}/g, "<br><br>");
const aiErr = e => `<span class="ai-err">⚠️ ${esc(navigator.onLine === false ? "لا يوجد اتصال بالإنترنت" : (e && e.message) || "تعذّر الاتصال بالمساعد")}</span>`;
const aiDots = (msg = "") => `<span class="ai-typing"><i></i><i></i><i></i></span>${msg ? ` <span class="mut">${msg}</span>` : ""}`;

function aiQ(x, opts, chosen, g, s) {
  return {
    text: x.q, choices: opts, answer: opts.indexOf(x.c[0]),
    chosen: chosen == null ? null : opts.indexOf(chosen),
    topic: `${s} – ${GRADES[g]} – ${x.skill} (الاختبارات المركزية)`,
    explain: x.e || ""
  };
}

async function aiExplain(q, box, btn) {
  aiCtl && aiCtl.abort(); const ctl = aiCtl = new AbortController();
  box.hidden = false; box.innerHTML = aiDots(); if (btn) btn.disabled = true;
  let text = "";
  try {
    const r = await fetch(AI_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "explain", ctx: "central", q }), signal: ctl.signal });
    if (!r.ok) { let m = "تعذّر الاتصال بالمساعد الآن"; try { m = (await r.json()).error || m } catch (e) {} throw new Error(m) }
    const rd = r.body.getReader(), dec = new TextDecoder(); let pend = false, fin = false;
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      text += dec.decode(value, { stream: true });
      if (!pend) { pend = true; requestAnimationFrame(() => { pend = false; if (!fin && box.isConnected) box.innerHTML = aiFmt(text) + '<span class="ai-caret"></span>' }) }
    }
    fin = true;
    if (box.isConnected) box.innerHTML = `<div class="ai-head">🤖 شرح مساعد لامي</div>` + (aiFmt(text) || "لم يصل رد، حاول مرة أخرى.");
  } catch (e) { if (e.name !== "AbortError" && box.isConnected) box.innerHTML = aiErr(e) }
  finally { if (btn) btn.disabled = false; if (ctl === aiCtl) aiCtl = null }
}

async function aiSimilar(q, box, btn) {
  box.hidden = false; box.innerHTML = aiDots("نجهّز لك سؤالًا مشابهًا…"); if (btn) btn.disabled = true;
  try {
    const r = await fetch(AI_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "similar", ctx: "central", q }) });
    const d = await r.json(); if (!r.ok) throw new Error(d.error || "تعذّر إنشاء السؤال");
    if (!box.isConnected) return;
    box.innerHTML = `<div class="ai-head">🔁 سؤال مشابه من مساعد لامي (للتدريب)</div><div class="ai-q">${aiFmt(d.text)}</div>` +
      d.choices.map((c, i) => `<button class="opt ai-opt" data-i="${i}"><i>${AI_L[i]}</i><span>${aiFmt(c)}</span></button>`).join("") + `<div class="ai-ans" hidden></div>`;
    box.querySelectorAll(".ai-opt").forEach(b => b.onclick = () => {
      const i = +b.dataset.i;
      box.querySelectorAll(".ai-opt").forEach((o, k) => { o.disabled = true; if (k === d.answer) o.classList.add("ok"); else if (k === i) o.classList.add("no") });
      const a = box.querySelector(".ai-ans"); a.hidden = false;
      a.innerHTML = `<b>${i === d.answer ? "✓ إجابة صحيحة" : "✗ الإجابة الصحيحة: " + AI_L[d.answer]}</b><div>${aiFmt(d.explain || "")}</div>`;
    });
  } catch (e) { if (box.isConnected) box.innerHTML = aiErr(e) }
  finally { if (btn) btn.disabled = false }
}

const aiRow = () => `<div class="ai-row"><button class="ai-btn" data-ai="ex">🤖 اشرح لي الحل</button><button class="ai-btn ghost" data-ai="sim">🔁 سؤال مشابه</button></div><div class="card ai-box" hidden></div>`;

// بعد الإجابة في التدريب حسب المهارة
const _ask = ask;
ask = function () {
  _ask.apply(this, arguments);
  const it = T.items[T.i]; if (T.mock || it.a === null) return;
  const nx = byId("next"); if (!nx) return;
  nx.parentElement.insertAdjacentHTML("beforebegin", aiRow());
  const box = document.querySelector(".ai-box"), q = aiQ(it.x, it.opts, it.a, T.g, T.s);
  document.querySelector('[data-ai="ex"]').onclick = e => aiExplain(q, box, e.currentTarget);
  document.querySelector('[data-ai="sim"]').onclick = e => aiSimilar(q, box, e.currentTarget);
};

// مراجعة الاختبار: زر شرح لكل إجابة خاطئة
const _finish = finish;
finish = function () {
  const items = T.items.slice(), g = T.g, s = T.s;
  _finish.apply(this, arguments);
  const cards = [...document.querySelectorAll("#app h2 ~ .card")];
  items.forEach((t, i) => {
    const card = cards[i]; if (!card || t.a === t.x.c[0]) return;
    card.insertAdjacentHTML("beforeend", `<div class="ai-row"><button class="ai-btn sm">🤖 اشرح لي</button></div><div class="ai-box in" hidden></div>`);
    const btn = card.querySelector(".ai-btn"), box = card.querySelector(".ai-box");
    btn.onclick = () => aiExplain(aiQ(t.x, t.opts, t.a, g, s), box, btn);
  });
};

// بطاقة المساعد في الصفحة الرئيسية للقسم
const _home = home;
home = function () {
  _home.apply(this, arguments);
  const nm = byId("nm");
  if (!nm || byId("app").querySelector(".ai-home")) return;
  nm.insertAdjacentHTML("afterend", `<a class="card ai-home" href="../index.html#/ai"><span class="ai-ic">🤖</span><span><b>اسأل مساعد لامي الذكي</b><br><span class="mut">اكتب أو صوّر أي سؤال واحصل على الحل خطوة بخطوة</span></span><span class="ai-new">جديد</span></a>`);
};

window.addEventListener("pagehide", () => aiCtl && aiCtl.abort());
if (byId("nm")) home();
