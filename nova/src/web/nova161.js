/*NOVA161 nova-web-v1.6.1 – Butler mode · Arc-reactor HUD · Routines + Morning Briefing · Phone calendar · Deep Research · Notes / clipboard / system stats.
  Native parts need APK 1.6.1 (TvBridge ver "5"); everything is feature-detected so APK 1.6.0 keeps working (greyed out with a hint). */
const V161="nova-web-v1.6.1";
const tb5=()=>{ const t=window.TvBridge; return t&&typeof t.calEvents==="function"?t:null; };
/* ---------- 1. speech sanitizer: every TTS path calls this first ---------- */
function speechSan(t){
  let s=String(t??"");
  s=s.replace(/```[\s\S]*?(?:```|$)/g," ").replace(/~~~[\s\S]*?(?:~~~|$)/g," ");           // fenced code blocks
  s=s.replace(/<\/?[a-z][^>]*>/gi," ");                                                     // html tags
  s=s.replace(/!\[[^\]]*\]\([^)]*\)/g," ");                                                 // images
  s=s.replace(/\[([^\]]+)\]\(\s*(?:https?:|mailto:|www\.|\/)[^)]*\)/gi,"$1");               // [text](url) → text
  s=s.replace(/\[\^?\d{1,3}(?:[,\s–-]+\d{1,3})*\]/g,"");                                    // citation markers [1] [2,3]
  s=s.replace(/<?\b(?:https?:\/\/|www\.)[^\s<>)\]]+>?/gi," ");                              // bare URLs
  s=s.replace(/`([^`\n]*)`/g,(m,c)=>(/[{}();=<>\[\]$\\]|=>|\w\.\w+\(|^\s*[\/.~]/.test(c)||c.trim().split(/\s+/).length>4)?" ":c);   // inline code: keep plain words only
  const lines=s.split(/\n/).map(l=>{
    if(/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l)) return "";                // table separator
    if(/^\s*\|.*\|\s*$/.test(l)) return l.trim().replace(/^\||\|$/g,"").split("|").map(x=>x.trim()).filter(Boolean).join(", ")+".";
    if(/^\s*(?:const|let|var|function|import|export|def|class|return|if\s*\(|for\s*\(|while\s*\(|\$ |#include|<\?|npm |pip |sudo )/.test(l)||/[;{}]\s*$/.test(l)) return "";  // code-looking lines
    let x=l.replace(/^\s{0,3}#{1,6}\s+/,"").replace(/^\s*>+\s?/,"").replace(/^\s*(?:[-*+•▪◦]|\d{1,2}[.)])\s+/,"");
    if(x!==l.trim()&&x.trim()&&!/[.!?।:,;]\s*$/.test(x)) x=x.trim()+".";                        // headings / bullets end as sentences
    return x; });
  s=lines.join(" \n");
  s=s.replace(/\*\*([^*]+)\*\*/g,"$1").replace(/__([^_]+)__/g,"$1").replace(/~~([^~]+)~~/g,"$1").replace(/(^|[\s(])_([^_\n]+)_(?=[\s.,!?;:)]|$)/g,"$1$2");
  s=s.replace(/(^|\s)[#*_~|>]+(?=\s|$)/g,"$1").replace(/\s*\n\s*/g," ");
  s=s.replace(/\(\s*\)/g,"").replace(/\s+([,.!?;:।])/g,"$1").replace(/([.!?।])(?:\s*[.,])+/g,"$1").replace(/,\s*\./g,".").replace(/\s{2,}/g," ").trim();
  return s; }
/* ---------- butler mode ---------- */
const butlerOn=()=>!!CFG.butler;
function butlerAccent(){ if(!butlerOn()) return ""; return faceG()==="f"?"in a poised, refined British English accent, like a polished English lady's personal assistant":"in a calm, refined British English accent, like a distinguished English butler"; }
function butlerLang(L,t){ return butlerOn()&&/^en/i.test(L||"")&&!/[\u0900-\u0DFF]/.test(t||"")?"en-GB":L; }
let BRIEF_RUN=-1;
function butlerCap(t,full){ if(!butlerOn()||full||(typeof RUNID!=="undefined"&&RUNID===BRIEF_RUN)) return t; const [ss]=sayCut(t,true,4); if(ss.length<=3) return t;
  return ss.slice(0,3).join(" ")+" The details are on screen, "+(CFG.title||"Sir")+"."; }
function butlerSys(){ let s=`\nPHONE CALENDAR: use the calendar tool for the user's schedule, meetings, free time and adding events (it reads the Google Calendar synced to the phone). ROUTINES: use schedule to create/list/delete recurring or one-time routines ("every day at 8 give me my briefing", "every Monday 9:00 remind me to…"). DEEP RESEARCH: use research only when the user asks to research / deep dive / write a report. NOTES: use notes to save, find or export notes; clipboard reads or copies text; system_stats gives RAM, storage and CPU.`;
  if(butlerOn()) s+=`\nBUTLER MODE IS ON: you are a discreet, unflappable British butler in the manner of J.A.R.V.I.S. Address the user as "${CFG.title||"Sir"}". Your replies are SPOKEN: 1-3 short sentences, plain words, no markdown, no lists, no headings, no URLs, no code, no emojis. Lead with the answer, add dry understated wit only when it fits. If the user wants detail, give one spoken sentence and say the details are on screen.`;
  return s; }
function setButler(on,voice){
  on=!!on; if(on===butlerOn()&&!voice) return butlerInfo();
  if(on){ if(!butlerOn()) CFG.preButler={mode:CFG.mode,voiceOverride:CFG.voiceOverride||"",hud:!!CFG.hud};
    CFG.butler=true; CFG.mode="jarvis"; const v=/^(charon|orus)$/i.test(voice||"")?voice[0].toUpperCase()+voice.slice(1).toLowerCase():(CFG.butlerVoice||"Charon"); CFG.butlerVoice=v; CFG.voiceOverride=v==="Charon"?"":v; CFG.hud=true; }
  else { const p=CFG.preButler||{}; CFG.butler=false; CFG.mode=MODES[p.mode]?p.mode:"nova"; CFG.voiceOverride=p.voiceOverride||""; CFG.hud=!!p.hud; delete CFG.preButler; }
  save(); try{ applyMode(); }catch(e){} try{ hudSync(); }catch(e){}
  try{ const m=$("sMode"); if(m) m.value=CFG.mode; const tv=$("sTtsV"); if(tv) tv.value=CFG.voiceOverride; }catch(e){}
  return butlerInfo(); }
function butlerInfo(){ const g=faceG(); return {ok:true,butler:butlerOn(),mode:mode().name,voice:voiceName(),face:g==="f"?"female":g==="m"?"male":"none",
  note:butlerOn()?(g==="f"?"The on-screen face is female, so the voice stays female (British accent) – change the face with 🎭 for the male butler voice.":"British male butler voice ("+voiceName()+"). Offline it uses the phone's en-GB voice."):"Butler mode off."}; }
/* ---------- VAD used by listenGemini: energy + adaptive noise floor + silence timeout ---------- */
function vad161(V,rms,now){ const sil=butlerOn()?1100:1300;
  if(now-V.t0<250){ V.nf=V.cal?Math.max(V.nf*0.6+rms*0.4,0.004):Math.max(rms,0.004); V.cal=1; return now-V.t0>30000; }   // first 250 ms: learn the room's noise floor
  if(!V.voiced&&rms<0.06) V.nf=V.nf*0.95+rms*0.05; const th=Math.min(0.06,Math.max(0.02,V.nf*2.8));
  V.hot=rms>th?(V.hot||0)+1:0;                                    // speech = 2 loud frames in a row (~170 ms), not a click
  if(V.hot>=2||(V.voiced&&rms>th)){ if(!V.voiced) V.firstVoice=now; V.voiced=true; V.lastVoice=now; }
  return (V.voiced&&now-V.lastVoice>sil)||now-V.t0>30000||(!V.voiced&&now-V.t0>8000); }
/* ---------- 2. arc-reactor HUD ---------- */
const HUD={on:false,cv:null,cx:null,cap:null,raf:0,ph:0,lv:0,st:"idle",parts:[],t0:0,capTimer:0,frames:0,wave:new Array(48).fill(0)};
function hudMount(){ if(HUD.cv||typeof document==="undefined"||!document.body) return;
  const cv=document.createElement("canvas"); cv.id="arcHud"; cv.width=264; cv.height=264; cv.setAttribute("aria-hidden","true");
  cv.style.cssText="position:fixed;top:calc(env(safe-area-inset-top) + 64px);right:10px;width:132px;height:132px;opacity:.78;pointer-events:none;z-index:6;display:none;border-radius:50%";
  const cap=document.createElement("div"); cap.id="arcCap";
  cap.style.cssText="position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 92px);max-width:88vw;padding:6px 12px;border-radius:12px;background:#02101cb3;border:1px solid #22d3ee55;color:#e0f7ff;font-size:15px;line-height:1.35;text-align:center;pointer-events:none;z-index:7;display:none;text-shadow:0 0 6px #000";
  document.body.appendChild(cv); document.body.appendChild(cap); HUD.cv=cv; HUD.cx=cv.getContext&&cv.getContext("2d"); HUD.cap=cap;
  document.addEventListener("visibilitychange",hudSync); }
function hudSync(){ hudMount(); const want=!!CFG.hud&&!document.hidden; HUD.on=!!CFG.hud; if(HUD.cv) HUD.cv.style.display=CFG.hud?"block":"none"; if(!CFG.hud&&HUD.cap) HUD.cap.style.display="none";
  if(want&&!HUD.raf&&HUD.cx) HUD.raf=requestAnimationFrame(hudDraw); if(!want&&HUD.raf){ cancelAnimationFrame(HUD.raf); HUD.raf=0; } }
function hudState(s){ HUD.st=s; if(s!=="speak"&&HUD.parts.length){ clearTimeout(HUD.capTimer); HUD.capTimer=setTimeout(()=>{ if(HUD.st!=="speak"){ HUD.parts=[]; if(HUD.cap) HUD.cap.style.display="none"; } },1500); } }
function hudCaption(t,add){ if(!CFG.hud) return; const [ss]=sayCut(String(t||""),true,4); if(!add||!HUD.parts.length){ HUD.parts=[]; HUD.t0=Date.now(); } HUD.parts.push(...ss); hudCapTick(); }
function hudCapTick(){ if(!HUD.cap||!HUD.parts.length) return; const el=Date.now()-HUD.t0, r=+CFG.rate||1; let acc=0, i=0;
  for(;i<HUD.parts.length;i++){ acc+=HUD.parts[i].length*(/[\u0900-\u09FF]/.test(HUD.parts[i])?75:62)/r; if(el<acc) break; }
  const p=HUD.parts[Math.min(i,HUD.parts.length-1)]; HUD.cap.textContent=p.length>180?p.slice(0,177)+"…":p; HUD.cap.style.display="block"; }
function hudDraw(){ HUD.raf=0; if(!CFG.hud||document.hidden||!HUD.cx) return; HUD.frames++; const cx=HUD.cx, W=264, C=132; HUD.ph+=0.016; const ph=HUD.ph, st=HUD.st;
  const mic=typeof MICLV!=="undefined"?MICLV:0; const target=st==="listen"?.35+mic*.65:({idle:.12,think:.55,speak:.85}[st]||.12); HUD.lv+=(target-HUD.lv)*.08; const lv=HUD.lv;
  const col=st==="listen"?"52,211,153":st==="think"?"251,191,36":st==="speak"?"34,211,238":"56,189,248";
  cx.clearRect(0,0,W,W); const g=cx.createRadialGradient(C,C,8,C,C,128); g.addColorStop(0,`rgba(${col},${.35+lv*.3})`); g.addColorStop(.45,`rgba(${col},.08)`); g.addColorStop(1,"rgba(0,0,0,0)"); cx.fillStyle=g; cx.fillRect(0,0,W,W);
  cx.lineWidth=2; cx.strokeStyle=`rgba(${col},.55)`; cx.beginPath(); cx.arc(C,C,112,0,Math.PI*2); cx.stroke();
  if(st==="listen"){ HUD.wave.shift(); HUD.wave.push(mic); cx.beginPath(); cx.strokeStyle=`rgba(${col},.95)`; cx.lineWidth=3;
    for(let i=0;i<=96;i++){ const a=i/96*Math.PI*2, w=HUD.wave[i%48]; const r=70+w*34*Math.sin(a*6+ph*8)+Math.sin(a*3+ph*5)*3; const x=C+r*Math.cos(a), y=C+r*Math.sin(a); i?cx.lineTo(x,y):cx.moveTo(x,y); } cx.closePath(); cx.stroke(); }
  else if(st==="think"){ for(let r=0;r<3;r++){ const rad=58+r*18, rot=ph*(r%2?-1.6:2.2)*(1+r*.3); cx.beginPath(); cx.strokeStyle=`rgba(${col},${.9-r*.2})`; cx.lineWidth=r?2:3.5; for(let s=0;s<3+r;s++){ const a0=rot+s*2*Math.PI/(3+r); cx.moveTo(C+rad*Math.cos(a0),C+rad*Math.sin(a0)); cx.arc(C,C,rad,a0,a0+Math.PI/(4+r)); } cx.stroke(); } }
  else if(st==="speak"){ const n=40; cx.strokeStyle=`rgba(${col},.95)`; cx.lineWidth=3; cx.beginPath();
    for(let i=0;i<n;i++){ const a=i/n*Math.PI*2-Math.PI/2, amp=.35+.65*Math.abs(Math.sin(ph*9+i*1.7)*Math.cos(ph*3.1+i*.6)); const r0=62, r1=r0+8+amp*32*lv; cx.moveTo(C+r0*Math.cos(a),C+r0*Math.sin(a)); cx.lineTo(C+r1*Math.cos(a),C+r1*Math.sin(a)); } cx.stroke(); hudCapTick(); }
  else { const rad=60+Math.sin(ph*2)*5; cx.beginPath(); cx.strokeStyle=`rgba(${col},${.45+Math.sin(ph*2)*.2})`; cx.lineWidth=3; cx.arc(C,C,rad,0,Math.PI*2); cx.stroke(); }
  cx.beginPath(); cx.fillStyle=`rgba(${col},.9)`; cx.arc(C,C,20+lv*10+Math.sin(ph*6)*lv*3,0,Math.PI*2); cx.fill(); cx.beginPath(); cx.fillStyle="rgba(255,255,255,.85)"; cx.arc(C,C,8+lv*3,0,Math.PI*2); cx.fill();
  HUD.raf=requestAnimationFrame(hudDraw); }
/* ---------- storage: IndexedDB "nova-agent" (routines, notes, research) ---------- */
const NDB={db:null,
  open(){ if(this.db) return this.db; this.db=new Promise((res,rej)=>{ const r=indexedDB.open("nova-agent",1); r.onupgradeneeded=()=>{ const d=r.result; for(const s of ["sched","notes","research"]) if(!d.objectStoreNames.contains(s)) d.createObjectStore(s,{keyPath:"id"}); }; r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); return this.db; },
  async tx(store,mode,fn){ const d=await this.open(); return new Promise((res,rej)=>{ const t=d.transaction(store,mode); const st=t.objectStore(store); const out=fn(st); t.oncomplete=()=>res(out&&out.result!==undefined?out.result:out); t.onerror=()=>rej(t.error); }); },
  all(s){ return this.tx(s,"readonly",st=>st.getAll()); }, get(s,id){ return this.tx(s,"readonly",st=>st.get(id)); },
  put(s,o){ return this.tx(s,"readwrite",st=>{ st.put(o); return null; }); }, del(s,id){ return this.tx(s,"readwrite",st=>{ st.delete(id); return null; }); } };
try{ navigator.storage?.persist?.(); }catch(e){}
function saveFile161(name,text,mime){ const t=window.TvBridge, ab=bridge();
  try{ const b64=btoa(unescape(encodeURIComponent(text))); if(t?.saveFile&&t.saveFile(name,b64,mime)) return "Saved to Downloads/Nova/"+name; if(ab?.saveFile&&ab.saveFile(name,b64,mime)) return "Saved to Downloads/"+name; }catch(e){}
  try{ const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([text],{type:mime})); a.download=name; document.body.appendChild(a); a.click(); a.remove(); return "Downloading "+name; }catch(e){ return "Couldn't save "+name; } }
/* ---------- 3. routines (schedules) + morning briefing ---------- */
let SCHED=[], SCHED_READY=null; const SCHED_FIRED=new Set();
const DAYN=["sun","mon","tue","wed","thu","fri","sat"];
function schedDays(d){ if(Array.isArray(d)) return [...new Set(d.map(Number).filter(x=>x>=0&&x<=6))].sort();
  const s=String(d||"").toLowerCase(); if(!s.trim()) return []; if(/weekday/.test(s)) return [1,2,3,4,5]; if(/weekend/.test(s)) return [0,6]; if(/every ?day|daily|all/.test(s)) return [0,1,2,3,4,5,6];
  const out=[]; s.split(/[\s,;/&]+|and/).forEach(w=>{ w=w.trim(); if(!w) return; if(/^\d$/.test(w)){ out.push(+w%7); return; } const i=DAYN.findIndex(n=>w.startsWith(n)); if(i>=0) out.push(i); else { const h={som:1,mangal:2,budh:3,guru:4,shukra:5,shani:6,ravi:0,itwar:0}; for(const k in h) if(w.startsWith(k)) out.push(h[k]); } });
  return [...new Set(out)].sort(); }
function schedNext(e,from){ if(!e||e.enabled===false) return 0; if(e.kind==="once") return e.at>from?e.at:0;
  const [h,m]=String(e.time||"08:00").split(":").map(Number); for(let i=0;i<=8;i++){ const c=new Date(from); c.setDate(c.getDate()+i); c.setHours(h,m||0,0,0); const t=c.getTime(); if(t<=from) continue; if(e.kind==="weekly"&&!(e.days||[]).includes(c.getDay())) continue; return t; } return 0; }
function schedDesc(e){ const tm=e.time||""; if(e.kind==="once") return "once · "+fmt(new Date(e.at)); if(e.kind==="weekly") return (e.days||[]).map(d=>DAYN[d][0].toUpperCase()+DAYN[d].slice(1)).join(", ")+" · "+tm; return "every day · "+tm; }
function schedView(e){ return {id:e.id,title:e.title,prompt:e.prompt==="__briefing__"?"(morning briefing)":e.prompt,when:schedDesc(e),enabled:e.enabled!==false,next:e.next?fmt(new Date(e.next)):"—"}; }
async function schedLoad(){ try{ SCHED=(await NDB.all("sched"))||[]; }catch(e){ SCHED=LS.get("sched161",[]); }
  // migrate the old fixed "Daily briefing time" into a routine once
  if(!LS.get("sched_mig161",0)){ LS.set("sched_mig161",1); if(CFG.briefing&&/^\d{1,2}:\d{2}$/.test(CFG.briefing)&&!SCHED.some(e=>e.id==="brief")){ const e={id:"brief",title:"Morning briefing",prompt:"__briefing__",kind:"daily",time:CFG.briefing,days:[],enabled:true,created:Date.now()}; const t=new Date(); const [h,m]=CFG.briefing.split(":").map(Number); t.setHours(h,m,0,0); e.lastOcc=LS.get("brief_day","")===new Date().toDateString()?t.getTime():0; SCHED.push(e); } }
  const now=Date.now(); for(const e of SCHED){ if(e.enabled!==false&&!e.next) e.next=schedNext(e,Math.max(now-60000,e.lastOcc||0)); }
  await schedSave(); return SCHED; }
async function schedSave(){ for(const e of SCHED){ try{ await NDB.put("sched",e); }catch(x){ LS.set("sched161",SCHED); break; } }
  try{ const ids=new Set(SCHED.map(e=>e.id)); for(const o of (await NDB.all("sched"))||[]) if(!ids.has(o.id)) await NDB.del("sched",o.id); }catch(x){}
  schedPush(); }
function schedPush(){ const t=tb5(); if(!t?.schedSet) return false;
  try{ return t.schedSet(JSON.stringify(SCHED.filter(e=>e.enabled!==false).map(e=>({id:e.id,title:e.title,say:e.prompt==="__briefing__"?"Morning briefing":String(e.prompt).slice(0,120),kind:e.kind,time:e.time||"",days:e.days||[],at:e.at||0,lastOcc:e.lastOcc||0,enabled:true})))); }catch(e){ return false; } }
async function schedUpsert(o){ await SCHED_READY; let e=SCHED.find(x=>x.id===o.id); if(!e){ e={id:o.id||("r"+uid()),created:Date.now(),enabled:true}; SCHED.push(e); }
  Object.assign(e,o); if(e.kind!=="once") delete e.at; if(e.kind!=="weekly") e.days=[]; e.lastOcc=e.lastOcc||0; e.next=schedNext(e,Date.now()); await schedSave(); return e; }
async function schedRemove(id){ await SCHED_READY; const n=SCHED.length; SCHED=SCHED.filter(e=>e.id!==id); await schedSave(); return SCHED.length<n; }
function schedNativePending(){ const t=tb5(); if(!t?.schedPending) return []; try{ const a=JSON.parse(t.schedPending()||"[]"); a.forEach(p=>SCHED_FIRED.add(p.id+"@"+p.occ)); return a; }catch(e){ return []; } }
window.onNovaSchedule=(id,occ)=>{ SCHED_FIRED.add(id+"@"+occ); schedTick(); };
let SCHED_RUNNING=false;
async function schedTick(){ if(SCHED_RUNNING) return; SCHED_RUNNING=true;
  try{ await SCHED_READY; if(typeof document!=="undefined"&&document.hidden) return; schedNativePending(); const now=Date.now(), nat=!!tb5(); let ch=false;
    for(const e of SCHED.slice()){ if(e.enabled===false) continue;
      // native fired an occurrence the web hasn't recorded (app was closed): align
      let fo=0; for(const k of [...SCHED_FIRED]){ const [id,o]=k.split("@"); if(id!==e.id) continue; if(+o<=(e.lastOcc||0)){ SCHED_FIRED.delete(k); continue; } if(+o<=now&&+o>fo) fo=+o; }
      if(fo&&(!e.next||fo<=e.next||e.next>now)) e.next=fo;          // run only the newest fired occurrence
      const o=e.next; if(!o||o>now) continue;
      if(o<=(e.lastOcc||0)){ e.next=e.kind=="once"?0:schedNext(e,e.lastOcc); ch=true; continue; }   // never run an occurrence twice
      const fired=SCHED_FIRED.has(e.id+"@"+o), age=now-o;
      e.lastOcc=o; e.next=e.kind==="once"?0:schedNext(e,o); if(e.kind==="once") e.enabled=false; ch=true;
      if(age>6*3600e3||(nat&&!fired&&age>10*60e3)){ try{ addMsg("j","⏰ Missed routine: **"+e.title+"** ("+fmt(new Date(o))+")."); }catch(x){} continue; }
      await schedRun(e); }
    if(ch) await schedSave();
  }finally{ SCHED_RUNNING=false; } }
async function schedRun(e){ for(let i=0;i<120&&typeof BUSY!=="undefined"&&BUSY;i++) await sleep(500);
  try{ notify(mode().name,"⏰ "+e.title); }catch(x){}
  if(e.prompt==="__briefing__") return briefing(true);
  try{ addMsg("j","⏰ Routine: **"+e.title+"**"); }catch(x){} return run(e.prompt); }
/* morning briefing: weather + phone calendar + to-dos + news + quote, spoken in butler style */
const QUOTES=[["The secret of getting ahead is getting started.","Mark Twain"],["Well done is better than well said.","Benjamin Franklin"],["It always seems impossible until it's done.","Nelson Mandela"],["Quality is not an act, it is a habit.","Will Durant"],["Arise, awake, and stop not till the goal is reached.","Swami Vivekananda"],["Simplicity is the ultimate sophistication.","Leonardo da Vinci"],["You must be the change you wish to see in the world.","Mahatma Gandhi"],["Dream, dream, dream. Dreams transform into thoughts and thoughts result in action.","A. P. J. Abdul Kalam"],["Whatever you are, be a good one.","Abraham Lincoln"],["The best way out is always through.","Robert Frost"],["Action is the foundational key to all success.","Pablo Picasso"],["What we think, we become.","Buddha"],["Do not wait to strike till the iron is hot; but make it hot by striking.","W. B. Yeats"],["Keep your face always toward the sunshine, and shadows will fall behind you.","Walt Whitman"],["Energy and persistence conquer all things.","Benjamin Franklin"],["The journey of a thousand miles begins with one step.","Lao Tzu"],["Don't watch the clock; do what it does. Keep going.","Sam Levenson"],["Opportunities don't happen. You create them.","Chris Grosser"],["Nothing will work unless you do.","Maya Angelou"],["A goal without a plan is just a wish.","Antoine de Saint-Exupéry"],["Excellence is never an accident.","Aristotle"]];
function quoteOfDay(d=new Date()){ const doy=Math.floor((d-new Date(d.getFullYear(),0,0))/864e5); return QUOTES[doy%QUOTES.length]; }
const WMO_TXT=c=>c==null?"":c===0?"clear sky":c<=2?"partly cloudy":c===3?"overcast":c<=48?"fog":c<=57?"drizzle":c<=67?"rain":c<=77?"snow":c<=82?"rain showers":c<=86?"snow showers":"thunderstorms";
async function briefingData(){ const d={date:new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long"})}, now=new Date();
  const jobs=[];
  jobs.push((async()=>{ try{ const w=await H.get_weather(CFG.city?{place:CFG.city}:{}); if(w&&!w.error){ const c=w.current||{}, dl=w.daily||{}; d.weather={place:w.place,now_c:c.temperature_2m,feels_c:c.apparent_temperature,sky:WMO_TXT(c.weather_code),max_c:dl.temperature_2m_max?.[0],min_c:dl.temperature_2m_min?.[0],rain_chance:dl.precipitation_probability_max?.[0]}; } else d.weather={error:w?.error||"unavailable"}; }catch(e){ d.weather={error:"unavailable"}; } })());
  jobs.push((async()=>{ if(!tb5()){ d.calendar={note:"phone calendar needs Nova APK 1.6.1"}; return; } const s=new Date(now); s.setHours(0,0,0,0); const r=await calRange(s.getTime(),s.getTime()+864e5,false); d.calendar=r.error?{error:r.error}:r.events.map(x=>({time:x.allDay?"all day":x.start,title:x.title,where:x.location||undefined})); })());
  d.todos=TASK.filter(t=>!t.done).slice(0,6).map(t=>t.title+(t.due?" (due "+t.due+")":""));
  const e0=new Date(now); e0.setHours(23,59,59,999); d.reminders_today=REM.filter(r=>!r.done&&r.when>=now.getTime()&&r.when<=e0.getTime()).map(r=>r.title+" at "+new Date(r.when).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"}));
  jobs.push((async()=>{ if(!navigator.onLine){ d.news={error:"offline"}; return; } try{ const r=await H.web_search({query:"top 3 news headlines today India"+(CFG.city?" and "+CFG.city:" and Assam")}); d.news=r.summary?String(r.summary).slice(0,1400):(r.results?r.results.slice(0,4).map(x=>x.title):{error:r.error||"none"}); }catch(e){ d.news={error:"unavailable"}; } })());
  await Promise.all(jobs); const q=quoteOfDay(now); d.quote={text:q[0],author:q[1]}; return d; }
function briefingPlain(d){ const T=CFG.title||"Sir", h=new Date().getHours(), out=[(h<12?"Good morning":h<17?"Good afternoon":"Good evening")+", "+T+". It is "+d.date+"."];
  const w=d.weather; if(w&&!w.error) out.push(`In ${String(w.place||"town").replace(/,\s*$/,"")}, it is ${Math.round(w.now_c)} degrees with ${w.sky}; today ${Math.round(w.min_c)} to ${Math.round(w.max_c)} degrees${w.rain_chance!=null?", "+w.rain_chance+" percent chance of rain":""}.`);
  if(Array.isArray(d.calendar)) out.push(d.calendar.length?`You have ${d.calendar.length} ${d.calendar.length===1?"engagement":"engagements"} today: `+d.calendar.slice(0,4).map(x=>x.title+(x.time&&x.time!=="all day"?" at "+x.time:"")).join("; ")+".":"Your calendar is clear today.");
  if(d.reminders_today.length) out.push("Reminders: "+d.reminders_today.slice(0,3).join("; ")+".");
  out.push(d.todos.length?`On your list: ${d.todos.slice(0,3).join("; ")}${d.todos.length>3?", and "+(d.todos.length-3)+" more":""}.`:"Your to-do list is empty.");
  if(typeof d.news==="string") out.push("In the news: "+speechSan(d.news).split(/(?<=[.!?])\s+/).slice(0,3).join(" "));
  out.push(`And a thought for the day, from ${d.quote.author}: ${d.quote.text}`); return out.join(" "); }
async function briefing(auto){ try{ unlockAudio(); }catch(e){} addMsg("u",auto?"☀️ Morning briefing (scheduled)":"☀️ Briefing"); setState("think");
  let d; try{ d=await briefingData(); }catch(e){ d={date:new Date().toDateString(),todos:[],reminders_today:[],quote:{text:quoteOfDay()[0],author:quoteOfDay()[1]}}; }
  LS.set("brief_day",new Date().toDateString());
  if(typeof aiReady==="function"&&aiReady()&&navigator.onLine){ BRIEF_RUN=RUNID+1;
    return run("Compose my "+(auto?"morning ":"")+"briefing as a spoken butler-style monologue from the DATA below ONLY (do not call any tools, do not add facts that are not in the data, skip anything marked error). Order: greeting with the date, weather, today's calendar, reminders and to-dos, the 3 most important headlines, then close with the quote and its author. 6 to 10 short spoken sentences, plain words, no lists, no markdown, no URLs.\nDATA: "+JSON.stringify(d),{silent:true}); }
  const t=briefingPlain(d); addMsg("j",t); HIST.push({r:"u",t:"Briefing"},{r:"j",t}); save(); if(CFG.speak) speak(t,()=>setState("idle"),{full:true}); else setState("idle"); return t; }
/* ---------- 4. phone calendar ---------- */
function calFmtT(ms){ return new Date(ms).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"}); }
async function calPermWait(){ const t=tb5(); if(!t) return "unsupported"; let p=t.calPerm(false); if(p==="granted") return p; t.calPerm(true);
  for(let i=0;i<60;i++){ await sleep(500); p=t.calPerm(false); if(p==="granted") return p; } return p; }
async function calRange(from,to,ask=true){ const t=tb5(); if(!t) return {error:"Reading the phone calendar needs Nova APK 1.6.1 (update the app)."};
  let p=t.calPerm(false); if(p==="none"||(p!=="granted"&&p!=="read")){ if(!ask) return {error:"Calendar permission not granted yet"}; p=await calPermWait(); if(p==="none") return {error:"Calendar permission was not allowed. Allow Calendar for Nova in Android Settings → Apps → Nova → Permissions."}; }
  let a; try{ a=JSON.parse(t.calEvents(from,to)); }catch(e){ return {error:"Couldn't read the calendar"}; } if(a&&a.error) return {error:a.error==="no_permission"?"Calendar permission needed":a.error};
  const events=a.map(x=>{ const o={title:x.title,allDay:!!x.allDay,location:x.location||"",calendar:x.calendar||""}; if(x.allDay){ const d=new Date(x.begin); o.date=d.toISOString().slice(0,10); o.start="all day"; } else { o.date=dkey(x.begin); o.start=calFmtT(x.begin); o.end=calFmtT(x.end); o.begin=x.begin; o.endMs=x.end; } if(x.notes) o.notes=x.notes; return o; });
  return {events}; }
function calDay(s){ const v=String(s||"today").trim().toLowerCase(); const d=new Date(); d.setHours(0,0,0,0);
  if(/^(today|aaj)$/.test(v)) return d; if(/^(tomorrow|kal)$/.test(v)){ d.setDate(d.getDate()+1); return d; } if(/day after|parso/.test(v)){ d.setDate(d.getDate()+2); return d; }
  const wi=DAYN.findIndex(n=>v.replace(/^(next|this)\s+/,"").startsWith(n)); if(wi>=0){ let k=(wi-d.getDay()+7)%7; if(k===0||/^next/.test(v)) k=k||7; d.setDate(d.getDate()+k); return d; }
  const m=v.match(/^(\d{4})-(\d{2})-(\d{2})/); if(m) return new Date(+m[1],+m[2]-1,+m[3]); const p=new Date(s); if(!isNaN(p)){ p.setHours(0,0,0,0); return p; } return null; }
function calFree(events,day,fromH=9,toH=21,minMin=30){ const s=new Date(day); s.setHours(fromH,0,0,0); const e=new Date(day); e.setHours(toH,0,0,0);
  const busy=events.filter(x=>!x.allDay&&x.endMs>s.getTime()&&x.begin<e.getTime()).map(x=>[Math.max(x.begin,s.getTime()),Math.min(x.endMs,e.getTime())]).sort((a,b)=>a[0]-b[0]);
  const free=[]; let cur=s.getTime(); for(const [b,en] of busy){ if(b>cur&&b-cur>=minMin*60e3) free.push([cur,b]); cur=Math.max(cur,en); } if(e.getTime()-cur>=minMin*60e3) free.push([cur,e.getTime()]);
  if(dkey(day)===dkey(Date.now())){ const n=Date.now(); for(const f of free) if(f[0]<n) f[0]=Math.min(f[1],Math.ceil(n/(15*60e3))*15*60e3); }
  return free.filter(f=>f[1]-f[0]>=minMin*60e3).map(f=>({from:calFmtT(f[0]),to:calFmtT(f[1]),minutes:Math.round((f[1]-f[0])/60e3)})); }
async function calendarTool(a){ const act=String(a.action||"today").toLowerCase(); const t=tb5();
  if(!t) return {error:"The phone calendar needs Nova APK 1.6.1. Tell the user to install the update (⚙️ → About shows the version)."};
  if(act==="add"){ if(!a.title||!a.start) return {error:"add needs title and start (ISO local datetime, or a date for all-day)"};
    const allDay=!!a.all_day||/^\d{4}-\d{2}-\d{2}$/.test(String(a.start)); let b,e;
    if(allDay){ const d=calDay(a.start); if(!d) return {error:"Bad date"}; b=Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()); e=b+864e5; }
    else { const s=new Date(a.start); if(isNaN(s)) return {error:"Bad start datetime, use ISO 8601 local e.g. 2026-12-16T15:00"}; b=s.getTime(); const en=a.end?new Date(a.end):null; e=en&&!isNaN(en)&&en>s?en.getTime():b+(Math.max(5,+a.duration_minutes||60))*60e3; }
    let p=t.calPerm(false); if(p!=="granted") p=await calPermWait(); if(p!=="granted") return {error:"Calendar permission (write) not allowed"};
    step("📅 Adding: "+a.title); const r=JSON.parse(t.calAdd(String(a.title),b,e,allDay,String(a.location||""),String(a.notes||"")));
    return r.ok?{ok:true,added:a.title,when:allDay?new Date(b).toISOString().slice(0,10)+" (all day)":fmt(new Date(b))+" – "+calFmtT(e),calendar:r.calendar,note:"It syncs to Google Calendar if that calendar is a Google account."}:{error:r.error==="no_writable_calendar"?"No writable calendar on the phone (add a Google account in Android Settings)":r.error}; }
  if(act==="calendars"){ const p=await calPermWait(); if(p==="none") return {error:"Calendar permission not allowed"}; return {calendars:JSON.parse(t.calList())}; }
  let from,to,day; if(act==="week"){ day=calDay(a.date||"today")||new Date(); from=new Date(day).setHours(0,0,0,0); to=from+7*864e5; }
  else { day=calDay(act==="today"?"today":(a.date||"today")); if(!day) return {error:"Bad date: "+a.date}; from=day.getTime(); to=from+864e5; }
  step("📅 Calendar "+(act==="week"?"this week":dkey(from)));
  const r=await calRange(from,to); if(r.error) return r;
  if(act==="free"){ return {date:dkey(from),free:calFree(r.events,day,+a.from_hour||9,+a.to_hour||21,+a.min_minutes||30),busy:r.events.filter(x=>!x.allDay).map(x=>x.start+"–"+x.end+" "+x.title)}; }
  return {range:act==="week"?dkey(from)+" to "+dkey(to-1):dkey(from),count:r.events.length,events:r.events.map(({begin,endMs,...x})=>x)}; }
/* ---------- 5. deep research ---------- */
const RS={busy:false,log:[],cur:null};
function rsJSON(t){ try{ const m=String(t).match(/\{[\s\S]*\}|\[[\s\S]*\]/); return m?JSON.parse(m[0]):null; }catch(e){ return null; } }
function rsLog(m){ RS.log.push(m); try{ step("🔬 "+m); }catch(e){} const el=typeof document!=="undefined"&&$("rsLog"); if(el) el.textContent=RS.log.join("\n"); }
async function research(question,{depth=5}={}){ if(RS.busy) return {error:"A research job is already running"}; if(!CFG.key) return {error:"Deep research needs a Gemini key (it uses Google Search grounding)."};
  if(!navigator.onLine) return {error:"Deep research needs internet."}; RS.busy=true; RS.log=[]; const t0=Date.now();
  try{
    rsLog("Planning sub-questions…"); const n=Math.max(4,Math.min(6,+depth||5));
    let plan=null; try{ const j=await gemini({contents:[{role:"user",parts:[{text:`You are a research planner. Today is ${nowStr()}. Break the research question into ${n} distinct, specific sub-questions that together answer it well (facts, latest numbers, comparisons, risks). Return ONLY JSON: {"title":"short report title","questions":["…"]}.\nQUESTION: ${question}`}]}],_think:"minimal"},{timeout:30000}); plan=rsJSON(partsText(j.candidates?.[0])); }catch(e){ if(e.message==="BAD_KEY") throw e; }
    let qs=(plan&&Array.isArray(plan.questions)?plan.questions:[]).map(String).map(s=>s.trim()).filter(Boolean).slice(0,6);
    if(qs.length<4){ const base=[question,question+" – latest facts and figures",question+" – advantages, disadvantages and risks",question+" – expert and official sources"]; for(const b of base){ if(qs.length>=4) break; if(!qs.includes(b)) qs.push(b); } }
    const title=String(plan?.title||question).slice(0,120);
    const SRC=[], idx=new Map(), findings=[];
    for(let i=0;i<qs.length;i++){ rsLog(`Searching ${i+1}/${qs.length}: ${qs[i]}`);
      try{ const j=await gemini({contents:[{role:"user",parts:[{text:`Search the web and answer factually with specifics (numbers, dates, names). Today is ${nowStr()}. Question: ${qs[i]}`}]}],tools:[{google_search:{}}],_think:"minimal"},{timeout:40000});
        const c=j.candidates?.[0], txt=partsText(c); const ch=(c?.groundingMetadata?.groundingChunks||[]).map(g=>g.web).filter(w=>w&&/^https?:\/\//.test(w.uri||""));
        const nums=[]; for(const w of ch){ let k=idx.get(w.uri); if(!k){ SRC.push({title:w.title||w.uri,url:w.uri}); k=SRC.length; idx.set(w.uri,k); } if(!nums.includes(k)) nums.push(k); }
        if(txt) findings.push({q:qs[i],text:String(txt).slice(0,5000),src:nums}); }
      catch(e){ if(e.message==="BAD_KEY") throw e; rsLog("  (that search failed – skipped)"); } }
    if(!findings.length) return {error:"No search results came back. Try again in a minute."};
    rsLog("Writing the report…");
    const fx=findings.map((f,i)=>`FINDING ${i+1} – ${f.q}\nSources allowed for this finding: ${f.src.length?f.src.map(k=>"["+k+"]").join(" "):"(none – do not cite)"}\n${f.text}`).join("\n\n");
    let body="";
    try{ const j=await gemini({contents:[{role:"user",parts:[{text:`Write a research report in Markdown answering: "${question}". Use ONLY the findings below. Structure: "## Summary" (3-5 sentences), "## Key findings" (bullets), "## Details" (short sections), "## Caveats". Cite with bracketed numbers like [2] ONLY from each finding's allowed sources. Never write URLs, never invent sources, numbers or quotes; if findings disagree say so. Do not add a sources list (it is added automatically).\n\n${fx}`}]}]},{timeout:60000}); body=partsText(j.candidates?.[0])||""; }catch(e){ if(e.message==="BAD_KEY") throw e; }
    if(!body) body="## Summary\nThe write-up step failed, so here are the raw findings.\n\n"+findings.map(f=>"### "+f.q+"\n"+f.text+(f.src.length?" "+f.src.map(k=>"["+k+"]").join(""):"")).join("\n\n");
    const md0=rsClean(body,SRC.length);
    const md=`# ${title}\n\n_Deep research by ${mode().name} · ${new Date().toLocaleString("en-IN")} · ${qs.length} searches · ${SRC.length} sources_\n\n${md0}\n\n## Sources\n`+(SRC.length?SRC.map((s,i)=>`${i+1}. [${s.title.replace(/[\[\]]/g,"")}](${s.url})`).join("\n"):"_No web sources came back from Google Search grounding, so nothing above is cited – treat it as unverified._");
    const rec={id:"rs"+Date.now().toString(36),q:question,title,md,questions:qs,sources:SRC,at:Date.now(),ms:Date.now()-t0}; try{ await NDB.put("research",rec); }catch(e){}
    rsLog("Done in "+Math.round(rec.ms/1000)+" s – "+SRC.length+" sources."); RS.cur=rec; return rec;
  } finally { RS.busy=false; } }
// remove URLs the model wrote and any [n] that is not a real grounding source
function rsClean(t,n){ let s=String(t).replace(/\[([^\]]+)\]\((?:https?:)?\/\/[^)]*\)/g,"$1").replace(/<?https?:\/\/[^\s)<>\]]+>?/g,"").replace(/^#\s+.*\n/,"");
  s=s.replace(/\[(\d{1,3}(?:\s*[,–-]\s*\d{1,3})*)\]/g,(m,g)=>{ const ok=g.split(/\s*[,–-]\s*/).map(Number).filter(k=>k>=1&&k<=n); return ok.length?ok.map(k=>"["+k+"]").join(""):""; });
  return s.replace(/^##\s*Sources[\s\S]*$/im,"").trim(); }
function rsSummary(md){ const m=String(md).match(/##\s*Summary\s*\n([\s\S]*?)(?:\n##|$)/i); return (m?m[1]:String(md).slice(0,900)).trim(); }
function rsHtml(r){ return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(r.title)}</title><style>body{font:16px/1.55 system-ui,sans-serif;max-width:780px;margin:24px auto;padding:0 16px;color:#111}a{color:#0b63c5;word-break:break-all}h1{font-size:24px}h2{border-bottom:1px solid #ddd;padding-bottom:4px}</style></head><body>${md(r.md)}</body></html>`; }
function rsName(r,ext){ return "Nova-research-"+String(r.title).replace(/[^\w\- ]+/g,"").trim().replace(/\s+/g,"-").slice(0,50)+"-"+dkey(r.at)+"."+ext; }
async function researchTool(a){ const q=String(a.question||a.query||"").trim(); if(!q) return {error:"research needs a question"};
  const r=await research(q,{depth:a.depth}); if(r.error) return r;
  try{ const box=addMsg("j",r.md); rsButtons(box,r); }catch(e){}
  return {ok:true,title:r.title,saved_id:r.id,searches:r.questions.length,sources:r.sources.length,summary:rsSummary(r.md).slice(0,900),
    note:"The full report with numbered sources is now in the chat and saved (🔬 sheet). Do NOT repeat it; give a 1-2 sentence spoken summary and offer to download it or read it aloud."}; }
function rsButtons(box,r){ if(!box||!box.appendChild) return; const d=document.createElement("div"); d.style.cssText="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px";
  d.innerHTML=`<button class="btn" onclick="rsDownload('${r.id}','md')">⬇️ .md</button><button class="btn" onclick="rsDownload('${r.id}','html')">⬇️ .html</button><button class="btn" onclick="rsRead('${r.id}')">🔊 Read summary</button>`; box.appendChild(d); }
async function rsGet(id){ return RS.cur&&RS.cur.id===id?RS.cur:await NDB.get("research",id); }
async function rsDownload(id,ext){ const r=await rsGet(id); if(!r) return toast("Report not found"); toast(saveFile161(rsName(r,ext),ext==="html"?rsHtml(r):r.md,ext==="html"?"text/html":"text/markdown")); }
async function rsRead(id,all){ const r=await rsGet(id); if(!r) return; unlockAudio(); speakLong(all?r.md.replace(/## Sources[\s\S]*$/,""):rsSummary(r.md)); }
function speakLong(t){ const s=speechSan(t); const parts=[]; let cur=""; for(const p of sayCut(s,true)[0]){ if((cur+" "+p).length>600&&cur){ parts.push(cur); cur=""; } cur+=(cur?" ":"")+p; } if(cur) parts.push(cur);
  let i=0; const nx=()=>{ if(i<parts.length) speak(parts[i++],nx,{full:true}); else setState("idle"); }; nx(); return parts.length; }
/* ---------- 6. notes, clipboard, system stats ---------- */
async function notesAll(){ try{ return ((await NDB.all("notes"))||[]).sort((a,b)=>(b.upd||b.at)-(a.upd||a.at)); }catch(e){ return LS.get("notes161",[]); } }
async function notesPut(n){ try{ await NDB.put("notes",n); }catch(e){ const a=LS.get("notes161",[]).filter(x=>x.id!==n.id); a.push(n); LS.set("notes161",a); } return n; }
function notesMatch(n,q){ const w=String(q||"").toLowerCase().split(/\s+/).filter(Boolean); const h=(n.title+" "+n.text+" "+(n.tags||[]).join(" ")).toLowerCase(); return w.every(x=>h.includes(x)); }
function notesMd(a){ return "# Nova notes\n\n"+a.map(n=>`## ${n.title}\n_${new Date(n.upd||n.at).toLocaleString("en-IN")}${(n.tags||[]).length?" · #"+n.tags.join(" #"):""}_\n\n${n.text}\n`).join("\n"); }
async function notesTool(a){ const act=String(a.action||"list").toLowerCase(); const all=await notesAll();
  const find=()=>all.find(n=>n.id===a.id)||(a.title?all.find(n=>n.title.toLowerCase()===String(a.title).toLowerCase())||all.find(n=>notesMatch(n,a.title)):null);
  if(act==="add"||act==="save"){ const text=String(a.text||"").trim(); if(!text&&!a.title) return {error:"add needs text"}; const n={id:"n"+uid(),title:String(a.title||text.split(/\n/)[0].slice(0,60)||"Note"),text,tags:String(a.tags||"").split(/[,\s#]+/).filter(Boolean),at:Date.now(),upd:Date.now()}; await notesPut(n); step("📝 Note saved: "+n.title); return {ok:true,id:n.id,title:n.title}; }
  if(act==="append"||act==="update"){ const n=find(); if(!n) return {error:"note not found"}; n.text=act==="append"?(n.text+"\n"+(a.text||"")).trim():String(a.text||n.text); n.upd=Date.now(); await notesPut(n); return {ok:true,id:n.id,title:n.title}; }
  if(act==="read"){ const n=find(); return n?{id:n.id,title:n.title,text:n.text,updated:fmt(new Date(n.upd||n.at))}:{error:"note not found"}; }
  if(act==="delete"){ const n=find(); if(!n) return {error:"note not found"}; try{ await NDB.del("notes",n.id); }catch(e){ LS.set("notes161",LS.get("notes161",[]).filter(x=>x.id!==n.id)); } return {ok:true,deleted:n.title}; }
  if(act==="search"){ const r=all.filter(n=>notesMatch(n,a.query||a.text||a.title)); return {count:r.length,notes:r.slice(0,15).map(n=>({id:n.id,title:n.title,snippet:n.text.slice(0,160)}))}; }
  if(act==="export"){ const f=String(a.format||"md").toLowerCase()==="json"?"json":"md"; const msg=saveFile161("Nova-notes-"+dkey(Date.now())+"."+f,f==="json"?JSON.stringify(all,null,1):notesMd(all),f==="json"?"application/json":"text/markdown"); return {ok:true,count:all.length,result:msg}; }
  return {count:all.length,notes:all.slice(0,20).map(n=>({id:n.id,title:n.title,snippet:n.text.slice(0,120),updated:fmt(new Date(n.upd||n.at))}))}; }
async function clipboardTool(a){ const act=String(a.action||"read").toLowerCase(), t=window.TvBridge;
  if(act==="write"||act==="copy"){ const s=String(a.text??""); if(t?.clipSet){ t.clipSet(s); step("📋 Copied"); return {ok:true,copied:s.length+" characters"}; } try{ await navigator.clipboard.writeText(s); return {ok:true,copied:s.length+" characters"}; }catch(e){ return {error:"Copying needs Nova APK 1.6.1"}; } }
  if(t?.clipGet){ const r=JSON.parse(t.clipGet()); step("📋 Reading clipboard"); return r.ok?{text:r.text||"",empty:!r.text}:{error:"Android didn't give the clipboard (Nova must be on screen)"}; }
  try{ const s=await navigator.clipboard.readText(); return {text:s,empty:!s}; }catch(e){ return {error:"Reading the clipboard needs Nova APK 1.6.1"}; } }
const GB=b=>b==null?null:Math.round(b/1e9*10)/10+" GB";
async function systemStatsTool(){ const t=window.TvBridge; const o={};
  if(t?.systemStats){ try{ const s=JSON.parse(t.systemStats()); if(!s.error) Object.assign(o,{device:s.model,android:s.android+" (SDK "+s.sdk+")",cpu_cores:s.cores,abi:s.abi,ram_total:GB(s.ramTotal),ram_free:GB(s.ramAvail),ram_used_pct:s.ramTotal?Math.round((1-s.ramAvail/s.ramTotal)*100):null,low_memory:s.lowMemory,storage_total:GB(s.storageTotal),storage_free:GB(s.storageFree),storage_used_pct:s.storageTotal?Math.round((1-s.storageFree/s.storageTotal)*100):null,battery:s.battery!=null?s.battery+"%":undefined,charging:s.charging,uptime_hours:Math.round(s.uptimeMs/36e5*10)/10,app_memory:GB(s.appHeapUsed),thermal:s.thermal}); }catch(e){} }
  if(!o.device){ o.cpu_cores=navigator.hardwareConcurrency||null; o.ram_total=navigator.deviceMemory?"about "+navigator.deviceMemory+" GB":null; try{ const e=await navigator.storage.estimate(); o.nova_storage_used=GB(e.usage); o.nova_storage_quota=GB(e.quota); }catch(e){} o.note="Full RAM/storage stats need Nova APK 1.6.1"; }
  step("📊 System stats"); return o; }
/* ---------- tools ---------- */
TOOLS.push(
 T("butler","Turn J.A.R.V.I.S. butler mode on or off (British butler persona, 1-3 sentence spoken replies, arc-reactor HUD). Use when the user says 'butler mode', 'be Jarvis', 'Jarvis mode', or asks for the British voice.",{on:{type:"boolean"},voice:S("optional male butler voice: Charon (default, deeper) or Orus")},["on"]),
 T("schedule","Routines: create, list or delete scheduled prompts that run by themselves – daily, weekly on chosen days, or once. Use for 'every day at 8 give me my briefing', 'every Monday 9am check …', 'tomorrow 6pm remind me to … and read the news'. At the time Nova posts a notification (or runs it right away if open). For the morning briefing set prompt to 'briefing'.",{action:S("create | list | delete | enable | disable | run"),title:S("short name"),prompt:S("what Nova should do at that time, as the user would say it ('briefing' = the morning briefing)"),kind:S("daily | weekly | once"),time:S("HH:MM 24h for daily/weekly"),days:S("weekly: days like 'mon,wed,fri' or 'weekdays'"),at:S("once: ISO local datetime e.g. 2026-12-16T18:00"),id:S("routine id for delete/enable/disable/run")},["action"]),
 T("calendar","The user's phone calendar (Google Calendar syncs into it): today's events, a given date, the week, add an event, or find free time.",{action:S("today | date | week | add | free | calendars"),date:S("YYYY-MM-DD, today, tomorrow or a weekday (date, week, free)"),title:S("add: event title"),start:S("add: ISO local datetime 2026-12-16T15:00, or YYYY-MM-DD for all-day"),end:S("add: optional ISO end"),duration_minutes:N("add: length if no end (default 60)"),location:S("add: optional"),notes:S("add: optional"),all_day:{type:"boolean"},min_minutes:N("free: shortest gap wanted (default 30)"),from_hour:N("free: day starts (default 9)"),to_hour:N("free: day ends (default 21)")},["action"]),
 T("research","Deep research: plans 4-6 sub-questions, runs a Google-grounded search for each and writes a cited report with numbered source links (saved; can be downloaded or read aloud). Takes about a minute. Use only when the user asks to research, deep dive, investigate or write a report.",{question:S("the research question"),depth:N("number of sub-questions 4-6 (default 5)")},["question"]),
 T("notes","The user's notes on the phone: add, list, search, read, append, update, delete, export (Markdown or JSON file to Downloads).",{action:S("add | list | search | read | append | update | delete | export"),title:S("note title"),text:S("note text / text to append"),query:S("search words"),id:S("note id"),tags:S("optional tags"),format:S("export: md | json")},["action"]),
 T("clipboard","Read the phone clipboard or copy text to it.",{action:S("read | write"),text:S("write: the text to copy")},["action"]),
 T("system_stats","Phone system stats: RAM used/free, storage used/free, CPU cores, Android version, battery, uptime.")
);
Object.assign(H,{
 butler({on,voice}){ const r=setButler(on,voice); step(r.butler?"🎩 Butler mode on":"🎩 Butler mode off"); return r; },
 async schedule(a){ await SCHED_READY; const act=String(a.action||"list").toLowerCase();
   if(act==="list") return {routines:SCHED.map(schedView),native_alarms:!!tb5()};
   if(act==="create"||act==="add"){ let kind=String(a.kind||(a.at?"once":a.days?"weekly":"daily")).toLowerCase(); if(!["daily","weekly","once"].includes(kind)) kind="daily";
     let prompt=String(a.prompt||a.title||"").trim(); if(!prompt) return {error:"create needs prompt"}; if(/^(my\s+)?(morning\s+|daily\s+)?briefing$/i.test(prompt)) prompt="__briefing__";
     const o={title:String(a.title||(prompt==="__briefing__"?"Morning briefing":prompt.slice(0,40))),prompt,kind};
     if(kind==="once"){ const d=new Date(a.at||a.time); if(isNaN(d)) return {error:"once needs at = ISO local datetime"}; if(d.getTime()<Date.now()) return {error:"That time has already passed"}; o.at=d.getTime(); }
     else { const m=String(a.time||"").match(/^(\d{1,2})[:.](\d{2})/); if(!m||+m[1]>23||+m[2]>59) return {error:"time must be HH:MM (24h)"}; o.time=String(+m[1]).padStart(2,"0")+":"+m[2]; if(kind==="weekly"){ o.days=schedDays(a.days); if(!o.days.length) return {error:"weekly needs days, e.g. mon,wed,fri"}; } }
     const e=await schedUpsert(o); step("⏰ Routine: "+e.title+" · "+schedDesc(e)); if(tb5()&&!LS.get("exact_asked",0)){ LS.set("exact_asked",1); try{ const i=JSON.parse(tb5().schedInfo()); if(!i.exact||!i.notif) tb5().schedAskExact(); }catch(x){} }
     return {ok:true,...schedView(e),how:tb5()?"Android alarm set: a notification comes at that time; Nova runs it right away if it is open.":"Runs while Nova is open (install APK 1.6.1 for alarms when it is closed)."}; }
   const e=SCHED.find(x=>x.id===a.id)||SCHED.find(x=>a.title&&x.title.toLowerCase()===String(a.title).toLowerCase()); if(!e) return {error:"routine not found",routines:SCHED.map(schedView)};
   if(act==="delete"||act==="remove"){ await schedRemove(e.id); return {ok:true,deleted:e.title}; }
   if(act==="enable"||act==="disable"){ e.enabled=act==="enable"; e.next=e.enabled?schedNext(e,Date.now()):0; await schedSave(); return {ok:true,...schedView(e)}; }
   if(act==="run"){ setTimeout(()=>schedRun(e),50); return {ok:true,running:e.title}; }
   return {error:"unknown action"}; },
 async calendar(a){ return await calendarTool(a||{}); },
 async research(a){ return await researchTool(a||{}); },
 async notes(a){ return await notesTool(a||{}); },
 async clipboard(a){ return await clipboardTool(a||{}); },
 async system_stats(){ return await systemStatsTool(); }
});
/* ---------- sheets + ⚙️ section ---------- */
function caps161(){ const t=window.TvBridge, v=t?.ver?.()||"–"; return [["Routines with Android alarms",!!t?.schedSet],["Phone calendar",!!t?.calEvents],["Clipboard",!!t?.clipGet],["System stats",!!t?.systemStats]].map(([n,ok])=>`<span style="margin-right:10px;${ok?"":"opacity:.45"}">${ok?"✅":"⚪"} ${n}</span>`).join("")+`<br><small style="color:var(--mu)">Bridge v${esc(v)}${tb5()?"":" – greyed parts need Nova APK 1.6.1"} · web ${V161}</small>`; }
function set161Html(){ return `<div class="fld" id="set161" style="border:1px solid var(--ln);border-radius:12px;padding:10px"><label style="color:var(--a2);font-weight:700;letter-spacing:.06em">ADVANCED · v1.6.1</label>
  <label><input type="checkbox" id="sButler" ${butlerOn()?"checked":""} onchange="setButler(this.checked);toast(butlerOn()?'🎩 Butler mode on – '+voiceName():'Butler mode off')"> 🎩 Butler mode – J.A.R.V.I.S. British butler, short spoken replies</label>
  <label style="margin-left:22px">Butler voice <select id="sButV" onchange="CFG.butlerVoice=this.value;if(butlerOn())setButler(true,this.value);save()">${["Charon","Orus"].map(v=>`<option ${ (CFG.butlerVoice||"Charon")===v?"selected":""}>${v}</option>`).join("")}</select> <small style="color:var(--mu)">female face → female British voice</small></label>
  <label><input type="checkbox" id="sHud" ${CFG.hud?"checked":""} onchange="CFG.hud=this.checked;save();hudSync()"> 🌀 Arc-reactor HUD with live captions</label>
  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button class="btn" onclick="openSheet('sched')">⏱ Routines</button><button class="btn" onclick="openSheet('cal')">📅 Calendar</button><button class="btn" onclick="openSheet('rs')">🔬 Research</button><button class="btn" onclick="openSheet('notes')">📝 Notes</button><button class="btn" onclick="closeSheet();run('Show my phone system stats')">📊 Stats</button></div>
  <div style="font-size:12px;margin-top:6px">${caps161()}</div></div>`; }
function sheetOpen161(h){ $("sh").style.display="block"; $("shIn").innerHTML=h; }
async function schedSheet(){ await SCHED_READY; sheetOpen161(`<h3>ROUTINES · ${SCHED.length}</h3>${SCHED.map(e=>{ const v=schedView(e); return `<div class="li"><div>${esc(v.title)}<small>${esc(v.when)} · next ${esc(v.next)}${v.enabled?"":" · paused"}<br>${esc(v.prompt)}</small></div><div class="x"><button class="btn" onclick="H.schedule({action:'run',id:'${e.id}'});closeSheet()">▶</button><button class="btn" onclick="H.schedule({action:'${v.enabled?"disable":"enable"}',id:'${e.id}'}).then(()=>schedSheet())">${v.enabled?"⏸":"⏵"}</button><button class="btn dng" onclick="H.schedule({action:'delete',id:'${e.id}'}).then(()=>schedSheet())">✕</button></div></div>`; }).join("")||"<small>No routines yet. Add one below or just say “every day at 8 give me my briefing”.</small>"}
  <h3 style="margin-top:14px">NEW ROUTINE</h3><div class="fld"><input id="rsTitle" placeholder="Name (e.g. Morning briefing)"><textarea id="rsPrompt" rows="2" placeholder="What should Nova do? (type briefing for the morning briefing)"></textarea>
  <div style="display:flex;gap:6px;flex-wrap:wrap"><select id="rsKind" onchange="$('rsDays').style.display=this.value==='weekly'?'':'none';$('rsAt').style.display=this.value==='once'?'':'none';$('rsTime').style.display=this.value==='once'?'none':''"><option value="daily">Every day</option><option value="weekly">Weekly</option><option value="once">Once</option></select><input id="rsTime" type="time" value="08:00"><input id="rsAt" type="datetime-local" style="display:none"><input id="rsDays" placeholder="mon,wed,fri or weekdays" style="display:none"></div></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" onclick="schedAddForm()">Add</button><button class="btn" onclick="closeSheet();briefing(false)">☀️ Brief me now</button><button class="btn" onclick="closeSheet()">Close</button></div><small id="rsRes" style="color:var(--mu)"></small>
  <small style="display:block;color:var(--mu);margin-top:8px">${tb5()?"Android alarms are on: you get a notification at the time; open Nova (tap it) within 6 hours and it runs. If Nova is open it runs at once.":"This APK has no alarm bridge: routines run only while Nova is open. Install APK 1.6.1."}</small>`); }
async function schedAddForm(){ const k=$("rsKind").value; const r=await H.schedule({action:"create",title:$("rsTitle").value,prompt:$("rsPrompt").value||$("rsTitle").value,kind:k,time:$("rsTime").value,at:$("rsAt").value,days:$("rsDays").value}); if(r.error){ $("rsRes").textContent="⚠️ "+r.error; return; } toast("⏰ "+r.title+" · "+r.when); schedSheet(); }
async function calSheet(){ sheetOpen161(`<h3>PHONE CALENDAR</h3><div id="calBox"><small>Loading…</small></div><div style="display:flex;gap:8px;margin-top:10px"><button class="btn" onclick="closeSheet();run('What does my week look like?')">This week</button><button class="btn" onclick="closeSheet();run('When am I free today?')">Free time</button><button class="btn" onclick="closeSheet()">Close</button></div>`);
  if(!tb5()){ $("calBox").innerHTML="<small>⚪ Reading the phone calendar needs Nova APK 1.6.1. Your Google Calendar syncs to the phone calendar, so once updated Nova reads it with no extra sign-in.</small>"; return; }
  const d=new Date(); d.setHours(0,0,0,0); const r=await calRange(d.getTime(),d.getTime()+2*864e5); if(r.error){ $("calBox").innerHTML="<small>⚠️ "+esc(r.error)+"</small>"; return; }
  $("calBox").innerHTML=r.events.map(e=>`<div class="li"><div>${esc(e.title)}<small>${esc(relDay(e.date))} · ${esc(e.start)}${e.end?"–"+esc(e.end):""}${e.location?" · "+esc(e.location):""}</small></div></div>`).join("")||"<small>Nothing today or tomorrow.</small>"; }
async function rsSheet(){ let list=[]; try{ list=((await NDB.all("research"))||[]).sort((a,b)=>b.at-a.at); }catch(e){}
  sheetOpen161(`<h3>🔬 DEEP RESEARCH</h3><div class="fld"><textarea id="rsQ" rows="2" placeholder="What should I research? e.g. Best term insurance plans in India for a 37-year-old"></textarea></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" onclick="rsStart()" ${RS.busy||!CFG.key?"disabled":""}>Start research</button><button class="btn" onclick="closeSheet()">Close</button></div>${CFG.key?"":"<small style='color:#f88'>Needs a Gemini key (Google Search grounding).</small>"}
  <pre id="rsLog" style="white-space:pre-wrap;font-size:12px;color:var(--mu)">${esc(RS.log.join("\n"))}</pre>
  <h3 style="margin-top:12px">SAVED REPORTS · ${list.length}</h3>${list.map(r=>`<div class="li"><div>${esc(r.title)}<small>${esc(fmt(new Date(r.at)))} · ${r.sources.length} sources</small></div><div class="x"><button class="btn" onclick="rsOpen('${r.id}')">Open</button><button class="btn" onclick="rsDownload('${r.id}','md')">⬇️</button><button class="btn" onclick="rsRead('${r.id}')">🔊</button><button class="btn dng" onclick="if(confirm('Delete this report?'))NDB.del('research','${r.id}').then(rsSheet)">✕</button></div></div>`).join("")||"<small>No reports yet.</small>"}`); }
async function rsStart(){ const q=$("rsQ").value.trim(); if(!q) return toast("Type a question first"); const r=await research(q); if(r.error){ toast("⚠️ "+r.error); rsLog("⚠️ "+r.error); return; } closeSheet(); const box=addMsg("j",r.md); rsButtons(box,r); if(CFG.speak) speak("Your report on "+r.title+" is ready, "+(CFG.title||"Sir")+". "+speechSan(rsSummary(r.md)).split(/(?<=[.!?])\s+/).slice(0,2).join(" ")); }
async function rsOpen(id){ const r=await rsGet(id); if(!r) return; closeSheet(); document.body.classList.remove("facefull"); const box=addMsg("j",r.md); rsButtons(box,r); }
async function notesSheet(q){ const all=await notesAll(); const list=q?all.filter(n=>notesMatch(n,q)):all;
  sheetOpen161(`<h3>📝 NOTES · ${all.length}</h3><div class="fld"><input id="ntT" placeholder="Title"><textarea id="ntX" rows="3" placeholder="Write a note…"></textarea></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" onclick="notesTool({action:'add',title:$('ntT').value,text:$('ntX').value}).then(()=>notesSheet())">Save</button><button class="btn" onclick="notesTool({action:'export',format:'md'}).then(r=>toast(r.result))">Export .md</button><button class="btn" onclick="notesTool({action:'export',format:'json'}).then(r=>toast(r.result))">Export .json</button><button class="btn" onclick="closeSheet()">Close</button></div>
  <div class="fld" style="margin-top:10px"><input id="ntQ" placeholder="🔎 Search notes" value="${esc(q||"")}" onkeydown="if(event.key==='Enter')notesSheet(this.value)"></div>
  ${list.map(n=>`<div class="li"><div>${esc(n.title)}<small style="white-space:pre-wrap">${esc(n.text.slice(0,240))}</small><small>${esc(fmt(new Date(n.upd||n.at)))}</small></div><div class="x"><button class="btn" onclick="clipboardTool({action:'write',text:${esc(JSON.stringify(n.text))}}).then(()=>toast('Copied'))">📋</button><button class="btn dng" onclick="if(confirm('Delete this note?'))notesTool({action:'delete',id:'${n.id}'}).then(()=>notesSheet())">✕</button></div></div>`).join("")||"<small>No notes"+(q?" match.":" yet.")+"</small>"}`); }
const SHEETS161={sched:schedSheet,cal:calSheet,rs:rsSheet,notes:()=>notesSheet()};
openSheet=(f=>function(k){ if(SHEETS161[k]) return SHEETS161[k](); const r=f.apply(this,arguments);
  try{ if(k==="set"){ const i=$("shIn"), row=i.querySelector(".row:last-of-type")||null; const d=document.createElement("div"); d.innerHTML=set161Html(); const el=d.firstElementChild; const rows=i.querySelectorAll(".row"); const last=rows[rows.length-1]; last?last.parentNode.insertBefore(el,last):i.appendChild(el); }
       if(k==="plan"){ const i=$("shIn"); const d=document.createElement("div"); d.style.marginTop="10px"; d.innerHTML=`<button class="btn" onclick="openSheet('sched')">⏱ Routines (${SCHED.length})</button> <button class="btn" onclick="openSheet('cal')">📅 Calendar</button>`; i.appendChild(d); } }catch(e){}
  return r; })(openSheet);
/* ---------- wiring ---------- */
setState=(f=>function(s){ f(s); try{ hudState(s); }catch(e){} })(setState);
saveSet=(f=>function(){ const b=$("sBrief")?.value; const r=f.apply(this,arguments); try{ if(b!==undefined) schedSyncBrief(b); }catch(e){} return r; })(saveSet);
async function schedSyncBrief(t){ await SCHED_READY; const e=SCHED.find(x=>x.id==="brief"); if(t&&/^\d{1,2}:\d{2}$/.test(t)){ if(!e||e.time!==t||e.enabled===false) await schedUpsert({id:"brief",title:"Morning briefing",prompt:"__briefing__",kind:"daily",time:t,enabled:true}); } else if(e) await schedRemove("brief"); }
SCHED_READY=(typeof indexedDB!=="undefined"?schedLoad():Promise.resolve([])).catch(()=>[]);
setInterval(()=>schedTick().catch(()=>{}),15000); setTimeout(()=>schedTick().catch(()=>{}),2500);
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) setTimeout(()=>schedTick().catch(()=>{}),400); });
try{ setTimeout(()=>{ hudSync(); const ch=$("chips"); if(ch&&!ch.querySelector(".c161")) [["🎩 Butler",()=>{ const r=setButler(!butlerOn()); toast(r.butler?"🎩 Butler mode – "+r.voice:"Butler mode off"); if(r.butler&&CFG.speak){ unlockAudio(); speak("At your service, "+(CFG.title||"Sir")+"."); } }],["🗓 Today",()=>run("What's on my calendar today?")],["⏱ Routines",()=>openSheet("sched")],["🔬 Research",()=>openSheet("rs")],["📝 Notes",()=>openSheet("notes")]].forEach(([t,fn])=>{ const b=document.createElement("button"); b.className="chip c161"; b.textContent=t; b.onclick=fn; ch.appendChild(b); }); },0); }catch(e){}
/*NOVA161_END*/
