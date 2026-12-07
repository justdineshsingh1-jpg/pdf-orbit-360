import { TalkingHead } from "talkinghead";

const $ = id => document.getElementById(id);
const LS = { get:(k,d)=>{ try{ const v=localStorage.getItem("nova_"+k); return v===null?d:JSON.parse(v);}catch(e){return d;} }, set:(k,v)=>localStorage.setItem("nova_"+k,JSON.stringify(v)) };
const BR = () => window.NovaBridge || null;   // Android app bridge (later builds)

const CFG = Object.assign({ name:"Nova", key:"", voice:"Kore", mood:"auto", lang:"auto", handsfree:true, user:"" }, LS.get("cfg",{}));
const save = () => LS.set("cfg", CFG);

const FEMALE_V=["Kore","Aoede","Leda","Zephyr","Callirrhoe","Autonoe","Despina","Erinome","Laomedeia","Achernar","Gacrux","Pulcherrima","Vindemiatrix","Sulafat"];
const CHAT_MODELS=["gemini-3.5-flash-lite","gemini-3.1-flash-lite","gemini-flash-lite-latest"];
const TTS_MODELS=["gemini-3.8-flash-lite-tts","gemini-3.1-flash-tts-preview","gemini-2.5-flash-preview-tts"];
// mood -> [label, TalkingHead face mood, voice direction]
const MOODS={
  romantic:["💞 Romantic","love","in a soft, warm, loving and romantic tone, slowly"],
  happy:["😊 Happy","happy","in a bright, cheerful and happy tone"],
  energetic:["⚡ Energetic","happy","with high energy, excited and upbeat"],
  caring:["🤗 Caring","neutral","in a gentle, caring and comforting tone"],
  calm:["🌙 Calm","neutral","in a calm, slow and soothing tone"],
  funny:["😄 Funny","happy","in a playful, funny tone, like telling a joke"],
  shy:["☺️ Shy","love","in a shy, soft, slightly giggly tone"],
  sad:["😢 Sad","sad","in a sad, low tone"],
  angry:["😠 Angry","angry","in an angry, stern tone"],
  surprised:["😲 Surprised","fear","in a surprised, amazed tone"],
  serious:["🧐 Serious","neutral","in a serious, firm and clear tone"]
};
const LANGS={auto:"Auto",hi:"हिन्दी Hindi",en:"English",as:"অসমীয়া Assamese",bho:"भोजपुरी Bhojpuri"};

let head=null, BUSY=false, SPEAKING=false, LISTENING=false, REC=null, HISTORY=LS.get("hist",[]), CUR_MOOD="neutral", ABORT=null;

function toast(t,ms=2600){ const e=$("toast"); e.textContent=t; e.style.display="block"; clearTimeout(toast.t); toast.t=setTimeout(()=>e.style.display="none",ms); }
function state(t){ $("state").textContent=t; }
const scriptLang = t => /[\u0980-\u09FF]/.test(t) ? "as" : /[\u0900-\u097F]/.test(t) ? "hi" : "en";

/* ---------- avatar ---------- */
async function initAvatar(){
  head = new TalkingHead($("avatar"), {
    ttsEndpoint: null, lipsyncModules: ["en","hi","as"], lipsyncLang: "en",
    cameraView: "upper", cameraDistance: -0.3, cameraY: -0.12, cameraRotateEnable: false, cameraZoomEnable: true, cameraPanEnable: false,
    avatarMood: "neutral", modelFPS: 30, mixerGainSpeech: 2.5, avatarIdleEyeContact: 0.6, avatarSpeakingEyeContact: 0.8
  });
  await head.showAvatar({
    url: "./avatars/avaturn.glb", body: "F", avatarMood: "neutral", lipsyncLang: "en",
    baseline: { headRotateX: -0.05, eyeBlinkLeft: 0.15, eyeBlinkRight: 0.15 }
  }, ev => { if (ev.lengthComputable) $("bar").firstChild.style.width = Math.round(ev.loaded/ev.total*100)+"%"; });
  setHair(CFG.hair||"black");
  $("load").style.opacity=0; setTimeout(()=>$("load").remove(),600);
  document.addEventListener("visibilitychange",()=>{ document.hidden ? head.stop() : head.start(); });
}

const HAIR={black:[0.07,0.06,0.06],darkbrown:[0.22,0.15,0.11],brown:[0.45,0.32,0.24],original:[1,1,1]};
function setHair(c){ const v=HAIR[c]||HAIR.black; head.armature.traverse(o=>{ if(o.isMesh&&/hair/i.test(o.name+(o.material?.name||""))){ const ms=Array.isArray(o.material)?o.material:[o.material]; ms.forEach(m=>{ if(m.color){ m.color.setRGB(v[0],v[1],v[2]); m.needsUpdate=true; } }); } }); }
function setFace(m){ const f=(MOODS[m]||[])[1]||"neutral"; if(f!==CUR_MOOD){ CUR_MOOD=f; try{ head.setMood(f); }catch(e){} } }

/* ---------- brain (Gemini) ---------- */
async function gfetch(model, body, signal){
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(CFG.key)}`,
    { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body), signal });
  if(!r.ok){ const t=await r.text(); const e=new Error("HTTP "+r.status+" "+t.slice(0,160)); e.status=r.status; throw e; }
  return r.json();
}
function sysPrompt(){
  const lang = CFG.lang==="auto" ? "Reply in the same language the user speaks: Hindi in Devanagari, Assamese in Assamese script, Bhojpuri in Devanagari, English in English. Hinglish typed in Latin letters gets a Hindi reply in Devanagari."
    : `Always reply in ${({hi:"Hindi (Devanagari script)",en:"English",as:"Assamese (Assamese script)",bho:"Bhojpuri (Devanagari script)"})[CFG.lang]}.`;
  const forced = CFG.mood!=="auto" ? ` Your current mood is "${CFG.mood}"; speak in that mood.` : "";
  return `You are ${CFG.name}, a warm, expressive young Indian woman having a face-to-face video conversation${CFG.user?` with ${CFG.user}`:""}. Speak naturally like a real person on a call: short replies (1-3 sentences), no lists, no markdown, no emojis, contractions are fine, ask a light follow-up sometimes. ${lang}${forced}
Pick the mood that fits your reply from: ${Object.keys(MOODS).join(", ")}.
Return JSON only: {"mood":"<mood>","say":"<what you say>"}`;
}
async function think(text, signal){
  HISTORY.push({role:"user",parts:[{text}]}); HISTORY=HISTORY.slice(-16);
  const body={ systemInstruction:{parts:[{text:sysPrompt()}]}, contents:HISTORY,
    generationConfig:{ responseMimeType:"application/json", temperature:0.9, maxOutputTokens:300 } };
  let last;
  for(const m of CHAT_MODELS){
    try{ const j=await gfetch(m, body, signal); const t=j.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("")||"";
      let o; try{ o=JSON.parse(t); }catch(e){ o={mood:"happy",say:t.replace(/[{}"]/g,"")}; }
      if(!o.say) continue; HISTORY.push({role:"model",parts:[{text:o.say}]}); LS.set("hist",HISTORY); return o;
    }catch(e){ if(e.name==="AbortError") throw e; last=e; if(e.status===400||e.status===403) break; }
  }
  throw last||new Error("No reply");
}

/* ---------- voice (Gemini TTS) ---------- */
const TTS_BAD = LS.get("ttsq",{});
async function tts(text, mood, signal){
  const dir=(MOODS[mood]||[])[2]; const prompt = dir ? `Say ${dir}: ${text}` : text;
  const body={ contents:[{parts:[{text:prompt}]}], generationConfig:{ responseModalities:["AUDIO"], speechConfig:{ voiceConfig:{ prebuiltVoiceConfig:{ voiceName:CFG.voice } } } } };
  let last;
  for(const m of TTS_MODELS){
    if((TTS_BAD[m]||0)>Date.now()) continue;
    try{ const j=await gfetch(m, body, signal); const d=j.candidates?.[0]?.content?.parts?.find(p=>p.inlineData)?.inlineData; if(d) return d; }
    catch(e){ if(e.name==="AbortError") throw e; last=e; if(e.status===429){ TTS_BAD[m]=Date.now()+60000; LS.set("ttsq",TTS_BAD); } }
  }
  throw last||new Error("No voice");
}
function b64ToBytes(b){ const s=atob(b); const a=new Uint8Array(s.length); for(let i=0;i<s.length;i++) a[i]=s.charCodeAt(i); return a; }
function toFloat(inline){
  const by=b64ToBytes(inline.data); let rate=24000, off=0, dv=new DataView(by.buffer);
  const m=/rate=(\d+)/i.exec(inline.mimeType||""); if(m) rate=+m[1];
  if(by.length>12 && String.fromCharCode(by[0],by[1],by[2],by[3])==="RIFF"){ // WAV: find fmt + data chunks
    let p=12; while(p+8<=by.length){ const id=String.fromCharCode(by[p],by[p+1],by[p+2],by[p+3]), sz=dv.getUint32(p+4,true);
      if(id==="fmt ") rate=dv.getUint32(p+12,true); if(id==="data"){ off=p+8; break; } p+=8+sz+(sz&1); } }
  const n=Math.floor((by.length-off)/2), f=new Float32Array(n); for(let i=0;i<n;i++) f[i]=dv.getInt16(off+i*2,true)/32768;
  return { f, rate };
}

/* ---------- lip-sync timing: words mapped onto the speech parts of the real audio ---------- */
function alignWords(text, lang, f, rate){
  const raw = head.lipsyncPreProcessText(text, lang).split(/\s+/).filter(w=>w && /[\p{L}\p{N}]/u.test(w));
  const disp = text.split(/\s+/).filter(Boolean);
  const weights = raw.map(w=>{ try{ const v=head.lipsyncWordsToVisemes(w,lang); return Math.max(0.6,(v.durations||[]).reduce((a,b)=>a+b,0)); }catch(e){ return w.length; } });
  const fr=Math.round(rate/100), N=Math.floor(f.length/fr), rms=new Float32Array(N); let mx=0;
  for(let i=0;i<N;i++){ let s=0; for(let j=i*fr;j<(i+1)*fr;j++) s+=f[j]*f[j]; rms[i]=Math.sqrt(s/fr); if(rms[i]>mx) mx=rms[i]; }
  const thr=Math.max(0.008, mx*0.06), sp=new Uint8Array(N);
  for(let i=0;i<N;i++) sp[i]=rms[i]>thr?1:0;
  // close tiny gaps (<90 ms) inside words, drop blips (<40 ms)
  for(let i=0;i<N;){ if(!sp[i]){ let j=i; while(j<N&&!sp[j]) j++; if(i>0&&j<N&&j-i<9) for(let k=i;k<j;k++) sp[k]=1; i=j; } else i++; }
  for(let i=0;i<N;){ if(sp[i]){ let j=i; while(j<N&&sp[j]) j++; if(j-i<4) for(let k=i;k<j;k++) sp[k]=0; i=j; } else i++; }
  const idx=[]; for(let i=0;i<N;i++) if(sp[i]) idx.push(i);           // speech frames in order
  if(!idx.length||!raw.length) return null;
  const tot=weights.reduce((a,b)=>a+b,0), S=idx.length; let cum=0;
  const words=[], wtimes=[], wdurations=[];
  raw.forEach((w,k)=>{ const a=Math.floor(cum/tot*S), b=Math.max(a+1,Math.floor((cum+weights[k])/tot*S)); cum+=weights[k];
    const t0=idx[Math.min(a,S-1)]*10, t1=(idx[Math.min(b,S)-1]+1)*10;
    words.push(w); wtimes.push(t0); wdurations.push(Math.max(60,t1-t0)); });
  return { words, wtimes, wdurations, disp };
}

/* ---------- speaking ---------- */
async function say(text, mood, signal){
  setFace(mood); const lang=scriptLang(text);
  $("sub").textContent=text; SPEAKING=true; pauseEars();
  try{
    if(!navigator.onLine||!CFG.key) throw new Error("offline");
    state("Getting her voice ready…");
    const inline=await tts(text, mood, signal); if(signal?.aborted) return;
    const {f,rate}=toFloat(inline);
    const buf=head.audioCtx.createBuffer(1,f.length,rate); buf.copyToChannel(f,0);
    const al=alignWords(text, lang, f, rate) || {words:[],wtimes:[],wdurations:[]};
    state(MOODS[mood]?MOODS[mood][0]+" · speaking":"Speaking");
    await new Promise(res=>{
      head.speakAudio({ audio:buf, words:al.words, wtimes:al.wtimes, wdurations:al.wdurations, markers:[()=>{}], mtimes:[0] }, { lipsyncLang:lang });
      const dur=buf.duration*1000+400, t0=Date.now();
      const tick=()=>{ if(!SPEAKING||Date.now()-t0>dur) return res(); setTimeout(tick,120); }; tick();
    });
  }catch(e){
    if(e.name==="AbortError"||signal?.aborted) return;
    await offlineSay(text, lang);
  }finally{ SPEAKING=false; setTimeout(()=>{ if(!SPEAKING){ $("sub").textContent=""; if(CFG.mood==="auto") setFace("calm"); } },1800); resumeEars(); state(LISTENING?"Listening…":"Tap 🎙️ to talk"); }
}
// Offline / no key: the phone's own voice, lips driven by estimated word timing
function offlineSay(text, lang){
  return new Promise(res=>{
    const raw=head.lipsyncPreProcessText(text,lang).split(/\s+/).filter(Boolean); const msPer=lang==="en"?330:380;
    const words=[],wtimes=[],wdurations=[]; let t=0; raw.forEach(w=>{ const d=Math.max(180,w.length*msPer/5); words.push(w); wtimes.push(t); wdurations.push(d); t+=d+40; });
    const silent=head.audioCtx.createBuffer(1,Math.ceil((t+200)/1000*22050),22050);
    let started=false; const go=()=>{ if(started) return; started=true; head.speakAudio({audio:silent,words,wtimes,wdurations},{lipsyncLang:lang}); };
    if(BR()?.speak){ go(); BR().speak(text, lang==="as"?"as-IN":lang==="hi"?"hi-IN":"en-IN"); setTimeout(res,t+300); return; }
    if(!("speechSynthesis" in window)){ go(); setTimeout(res,t+300); return; }
    const u=new SpeechSynthesisUtterance(text); u.lang=lang==="as"?"as-IN":lang==="hi"?"hi-IN":"en-IN"; u.rate=1;
    u.onstart=go; u.onend=()=>res(); u.onerror=()=>{ go(); setTimeout(res,t+300); };
    speechSynthesis.cancel(); speechSynthesis.speak(u); setTimeout(go,700); setTimeout(res,t+4000);
  });
}
function interrupt(){ try{ ABORT?.abort(); }catch(e){} ABORT=null; SPEAKING=false; BUSY=false; try{ head.stopSpeaking(); }catch(e){} try{ speechSynthesis.cancel(); }catch(e){} $("sub").textContent=""; }

/* ---------- conversation ---------- */
async function talk(text){
  text=(text||"").trim(); if(!text) return;
  if(!CFG.key){ openSettings(); toast("Add your Gemini key once to start"); return; }
  interrupt(); BUSY=true; $("you").textContent="You: "+text; state("Thinking…");
  const ac=new AbortController(); ABORT=ac;
  try{
    const o=await think(text, ac.signal); if(ac.signal.aborted) return;
    const mood = CFG.mood!=="auto" ? CFG.mood : (MOODS[o.mood]?o.mood:"happy");
    BUSY=false; await say(o.say, mood, ac.signal);
  }catch(e){ if(e.name!=="AbortError"){ BUSY=false; state("Couldn't reach her brain – "+(e.status?("error "+e.status):"check internet")); } }
}

/* ---------- ears: hands-free, auto-restarting ---------- */
let earsWanted=false, earsPaused=false;
function startEars(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(BR()?.listen){ earsWanted=true; LISTENING=true; $("mic").classList.add("on"); BR().listen(CFG.lang==="auto"?"hi-IN":({hi:"hi-IN",bho:"hi-IN",as:"as-IN",en:"en-IN"})[CFG.lang]); state("Listening…"); return; }
  if(!SR){ toast("Voice input needs Chrome. You can type instead."); return; }
  earsWanted=true; if(REC) return;
  REC=new SR(); REC.continuous=true; REC.interimResults=true;
  REC.lang = CFG.lang==="as"?"as-IN":CFG.lang==="en"?"en-IN":"hi-IN";
  let finalTxt="", timer=null;
  REC.onresult=e=>{ let interim=""; for(let i=e.resultIndex;i<e.results.length;i++){ const r=e.results[i]; if(r.isFinal) finalTxt+=r[0].transcript+" "; else interim+=r[0].transcript; }
    if(SPEAKING && (finalTxt+interim).trim().length>3) interrupt();               // barge-in: she stops when you talk
    $("inp").value=(finalTxt+interim).trim(); clearTimeout(timer);
    timer=setTimeout(()=>{ const t=finalTxt.trim()||$("inp").value.trim(); finalTxt=""; $("inp").value=""; if(t) talk(t); },900); };
  REC.onstart=()=>{ LISTENING=true; $("mic").classList.add("on"); if(!SPEAKING&&!BUSY) state("Listening…"); };
  REC.onend=()=>{ LISTENING=false; $("mic").classList.remove("on"); REC=null; if(earsWanted&&!earsPaused) setTimeout(startEars,250); };
  REC.onerror=e=>{ if(e.error==="not-allowed"){ earsWanted=false; toast("Allow the microphone to talk to her"); } };
  try{ REC.start(); }catch(e){ REC=null; }
}
function stopEars(){ earsWanted=false; try{ REC?.stop(); }catch(e){} try{ BR()?.stopListening?.(); }catch(e){} REC=null; LISTENING=false; $("mic").classList.remove("on"); state("Mic off – tap 🎙️ to talk"); }
// With the speaker on, pause the mic while she talks so she doesn't hear herself (headphones keep barge-in on)
function pauseEars(){ if(CFG.bargeIn) return; earsPaused=true; try{ REC?.abort(); }catch(e){} try{ BR()?.pauseListening?.(); }catch(e){} }
function resumeEars(){ if(!earsPaused) return; earsPaused=false; if(earsWanted) setTimeout(()=>{ if(BR()?.listen) BR().resumeListening?.(); else startEars(); },300); }
window.onNovaHeard = t => { if(SPEAKING&&t) interrupt(); if(t) talk(t); };   // from the Android app

/* ---------- UI ---------- */
function drawMoods(){
  const all=[["auto","✨ Auto"],...Object.entries(MOODS).map(([k,v])=>[k,v[0]])];
  $("moods").innerHTML=all.map(([k,t])=>`<button class="chip ${CFG.mood===k?"on":""}" data-m="${k}">${t}</button>`).join("");
  $("moods").querySelectorAll(".chip").forEach(b=>b.onclick=()=>{ CFG.mood=b.dataset.m; save(); drawMoods(); if(CFG.mood!=="auto"){ setFace(CFG.mood); if(CFG.key) talk(`(Switch to a ${CFG.mood} mood and say one short line to me in that mood.)`); } });
}
function openSettings(){
  const s=$("sheetIn");
  s.innerHTML=`<h3>Settings</h3>
  <label>Her name</label><input id="sName" value="${CFG.name.replace(/"/g,"")}">
  <label>Your name (optional)</label><input id="sUser" value="${(CFG.user||"").replace(/"/g,"")}">
  <label>Gemini API key (stays on this phone)</label><input id="sKey" type="password" placeholder="AIza…" value="${CFG.key?"••••••••":""}">
  <label>Language</label><select id="sLang">${Object.entries(LANGS).map(([k,v])=>`<option value="${k}" ${CFG.lang===k?"selected":""}>${v}</option>`).join("")}</select>
  <label>Her voice – tap to hear</label><div class="vg">${FEMALE_V.map(v=>`<button class="chip ${CFG.voice===v?"on":""}" data-v="${v}">${v}</button>`).join("")}</div>
  <label>Hair colour</label><div class="vg">${[["black","Black"],["darkbrown","Dark brown"],["brown","Brown"],["original","Original"]].map(([k,t])=>`<button class="chip ${(CFG.hair||"black")===k?"on":""}" data-h="${k}">${t}</button>`).join("")}</div>
  <label><input type="checkbox" id="sBarge" ${CFG.bargeIn?"checked":""} style="width:auto"> I use headphones (talk over her to interrupt)</label>
  <button class="btn pri" id="sSave">Save</button><button class="btn" id="sClear">New conversation</button><button class="btn" id="sClose">Close</button>`;
  $("sheet").classList.add("show");
  s.querySelectorAll("[data-v]").forEach(b=>b.onclick=()=>{ CFG.voice=b.dataset.v; save(); s.querySelectorAll("[data-v]").forEach(x=>x.classList.toggle("on",x===b)); interrupt(); const L=CFG.lang==="as"?"নমস্কাৰ, মই "+CFG.name+"।":CFG.lang==="en"?"Hi, I'm "+CFG.name+". Nice to see you!":"नमस्ते, मैं "+CFG.name+" हूँ। आपसे मिलकर अच्छा लगा!"; if(CFG.key) say(L,"happy"); });
  s.querySelectorAll("[data-h]").forEach(b=>b.onclick=()=>{ CFG.hair=b.dataset.h; save(); setHair(CFG.hair); s.querySelectorAll("[data-h]").forEach(x=>x.classList.toggle("on",x===b)); });
  $("sSave").onclick=()=>{ CFG.name=$("sName").value.trim()||"Nova"; CFG.user=$("sUser").value.trim(); const k=$("sKey").value.trim(); if(k&&!k.startsWith("•")) CFG.key=k; CFG.lang=$("sLang").value; CFG.bargeIn=$("sBarge").checked; save(); $("nm").textContent=CFG.name; document.title=CFG.name; $("sheet").classList.remove("show"); toast("Saved"); };
  $("sClear").onclick=()=>{ HISTORY=[]; LS.set("hist",[]); toast("Fresh start"); };
  $("sClose").onclick=()=>$("sheet").classList.remove("show");
}
$("sheet").onclick=e=>{ if(e.target.id==="sheet") $("sheet").classList.remove("show"); };
$("setB").onclick=openSettings;
$("inp").addEventListener("input",()=>{ $("mic").textContent=$("inp").value.trim()&&!LISTENING?"➤":"🎙️"; });
$("mic").onclick=()=>{ try{ head?.audioCtx?.resume(); }catch(e){} const typed=$("inp").value.trim(); if(typed&&!LISTENING){ $("inp").value=""; $("mic").textContent="🎙️"; talk(typed); return; } if(SPEAKING||BUSY){ interrupt(); return; } if(earsWanted) stopEars(); else startEars(); };
$("inp").addEventListener("keydown",e=>{ if(e.key==="Enter"){ e.preventDefault(); const t=$("inp").value; $("inp").value=""; $("mic").textContent="🎙️"; try{ head?.audioCtx?.resume(); }catch(e){} talk(t); } });
$("avatar").addEventListener("click",()=>{ try{ head?.audioCtx?.resume(); }catch(e){} if(SPEAKING) interrupt(); });
window.addEventListener("online",()=>$("sm").textContent="Face to face");
window.addEventListener("offline",()=>$("sm").textContent="Offline – phone voice");
$("nm").textContent=CFG.name; document.title=CFG.name; drawMoods();
if("serviceWorker" in navigator && location.protocol==="https:") navigator.serviceWorker.register("sw.js").catch(()=>{});

initAvatar().then(()=>{ if(!CFG.key){ setTimeout(()=>{ openSettings(); toast("Add your Gemini key once to start"); },400); } })
  .catch(e=>{ $("loadTxt").textContent="Couldn't load her face: "+e.message; });

window.NOVA={ CFG, say, talk, interrupt, alignWords, toFloat, get head(){return head;}, MOODS };
