const LINKS=[["https://www.madtiy.net/exam-ftrh-ola-sfaol/", "https://www.madtiy.net/aktbarat-aol-ftrh2-oll/", "https://www.madtiy.net/test-nhaeh-ole/"], ["https://www.madtiy.net/test-ftrh-ola-thane/", "https://www.madtiy.net/exam-thane-ftreh/", "https://www.madtiy.net/test-nhei-thane-sf/"], ["https://www.madtiy.net/fd1/sf3/exam3/aktbrft3/", "https://www.madtiy.net/fd1/sf3/exam3/exam-ftrh-tow/", "https://www.madtiy.net/fd1/sf3/exam3/test3/"], ["https://www.madtiy.net/fd1/sf4/exam4/aktbrft4/", "https://www.madtiy.net/fd1/sf4/exam4/test-ftrh-altaneh/", "https://www.madtiy.net/fd1/sf4/exam4/test4/"], ["https://www.madtiy.net/fd1/sf5/exam5/aktbrft5/", "https://www.madtiy.net/fd1/sf5/exam5/exam-raba-ftri/", "https://www.madtiy.net/fd1/sf5/exam5/test5/"], ["https://www.madtiy.net/fd1/sf6/exam6/aktbrft6/", "https://www.madtiy.net/fd1/sf6/exam6/nmathg-ftrh2-sads/", "https://www.madtiy.net/fd1/sf6/exam6/test6/"], ["https://www.madtiy.net/fd1/sf7/exam7/aktbrft7/", "https://www.madtiy.net/fd1/sf7/exam7/nmthg-ektbar-1m-ftrh/", "https://www.madtiy.net/fd1/sf7/exam7/test7/"], ["https://www.madtiy.net/fd1/sf8/exam8/aktbrft8/", "https://www.madtiy.net/fd1/sf8/exam8/test-2m-ftreh/", "https://www.madtiy.net/fd1/sf8/exam8/test8/"], ["https://www.madtiy.net/fd1/sf9/exam9/aktbrft9/", "https://www.madtiy.net/fd1/sf9/exam9/exam-threm-alftrh/", "https://www.madtiy.net/fd1/sf9/exam9/test9/"], ["https://www.madtiy.net/fd1/%d8%a7%d9%84%d8%b5%d9%81-%d8%a7%d9%84%d8%a7%d9%88%d9%84-%d8%a7%d9%84%d8%ab%d8%a7%d9%86%d9%88%d9%8a/exam10/aktbrf10/", "https://www.madtiy.net/fd1/%d8%a7%d9%84%d8%b5%d9%81-%d8%a7%d9%84%d8%a7%d9%88%d9%84-%d8%a7%d9%84%d8%ab%d8%a7%d9%86%d9%88%d9%8a/exam10/ftrh2-test-aol-thanoe/", "https://www.madtiy.net/fd1/%d8%a7%d9%84%d8%b5%d9%81-%d8%a7%d9%84%d8%a7%d9%88%d9%84-%d8%a7%d9%84%d8%ab%d8%a7%d9%86%d9%88%d9%8a/exam10/test10/"]];
const $=document.getElementById("app"),$nav=document.getElementById("nav");
const mem={};
const store={get(k){try{return JSON.parse(localStorage.getItem("central_"+k))||mem[k]||[]}catch(e){return mem[k]||[]}},set(k,v){mem[k]=v;try{localStorage.setItem("central_"+k,JSON.stringify(v))}catch(e){}}};
let T=null,timer=null,who="";
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const num=n=>String(n).replace(/\d/g,d=>"٠١٢٣٤٥٦٧٨٩"[d]);
function math(s){return esc(s)
 .replace(/√\(([^()]*)\)/g,'<span class="rt"><i>√</i><span>$1</span></span>')
 .replace(/\^\(([^()]*)\)/g,'<sup>$1</sup>')
 .replace(/\{([^{}|]*)\|([^{}|]*)\}/g,'<span class="fr"><span>$1</span><span>$2</span></span>')}
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const subjects=g=>[...new Set([...Object.keys(BANK),...store.get("custom").map(x=>x.k)].filter(k=>k.startsWith(g+"|")).map(k=>k.split("|")[1]))];
const questions=(g,s)=>[...(BANK[g+"|"+s]||[]),...store.get("custom").filter(x=>x.k===g+"|"+s)];
who=store.get("who")[0]||"";
const byId=i=>document.getElementById(i);
const LOOK={"اللغة العربية":["ض","#c0672f"],"الرياضيات":["√","#0b7a5b"],"العلوم":["⚛","#3b6fd1"],"اللغة الإنجليزية":["A","#8a4fc4"],"الكفايات اللغوية":["ك","#c0672f"]};
const ICONS={home:'<path d="M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',rep:'<path d="M4 20V10M12 20V4M20 20v-7"/>',add:'<path d="M12 5v14M5 12h14"/>',about:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>'};
let goBack=null;
function view(h,tab,parent){$.innerHTML=h;scrollTo(0,0);goBack=parent||null;$.style.animation="none";$.offsetWidth;$.style.animation="";
 $nav.innerHTML=tab?[["home","الرئيسية",home],["rep","تقاريري",report],["about","عن التطبيق",about]].map(([k,t])=>`<button data-v="${k}" class="${k===tab?"on":""}"><svg viewBox="0 0 24 24">${ICONS[k]}</svg>${t}</button>`).join(""):"";
 $nav.querySelectorAll("button").forEach(b=>b.onclick=()=>({home,rep:report,about}[b.dataset.v])());
 const bk=byId("back");if(bk)bk.onclick=()=>goBack()}
function on(sel,fn){$.querySelectorAll(sel).forEach(e=>e.onclick=()=>fn(e.dataset.v,e))}
function stop(){clearInterval(timer);timer=null}
const hero=(t,sub,extra="",back=false)=>`<header class="hero">${back?'<button class="back" id="back">→ رجوع</button>':""}<h1>${t}</h1><p>${sub}</p>${extra}</header>`;
const pct=(a,b)=>b?Math.round(a/b*100):0;
const row=(s,title,sub)=>`<div class="row"><span class="ic" style="background:${LOOK[s][1]}">${LOOK[s][0]}</span><span class="t"><b>${title}</b><span class="mut">${sub}</span></span><span class="mut">‹</span></div>`;

function home(){stop();T=null;
 const log=store.get("log"),n=log.reduce((a,r)=>a+r.n,0),ok=log.reduce((a,r)=>a+r.ok,0);
 const stages=[["المرحلة الابتدائية",0,6],["المرحلة المتوسطة",6,9],["المرحلة الثانوية",9,10]];
 view(hero("الاختبارات المركزية",who?`أهلًا ${esc(who)}`:"تدرّب بثقة",`<div class="stats"><div><b>${num(log.length)}</b>اختبار</div><div><b>${num(n)}</b>سؤال</div><div><b>${num(pct(ok,n))}٪</b>دقتك</div></div>`)+
 `<a class="sec" style="margin-top:12px;text-decoration:none;color:inherit" href="../index.html#/home">→ العودة إلى منصة لامي</a><input id="nm" value="${esc(who)}" placeholder="اكتب اسمك">`+
 stages.map(([t,a,b])=>`<h2>${t}</h2><div class="grid">${GRADES.slice(a,b).map((g,i)=>{const p=g.split(" ");return`<button class="tile g" data-v="${a+i}"><b>${num(i+1)}</b>${p[0]}</button>`}).join("")}</div>`).join(""),"home");
 byId("nm").onchange=e=>{who=e.target.value.trim();store.set("who",[who])};
 on(".g",v=>grade(+v))}

function grade(g){stop();
 view(hero(GRADES[g],"اختر المادة","",true)+subjects(g).map(s=>`<button class="card s" style="display:block;width:100%" data-v="${s}">${row(s,s,num(questions(g,s).length)+" أسئلة"+(s===EN?" · توسع اختياري":""))}</button>`).join("")+`<h2>نماذج وملازم</h2><div class="card"><p class="mut">روابط خارجية من موقع «مادتي» المستقل، وليست من إعداد منصة لامي.</p>${["اختبارات الفترة الأولى","اختبارات الفترة الثانية","الاختبارات النهائية"].map((t,i)=>`<a class="sec" style="margin:8px 0;text-decoration:none;color:inherit" href="${LINKS[g][i]}" target="_blank" rel="noopener noreferrer">${t} ↗</a>`).join("")}</div>`,"home",home);
 on(".s",s=>subject(g,s))}

function subject(g,s){const q=questions(g,s),skills=[...new Set(q.map(x=>x.skill))];
 view(hero(s,GRADES[g],"",true)+`<div class="card"><b>اختبار محاكٍ</b><p class="mut">${num(Math.min(30,q.length))} سؤالًا عشوائيًا · ${num(Math.min(30,q.length))} دقيقة · النتيجة في النهاية</p><button class="pri" id="mock">ابدأ الاختبار</button></div>
 ${(EX[g+"|"+s]||[]).length?`<h2>نماذج اختبارات</h2>`+(EX[g+"|"+s]).map((x,i)=>`<div class="card"><b>${esc(x.t)}</b><p class="mut">${num(x.items.length)} سؤالًا · ${num(x.items.length)} دقيقة</p><button class="pri ex" data-v="${i}">ابدأ</button></div>`).join(""):""}
 <h2>تدرّب حسب المهارة</h2>${skills.map(k=>`<button class="card k" style="display:block;width:100%" data-v="${esc(k)}">${row(s,esc(k),"تصحيح فوري مع الشرح")}</button>`).join("")}`,"home",()=>grade(g));
 byId("mock").onclick=()=>start(g,s,shuffle(q).slice(0,30),true);
 on(".ex",i=>start(g,s,EX[g+"|"+s][+i].items,true));
 on(".k",k=>start(g,s,q.filter(x=>x.skill===k),false))}

function start(g,s,list,mock){stop();
 T={g,s,mock,i:0,left:list.length*60,items:shuffle(list).map(x=>({x,opts:shuffle(x.c.filter(Boolean)),a:null}))};
 if(mock)timer=setInterval(()=>{T.left--;const c=byId("clk");if(c)c.textContent=clock();if(T.left<=0)finish()},1000);
 ask()}
const clock=()=>{const m=Math.floor(T.left/60),s=T.left%60;return num(m)+":"+num(String(s).padStart(2,"0"))};

function ask(){const it=T.items[T.i],done=!T.mock&&it.a!==null,last=T.i===T.items.length-1;
 view(`<div class="top"><button class="pill" id="back">✕ خروج</button><span class="mut">سؤال ${num(T.i+1)} من ${num(T.items.length)}</span>${T.mock?`<b class="pill" id="clk">${clock()}</b>`:"<span></span>"}</div>
 <div class="meter"><i style="width:${(T.i+1)/T.items.length*100}%"></i></div>
 <div class="card q" dir="${/[A-Za-z]/.test(it.x.q)&&!/[\u0600-\u06FF]/.test(it.x.q)?"ltr":"rtl"}">${math(it.x.q)}</div>
 ${it.opts.map((o,n)=>{let c="opt";if(done){if(o===it.x.c[0])c+=" ok";else if(o===it.a)c+=" no"}else if(o===it.a)c+=" sel";return`<button class="${c}" data-v="${n}"><i>${["أ","ب","ج","د"][n]}</i><span dir="${/[A-Za-z]/.test(it.x.q)&&!/[\u0600-\u06FF]/.test(it.x.q)?"ltr":"rtl"}">${math(o)}</span></button>`}).join("")}
 ${done&&it.x.e?`<div class="card"><b>${it.a===it.x.c[0]?"✓ أحسنت":"✗ الشرح"}</b><div dir="${/[A-Za-z]/.test(it.x.q)&&!/[\u0600-\u06FF]/.test(it.x.q)?"ltr":"rtl"}">${math(it.x.e)}</div></div>`:""}
 <div class="two">${T.mock&&T.i?'<button class="sec" id="prev">السابق</button>':"<span></span>"}<button class="pri" id="next">${last?"إنهاء":"التالي"}</button></div>`,null,()=>subject(T.g,T.s));
 on(".opt",v=>{if(done)return;it.a=it.opts[v];ask()});
 const p=byId("prev");if(p)p.onclick=()=>{T.i--;ask()};
 byId("next").onclick=()=>{if(!last){T.i++;ask()}else finish()}}

function finish(){stop();
 const n=T.items.length,ok=T.items.filter(t=>t.a===t.x.c[0]).length,p=pct(ok,n),g=T.g,s=T.s;
 const log=store.get("log");log.push({who:who||"طالب",g,s,ok,n,mock:T.mock,items:T.items.map(t=>[t.x.skill,t.a===t.x.c[0]?1:0])});store.set("log",log);
 view(hero(p>=80?"ممتاز!":p>=50?"أحسنت، واصل":"تحتاج مراجعة",`${s} · ${GRADES[g]}`,`<div class="ring" style="--p:${p};margin-top:18px"><span>${num(ok)} / ${num(n)}</span></div>`,true)+
 `<h2>مراجعة الإجابات</h2>${T.items.map(t=>{const r=t.a===t.x.c[0];return`<div class="card"><b dir="${/[A-Za-z]/.test(t.x.q)?"ltr":"rtl"}">${math(t.x.q)}</b><div>إجابتك: ${t.a===null?"—":math(t.a)} ${r?"✓":"✗"}</div>${r?"":`<div style="color:var(--okl)">الصحيح: ${math(t.x.c[0])}</div>`}<div class="mut">${math(t.x.e||"")}</div></div>`}).join("")}`,"home",()=>subject(g,s))}

function report(){stop();const log=store.get("log"),sk={};
 log.forEach(r=>r.items.forEach(([k,ok])=>{const key=r.g+"|"+r.s+"|"+k;sk[key]=sk[key]||[0,0];sk[key][0]+=ok;sk[key][1]++}));
 const rows=Object.entries(sk).sort((a,b)=>a[1][0]/a[1][1]-b[1][0]/b[1][1]);
 view(hero("تقارير الأداء","على هذا الجهاز · أضعف المهارات أولًا")+(log.length?rows.map(([key,v])=>{const[g,s,k]=key.split("|"),p=pct(v[0],v[1]);return`<div class="card">${row(s,esc(k),s+" · "+GRADES[g]+" · "+num(p)+"٪")}<div class="meter"><i style="width:${p}%"></i></div></div>`}).join("")+
 `<h2>آخر المحاولات</h2>${log.slice(-10).reverse().map(r=>`<div class="card">${row(r.s,esc(r.who)+" · "+num(r.ok)+" من "+num(r.n),r.s+" · "+GRADES[r.g])}</div>`).join("")}`:'<div class="card">لا توجد محاولات بعد. حلّ أول اختبار لترى تقدمك هنا.</div>'),"rep",home)}

function adder(){stop();
 view(hero("ركن المعلم","أضف أسئلتك على هذا الجهاز")+`<div class="card"><select id="fg">${GRADES.map((g,i)=>`<option value="${i}">${g}</option>`).join("")}</select><select id="fs"></select>
 <input id="fk" placeholder="المهارة"><textarea id="fq" placeholder="نص السؤال"></textarea>
 <input class="fc" placeholder="الإجابة الصحيحة"><input class="fc" placeholder="خيار خطأ"><input class="fc" placeholder="خيار خطأ"><input class="fc" placeholder="خيار خطأ">
 <input id="fe" placeholder="شرح الحل"><p class="mut">للكسر {٣|٤} وللجذر √(٩) وللأس س^(٢)</p><button class="pri" id="save">حفظ السؤال</button><p id="msg"></p></div>`,"add",home);
 const g=byId("fg"),s=byId("fs"),v=i=>byId(i).value.trim();
 const fill=()=>s.innerHTML=subjects(+g.value).map(x=>`<option>${x}</option>`).join("");g.onchange=fill;fill();
 byId("save").onclick=()=>{const c=[...$.querySelectorAll(".fc")].map(e=>e.value.trim()),f=c.filter(Boolean);
  if(!v("fk")||!v("fq")||!c[0]||f.length<2||new Set(f).size!==f.length){byId("msg").textContent="أكمل المهارة والسؤال والإجابة الصحيحة وخيارًا خطأ واحدًا على الأقل، دون تكرار.";return}
  const l=store.get("custom");l.push({k:g.value+"|"+s.value,skill:v("fk"),q:v("fq"),c,e:v("fe")});store.set("custom",l);
  $.querySelectorAll("#fq,.fc,#fe").forEach(e=>e.value="");byId("msg").textContent="تم حفظ السؤال ✓"}}

function about(){stop();
 view(hero("عن التطبيق","قسم من منصة لامي")+`<div class="card"><b>تنبيه</b><p>قسم تدريبي من منصة لامي، غير تابع لوزارة التعليم ولا يمثلها. أسئلته تدريبية وليست من اختبارات الوزارة.</p></div>
 <div class="card"><b>الخصوصية</b><p>لا نجمع أي بيانات ولا توجد إعلانات. الاسم والنتائج والأسئلة المضافة تبقى على جهازك.</p></div>
 <button class="sec" id="wipe">حذف بياناتي</button>`,"about",home);
 let armed=false;byId("wipe").onclick=e=>{if(!armed){armed=true;e.target.textContent="اضغط مرة أخرى لتأكيد الحذف";return}
  ["log","custom","who"].forEach(k=>store.set(k,[]));who="";home()}}

const cap=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
if(cap)cap.addListener("backButton",()=>goBack?goBack():cap.exitApp());
home();
