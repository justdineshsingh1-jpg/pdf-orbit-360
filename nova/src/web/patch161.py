# v1.6.1 web patch: index-pre-v161.html + v161/nova161.js -> index-patched.html
import sys
W='/workspace/projects/f24e2912-6fcc-4343-b81f-d641303ec139/work/'
s=open(W+'index-pre-v161.html').read()
def rep(old,new,cnt=1):
    global s
    n=s.count(old); assert n==cnt,(n,old[:90]); s=s.replace(old,new)
rep('<meta name="nova-build" content="nova-web-v1.6.0-c">','<meta name="nova-build" content="nova-web-v1.6.1">')
# speak(): sanitizer first, butler cap, captions; 3rd arg {full}
rep('async function speak(t,done){\n','async function speak(t,done,o){\n  if(typeof speechSan==="function"){ t=speechSan(t); if(typeof butlerCap==="function") t=butlerCap(t,o&&o.full); }\n')
rep('  const txt=clean(t).slice(0,700); if(!txt){setState("idle");done?.();return;}\n',
    '  const txt=clean(t).slice(0,700); if(!txt){setState("idle");done?.();return;}\n  try{ typeof hudCaption==="function"&&hudCaption(txt); }catch(e){}\n')
# browserSpeak(): sanitizer + en-GB in butler mode
rep('function browserSpeak(txt,done){\n  const b=bridge();\n','function browserSpeak(txt,done){\n  if(typeof speechSan==="function") txt=speechSan(txt);\n  const b=bridge();\n')
rep('if(/[\\u0900-\\u097F]/.test(txt))L="hi-IN"; else if(/[\\u0980-\\u09FF]/.test(txt))L=/[ৰৱ]/.test(txt)?"as-IN":"bn-IN"; } SPEAKING=true;',
    'if(/[\\u0900-\\u097F]/.test(txt))L="hi-IN"; else if(/[\\u0980-\\u09FF]/.test(txt))L=/[ৰৱ]/.test(txt)?"as-IN":"bn-IN"; } if(typeof butlerLang==="function") L=butlerLang(L,txt); SPEAKING=true;')
# pickVoice(): butler prefers an en-GB voice of the face's gender
rep('function pickVoice(){const v=voices();const fem=FEMALE_V.includes(voiceName());',
    'function pickVoice(){const v=voices();const fem=FEMALE_V.includes(voiceName());if(typeof butlerOn==="function"&&butlerOn()&&!/^(hi|bho|as|bn|mai|ne|ur|or|pa|gu|mr|ta|te|kn|ml)$/.test(CFG.replyLang)){const gb=v.filter(x=>/en[-_]GB/i.test(x.lang));const hit=gb.find(x=>(/female|woman|libby|sonia|hazel|susan|kate|serena|maisie/i.test(x.name))===fem)||gb[0];if(hit)return hit;}')
# geminiTTS(): sanitizer + British accent instruction; cache key includes accent
rep('async function geminiTTS(text,mood){\n  const md=mood||curMood(text); const dir=MOOD_DIR[md]; if(dir) text="Say "+dir+": "+text;',
    'async function geminiTTS(text,mood){\n  if(typeof speechSan==="function") text=speechSan(text);\n  const md=mood||curMood(text); const dir=MOOD_DIR[md]; const acc=typeof butlerAccent==="function"?butlerAccent():""; if(dir||acc) text="Say "+[acc,dir].filter(Boolean).join(", ")+": "+text;')
rep('async function gemCached(t,m){ const k=voiceName()+"|"+m+"|"+t;','async function gemCached(t,m){ const k=voiceName()+(typeof butlerOn==="function"&&butlerOn()?"|gb":"")+"|"+m+"|"+t;')
# sayStream: sanitizer first + captions; sayLang en-GB
rep('S.say=(raw,last)=>{ const t=clean(faceText(raw).text); if(t){ S.said.push(t); }',
    'S.say=(raw,last)=>{ const t=clean(faceText(typeof speechSan==="function"?speechSan(raw):raw).text); if(t){ S.said.push(t); try{ typeof hudCaption==="function"&&hudCaption(t,S.said.length>1); }catch(e){} }')
rep('else if(/[\\u0980-\\u09FF]/.test(t))L=/[ৰৱ]/.test(t)?"as-IN":"bn-IN"; } return L; }',
    'else if(/[\\u0980-\\u09FF]/.test(t))L=/[ৰৱ]/.test(t)?"as-IN":"bn-IN"; } return typeof butlerLang==="function"?butlerLang(L,t):L; }')
# listenGemini(): adaptive-noise-floor VAD
rep('const chunks=[]; let voiced=false,lastVoice=Date.now(),t0=Date.now();','const chunks=[]; let voiced=false,lastVoice=Date.now(),t0=Date.now(); const VAD={voiced:false,lastVoice:Date.now(),t0:Date.now(),nf:0.008};')
rep('    const now=Date.now(); if(rms>0.02){voiced=true;lastVoice=now;}\n    if((voiced&&now-lastVoice>1300)||now-t0>30000||(!voiced&&now-t0>8000)) EARS?.stop(); };',
    '    const now=Date.now(); if(typeof vad161==="function"){ const end=vad161(VAD,rms,now); voiced=VAD.voiced; if(end) EARS?.stop(); return; }\n    if(rms>0.02){voiced=true;lastVoice=now;}\n    if((voiced&&now-lastVoice>1300)||now-t0>30000||(!voiced&&now-t0>8000)) EARS?.stop(); };')
# system prompt: butler rules + v1.6.1 tool hints
rep('Upcoming reminders: ${REM.filter(r=>!r.done).length}.`;','Upcoming reminders: ${REM.filter(r=>!r.done).length}.${typeof butlerSys==="function"?butlerSys():""}`;')
# old fixed-time briefing now lives in Routines (migrated once)
rep('  if(CFG.briefing&&LS.get("brief_day","")!==today){','  if(typeof SCHED_READY==="undefined"&&CFG.briefing&&LS.get("brief_day","")!==today){')
rep('function briefing(auto){run("Give me my "+(auto?"morning ":"")+"briefing:','function briefingOld(auto){run("Give me my "+(auto?"morning ":"")+"briefing:')
# old hidden orb: don't burn frames while hidden
rep('function draw(){ph+=0.016;','function draw(){if(document.hidden||!cv.offsetParent){setTimeout(()=>requestAnimationFrame(draw),700);return;}ph+=0.016;')
# insert the v1.6.1 block at the end of the main script
blk=open(W+'v161/nova161.js').read()
anchor='if("serviceWorker" in navigator&&location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(()=>{});\n</script>'
rep(anchor, anchor.replace('</script>','')+blk+'</script>')
open(W+'index-patched.html','w').write(s); print('patched',len(s))
