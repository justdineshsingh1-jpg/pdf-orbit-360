/* ================= JARVIS AI TEACHER: books -> courses, taught chapter by chapter ================= */
const TDB={db:null,
  async open(){ if(this.db) return this.db; this.db=await new Promise((res,rej)=>{ const r=indexedDB.open("nova-teacher",1);
      r.onupgradeneeded=()=>{ const d=r.result; d.createObjectStore("books",{keyPath:"id"}); d.createObjectStore("files"); d.createObjectStore("pages"); d.createObjectStore("chunks"); d.createObjectStore("cache"); d.createObjectStore("results",{keyPath:"id"}); };
      r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); });
    try{ navigator.storage?.persist?.().then(ok=>{ TEACH.persisted=ok; }); }catch(e){} return this.db; },
  async tx(store,mode,fn){ const d=await this.open(); return new Promise((res,rej)=>{ const t=d.transaction(store,mode), st=t.objectStore(store); let out; const r=fn(st); if(r&&"onsuccess" in r) r.onsuccess=()=>{ out=r.result; }; t.oncomplete=()=>res(out); t.onerror=()=>rej(t.error); t.onabort=()=>rej(t.error); }); },
  get(s,k){ return this.tx(s,"readonly",st=>st.get(k)); }, put(s,v,k){ return this.tx(s,"readwrite",st=>k===undefined?st.put(v):st.put(v,k)); },
  del(s,k){ return this.tx(s,"readwrite",st=>st.delete(k)); }, all(s){ return this.tx(s,"readonly",st=>st.getAll()); }, keys(s){ return this.tx(s,"readonly",st=>st.getAllKeys()); },
  range(s,prefix){ return this.tx(s,"readonly",st=>st.getAll(IDBKeyRange.bound(prefix,prefix+"\uffff"))); },
  delRange(s,prefix){ return this.tx(s,"readwrite",st=>st.delete(IDBKeyRange.bound(prefix,prefix+"\uffff"))); } };
const TEACH={books:[],cur:LS.get("t_cur",""),mode:LS.get("t_mode","student"),lang:LS.get("t_lang","auto"),speed:+LS.get("t_speed",1),voice:LS.get("t_voice","same"),
  busy:null,play:null,quiz:null,ix:{},persisted:false,tStart:0,tab:"books"};
const PAD=n=>String(n).padStart(5,"0");
async function tBooks(){ TEACH.books=(await TDB.all("books")).sort((a,b)=>b.created-a.created); return TEACH.books; }
async function tSave(b){ b.updated=Date.now(); await TDB.put("books",b); const i=TEACH.books.findIndex(x=>x.id===b.id); if(i>=0) TEACH.books[i]=b; else TEACH.books.unshift(b); }
function tBook(q){ const B=TEACH.books; if(!q) return B.find(b=>b.id===TEACH.cur)||B[0]||null; const l=String(q).toLowerCase(); return B.find(b=>b.id===q)||B.find(b=>b.name.toLowerCase().includes(l))||B.find(b=>TC.tok(b.name).some(w=>TC.tok(l).includes(w)))||null; }
function tChap(b,q){ const C=(b.chapters||[]); if(q==null||q==="") return C[b.cur?.ch??C.findIndex(c=>!c.extra)]||C[0];
  const s=String(q).trim(), n=parseInt(s.match(/\d+/)?.[0]); if(!isNaN(n)){ const byNum=C.find(c=>new RegExp("^(chapter|unit|lesson|part|अध्याय|पाठ)?\\s*"+n+"\\b","i").test(c.title)); if(byNum) return byNum; const teach=C.filter(c=>!c.extra); if(teach[n-1]) return teach[n-1]; }
  const l=s.toLowerCase(); return C.find(c=>c.title.toLowerCase().includes(l))||null; }
function tLangName(){ const L=TEACH.lang==="auto"?CFG.replyLang:TEACH.lang; return L==="auto"?"the same language the user uses (Hindi, English, Hinglish…)":((LANGS[L]||LANGS.en)[0].split(" –")[0]); }
function TSYS(){ return `You are Jarvis Teacher, a warm, patient personal teacher for ${CFG.name||"the student"}. You teach ONLY from the book passages you are given. Never invent facts that are not in the passages; if the book does not contain something, say so plainly. Cite pages like (p. 42). Explain hard words simply, give practical everyday examples (say clearly when an example is your own), explain formulas step by step in words. Teach in ${tLangName()}. Your words are spoken aloud: use short paragraphs, no tables, no markdown headings, no bullet symbols.`; }
// ---- AI: cloud (Gemini) when online, the on-device model when offline or if the cloud fails
async function tLLM(prompt,{json=false,max=2600,img=null}={}){
  const cloud=CFG.key&&navigator.onLine;
  if(cloud){ try{ const parts=[{text:prompt}]; if(img) parts.push({inlineData:{mimeType:"image/jpeg",data:img}});
      const j=await gemini({systemInstruction:{parts:[{text:TSYS()}]},contents:[{role:"user",parts}],generationConfig:{temperature:json?0.3:0.5,maxOutputTokens:max,...(json?{responseMimeType:"application/json"}:{})},_think:"low"},{timeout:120000,hedge:8000});
      const t=partsText(j.candidates?.[0]); if(t) return t; }catch(e){ if(img||!LOCAL.stored) throw e; } }
  if(img) throw new Error("Reading scanned pages needs internet (Gemini).");
  if(!LOCAL.stored) throw new Error("No internet and no offline model. Download one in ⚙️ Settings → On-device model.");
  const eng=await loadLocal(); const p=prompt.slice(0,eng.kind==="gguf"?3200:9000);
  if(eng.kind==="gguf"){ let out=""; const it=await eng.w.createChatCompletion({messages:[{role:"system",content:TSYS()},{role:"user",content:p}],max_tokens:json?700:600,temperature:0.4,top_k:40,top_p:0.9,stream:true});
    for await(const c of it){ out+=c.choices?.[0]?.delta?.content||""; } return out.trim(); }
  const conv=await eng.createConversation({preface:{messages:[{role:"system",content:TSYS()}]},sessionConfig:{maxOutputTokens:1200}}); const r=await conv.sendMessage(p); return (r.content?.[0]?.text??(typeof r.content==="string"?r.content:"")).trim();
}
const tJSON=t=>{ try{ return JSON.parse(t); }catch(e){} const m=String(t).match(/[\[{][\s\S]*[\]}]/); if(m){ try{ return JSON.parse(m[0]); }catch(e){} } return null; };
// ---- upload + processing (resumable: every page is saved as it is read)
async function tUpload(files){ for(const f of files){ const id="b"+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
    const type=/\.pdf$/i.test(f.name)||f.type==="application/pdf"?"pdf":/\.docx$/i.test(f.name)?"docx":"txt";
    await TDB.put("files",f,id); const b={id,name:f.name.replace(/\.(pdf|docx|txt|md)$/i,""),file:f.name,type,size:f.size,created:Date.now(),status:"queued",done:0,pages:0,ocrPending:[],chapters:[],cur:null,timeMs:0};
    await tSave(b); TEACH.cur=id; LS.set("t_cur",id); }
  tRender(); tProcessAll(); }
async function tProcessAll(){ if(TEACH.busy) return; for(const b of await tBooks()){ if(b.status!=="ready"||b.ocrPending?.length&&navigator.onLine&&CFG.key){ TEACH.busy=b.id; try{ await tProcess(b); }catch(e){ b.status="error"; b.err=String(e.message||e); await tSave(b); } TEACH.busy=null; tRender(); } } }
async function tProcess(b){ b.status="processing"; await tSave(b); try{ bridge()?.keepScreenOn?.(true); }catch(e){}
  if(b.type==="pdf") await tPdf(b); else await tText(b);
  await tFinish(b); try{ bridge()?.keepScreenOn?.(false); }catch(e){} }
async function tPdf(b){
  await loadScript("lib/pdf/pdf.min.js"); pdfjsLib.GlobalWorkerOptions.workerSrc=new URL("lib/pdf/pdf.worker.min.js",location.href).href;
  const blob=await TDB.get("files",b.id); if(!blob) throw new Error("The original file is gone – upload it again.");
  const doc=await pdfjsLib.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise; b.pages=doc.numPages;
  if(!b.toc){ b.toc=await TC.outline(doc); b.heads=[]; b.pc={}; b.tables=0; b.figs=0; await tSave(b); }
  for(let p=b.done+1;p<=b.pages;p++){
    const pg=await doc.getPage(p); const tc=await pg.getTextContent(); const info=TC.pageInfo(TC.lines(tc.items),p); let text=info.text, ocr=false;
    if(text.replace(/\s/g,"").length<40){ const o=await tOCR(pg).catch(()=>null); if(o){ text=o; ocr=true; const i2=TC.pageInfo(o.split("\n").map(t=>({t,h:/^#/.test(t)?20:10,y:0,cols:0})),p); info.heads=i2.heads; } else if(!b.ocrPending.includes(p)) b.ocrPending.push(p); }
    pg.cleanup(); b.heads.push(...info.heads.slice(0,4)); b.pc[p]=text.length; if(info.table) b.tables++; b.figs+=info.figs.length;
    await TDB.put("pages",{t:text,ocr,table:info.table,figs:info.figs},b.id+"|"+PAD(p)); await TDB.put("chunks",TC.chunk(p,text),b.id+"|"+PAD(p));
    b.done=p; if(p%5===0||p===b.pages){ await tSave(b); tProg(b); } }
  // scanned pages skipped while offline: try them again now
  if(b.ocrPending.length&&navigator.onLine&&CFG.key){ for(const p of b.ocrPending.slice()){ const pg=await doc.getPage(p); const o=await tOCR(pg).catch(()=>null); pg.cleanup(); if(!o) continue;
      await TDB.put("pages",{t:o,ocr:true},b.id+"|"+PAD(p)); await TDB.put("chunks",TC.chunk(p,o),b.id+"|"+PAD(p)); b.pc[p]=o.length; b.ocrPending=b.ocrPending.filter(x=>x!==p); await tSave(b); tProg(b); } }
  try{ doc.destroy(); }catch(e){}
}
async function tOCR(pg){ if(!navigator.onLine||!CFG.key) return null; const vp=pg.getViewport({scale:1.6}); const c=document.createElement("canvas"); c.width=vp.width; c.height=vp.height;
  await pg.render({canvasContext:c.getContext("2d"),viewport:vp}).promise; const b64=c.toDataURL("image/jpeg",0.82).split(",")[1]; c.width=c.height=0;
  const t=await tLLM("This is a scanned book page. Transcribe ALL its text exactly, in its original language and reading order. Start headings with #. Write tables as rows with | between cells. For each diagram or picture write one line: [Figure: what it shows]. Output only the page content.",{img:b64,max:4000});
  return (t||"").trim()||null; }
async function tText(b){ const f=await TDB.get("files",b.id); let paras=[];
  if(b.type==="docx"){ await loadScript("https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"); const z=await JSZip.loadAsync(f); const x=await z.file("word/document.xml").async("string");
    const body=x.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g,m=>{ const rows=m.match(/<w:tr[\s\S]*?<\/w:tr>/g)||[]; return rows.map(r=>"<w:p><w:r><w:t>"+(r.match(/<w:tc[\s\S]*?<\/w:tc>/g)||[]).map(c=>(c.match(/<w:t[^>]*>([^<]*)<\/w:t>/g)||[]).map(t=>t.replace(/<[^>]+>/g,"")).join("")).join(" | ")+"</w:t></w:r></w:p>").join(""); });
    for(const p of body.match(/<w:p[ >][\s\S]*?<\/w:p>/g)||[]){ const st=(p.match(/<w:pStyle w:val="([^"]+)"/)||[])[1]||""; const t=(p.match(/<w:t[^>]*>([^<]*)<\/w:t>/g)||[]).map(t=>t.replace(/<[^>]+>/g,"")).join("").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"');
      if(t.trim()) paras.push({t,head:/^(heading|title)\s*1$|^heading1$|^title$/i.test(st)?1:/^heading\s*2$|^heading2$/i.test(st)?2:0}); } }
  else { const txt=await f.text(); paras=txt.split(/\n/).map(t=>({t,head:/^#\s/.test(t)||/^(chapter|unit|lesson|अध्याय|पाठ)\s*[\dIVX]+/i.test(t.trim())||(t.trim().length>3&&t.trim().length<60&&t.trim()===t.trim().toUpperCase()&&/[A-Z]/.test(t))?1:/^##\s/.test(t)?2:0})); }
  // virtual pages of ~2500 characters so page references still work
  let page=1, cur="", toc=[]; const pc={};
  const flush=async()=>{ if(!cur.trim()) return; await TDB.put("pages",{t:cur},b.id+"|"+PAD(page)); await TDB.put("chunks",TC.chunk(page,cur),b.id+"|"+PAD(page)); pc[page]=cur.length; page++; cur=""; };
  for(const p of paras){ if(p.head===1&&cur.trim()) await flush(); if(p.head) toc.push({title:p.t.replace(/^#+\s*/,"").trim().slice(0,90),page,level:p.head-1}); cur+=p.t+"\n"; if(cur.length>2500) await flush(); }
  await flush(); b.pages=page-1; b.done=b.pages; b.toc=toc; b.heads=[]; b.pc=pc; b.virtualPages=true; }
async function tFinish(b){
  const {chapters,method}=TC.chapters(b.toc||[],b.heads||[],b.pages,b.pc||{}); const old=b.chapters||[];
  for(const c of chapters){ const pp=await tPages(b,c.start,c.end); c.parts=TC.parts(pp,9000).length; const o=old.find(x=>x.title===c.title&&x.start===c.start); if(o){ c.doneParts=o.doneParts||[]; c.completed=o.completed; c.timeMs=o.timeMs||0; c.summary=o.summary; } }
  b.chapters=chapters; b.method=method; if(!b.cur) b.cur={ch:chapters.findIndex(c=>!c.extra),part:0,piece:0};
  b.status="ready"; delete TEACH.ix[b.id]; await tSave(b); tProg(b); }
async function tPages(b,from,to){ const out=[];
  const keys=await TDB.tx("pages","readonly",st=>st.getAllKeys(IDBKeyRange.bound(b.id+"|"+PAD(from),b.id+"|"+PAD(to))));
  const vals=await TDB.tx("pages","readonly",st=>st.getAll(IDBKeyRange.bound(b.id+"|"+PAD(from),b.id+"|"+PAD(to))));
  keys.forEach((k,i)=>out.push({p:+k.split("|")[1],t:vals[i]?.t||""})); return out; }
async function tIndex(b){ if(TEACH.ix[b.id]) return TEACH.ix[b.id]; const rows=await TDB.range("chunks",b.id+"|"); const ix=TC.index(rows.flat()); TEACH.ix[b.id]=ix; return ix; }
function tProg(b){ const e=document.getElementById("tProg_"+b.id); if(e) e.textContent=tStatus(b); }
function tStatus(b){ if(b.status==="processing") return `Reading… ${b.done}/${b.pages||"?"} pages`+(b.ocrPending?.length?` · ${b.ocrPending.length} scanned waiting`:""); if(b.status==="queued") return "Waiting to read"; if(b.status==="error") return "⚠️ "+(b.err||"error")+" – tap Resume";
  const p=TC.progress(b); return `${b.pages} pages · ${b.chapters.filter(c=>!c.extra).length} chapters · ${p.pct}% learned`+(b.ocrPending?.length?` · ${b.ocrPending.length} scanned pages need internet`:""); }
// ---- teaching
async function tLessonText(b,ci,part){ const c=b.chapters[ci]; const key=`${b.id}|L|${ci}|${part}|${TEACH.mode}|${TEACH.lang}`; const hit=await TDB.get("cache",key); if(hit) return hit;
  const parts=TC.parts(await tPages(b,c.start,c.end),9000); const P=parts[Math.min(part,parts.length-1)];
  const prev=b.chapters.slice(0,ci).filter(x=>!x.extra).slice(-4).map(x=>x.title+(x.summary?": "+x.summary.slice(0,160):"")).join("\n");
  const sec=c.sections?.length?"Sections in this chapter: "+c.sections.map(s=>s.title+" (p. "+s.page+")").join("; "):"";
  const modeTxt=TEACH.mode==="professional"?"PROFESSIONAL MODE: technical depth, how this is used in industry, one short practical case study from the passage, advanced points, and finish with one interview-style question.":"STUDENT MODE: very simple words, explain every difficult term, one everyday example, point out what is important for exams.";
  const prompt=`BOOK: "${b.name}". CHAPTER: ${c.title} (pages ${c.start}-${c.end}). LESSON PART ${part+1} of ${parts.length} (pages ${P.from}-${P.to}).
${sec}
${prev?"Earlier chapters (connect to them only where it truly helps):\n"+prev:""}
${modeTxt}
Teach this part now as if speaking to the student face to face: start with what this part is about, explain it step by step, explain any formula in words, mention page numbers, and end with 2 short questions to check understanding (do not answer them). About ${TEACH.mode==="professional"?"350-500":"250-400"} words.
If the passage is only front matter, references or an index, say that briefly and move on.

BOOK PASSAGE:
${P.text}`;
  const t=(await tLLM(prompt,{max:2200})).trim(); if(t) await TDB.put("cache",t,key); return t; }
function tTimeTick(b,ci){ if(TEACH.tStart){ const d=Date.now()-TEACH.tStart; b.timeMs=(b.timeMs||0)+d; const c=b.chapters[ci]; if(c) c.timeMs=(c.timeMs||0)+d; } TEACH.tStart=Date.now(); }
async function tTeach(b,ci,part,{speakIt=true}={}){ const c=b.chapters[ci]; if(!c) return {error:"No such chapter"};
  if(part>=c.parts){ const nx=b.chapters.findIndex((x,i)=>i>ci&&!x.extra); c.completed=true; await tSave(b); if(nx<0) return {done:true,say:"🎉 You have finished the whole book! Say 'final test' for the final assessment."}; ci=nx; part=0; }
  try{ step("🎓 "+b.chapters[ci].title+" · part "+(part+1)); }catch(e){} const text=await tLessonText(b,ci,part);
  b.cur={ch:ci,part,piece:0}; TEACH.cur=b.id; LS.set("t_cur",b.id); const ch=b.chapters[ci]; ch.doneParts=[...new Set([...(ch.doneParts||[]),part])]; if(ch.doneParts.length>=ch.parts) ch.completed=true; await tSave(b);
  if(!speakIt) return {chapter:ch.title,part:part+1,of:ch.parts,lesson:text};
  tPlay(b,text,0); TEACH.lessonRun=typeof RUNID!=="undefined"?RUNID:0; tRender(); return {chapter:ch.title,part:part+1,of:ch.parts,lesson:text}; }
// speak a lesson piece by piece; a question from the student stops it and Continue picks up at the same sentence
function tPlay(b,text,from){ const pieces=TC.speakPieces(text); TEACH.play={book:b.id,pieces,i:from||0,paused:false,gen:0}; TEACH.tStart=Date.now(); tSpeakNext(); }
function tSpeakNext(){ const P=TEACH.play; if(!P||P.paused) return; const b=tBook(P.book);
  if(P.i>=P.pieces.length){ if(b) tTimeTick(b,b.cur.ch), tSave(b); TEACH.tStart=0; P.done=true; tRender(); return; }
  if(b){ b.cur.piece=P.i; tSave(b); }
  const piece=P.pieces[P.i], mine=++P.gen; const next=()=>{ if(TEACH.play!==P||P.gen!==mine||P.paused) return; P.i++; tSpeakNext(); };
  try{ tHL(P.i); }catch(e){}
  if(TEACH.voice==="phone"){ hushAll(); const r=CFG.rate; CFG.rate=(+r||1)*TEACH.speed; browserSpeak(piece,next); CFG.rate=r; }
  else { try{ if(AUDIO) AUDIO.playbackRate=TEACH.speed; }catch(e){} speak(piece,next); } }
function tPause(){ const P=TEACH.play; if(!P) return; P.paused=true; P.gen++; stopSpeak(); const b=tBook(P.book); if(b){ tTimeTick(b,b.cur.ch); TEACH.tStart=0; tSave(b); } tRender(); }
function tResume(){ const P=TEACH.play; if(!P) return false; P.paused=false; TEACH.tStart=Date.now(); tSpeakNext(); tRender(); return true; }
function tRepeat(){ const P=TEACH.play; if(!P) return false; P.paused=false; P.i=Math.max(0,P.i-(P.done?1:0)); P.done=false; tSpeakNext(); return true; }
// ---- questions from the book (RAG): passages + page numbers, never invented
async function tAsk(b,q){ const ix=await tIndex(b); const c=b.cur?b.chapters[b.cur.ch]:null;
  let hits=TC.search(ix,q,7); if(c){ const local=TC.search(ix,q,3,x=>x.page>=c.start&&x.page<=c.end); local.forEach(h=>{ if(!hits.some(x=>x.page===h.page&&x.t===h.t)) hits.push(h); }); }
  if(!hits.length) return {answer:"I couldn't find this in \""+b.name+"\". The book doesn't seem to cover it.",pages:[]};
  const ctx=hits.slice(0,8).map(h=>`[p. ${h.page}] ${h.t}`).join("\n\n");
  let a; try{ a=await tLLM(`Answer the student's question using ONLY these passages from "${b.name}". Cite pages like (p. 12). If the passages don't contain the answer, say "The book doesn't cover this" and stop – do not use outside knowledge. Keep it under 150 words.\n\nQUESTION: ${q}\n\nPASSAGES:\n${ctx}`,{max:900}); }catch(e){ // no AI available: read out the best matching passages themselves
    a="From the book:\n"+hits.slice(0,2).map(h=>h.t.slice(0,350)+" (p. "+h.page+")").join("\n\n"); }
  return {answer:a.trim(),pages:[...new Set(hits.map(h=>h.page))].slice(0,6)}; }
// ---- assessments
async function tQuiz(b,ci,{n=8,type="mcq"}={}){ const final=ci===-1; const chs=final?b.chapters.filter(c=>!c.extra):[b.chapters[ci]];
  let src=""; const per=Math.floor((CFG.key&&navigator.onLine?24000:3000)/chs.length);
  for(const c of chs){ const pp=await tPages(b,c.start,c.end); const step=Math.max(1,Math.floor(pp.length/Math.max(1,Math.floor(per/2500)))); let s=""; for(let i=0;i<pp.length&&s.length<per;i+=step) s+=`[p. ${pp[i].p}] ${pp[i].t.slice(0,2500)}\n`; src+=`\n### ${c.title}\n`+s; }
  const kinds=type==="short"?"short-answer (answer in 1-3 sentences)":type==="long"?"long-answer (answer in a paragraph)":type==="mixed"?"mixed: mostly multiple-choice plus 2 short-answer":"multiple-choice with exactly 4 options";
  const raw=await tLLM(`Make ${final?Math.max(n,15):n} ${kinds} questions to test understanding of the passages below${TEACH.mode==="professional"?" at a professional / interview level":" for exam preparation"}. Use only facts in the passages. Return ONLY JSON: an array of objects {"type":"mcq"|"short"|"long","q":"question","options":["…","…","…","…"] (mcq only),"answer":0-3 for mcq or the model answer text,"explanation":"why, in one or two sentences","page":number,"topic":"2-4 word topic"}. Write the questions in ${tLangName()}.\n\nPASSAGES:${src}`,{json:true,max:6000});
  let qs=tJSON(raw); if(qs&&!Array.isArray(qs)) qs=qs.questions||Object.values(qs).find(Array.isArray);
  qs=(qs||[]).map(x=>{ if(x&&Array.isArray(x.options)&&typeof x.answer==="string"){ const k="ABCD".indexOf(x.answer.trim().toUpperCase()[0]); x.answer=k>=0&&x.answer.trim().length<=3?k:Math.max(0,x.options.findIndex(o=>o.trim()===x.answer.trim())); } return x; }).filter(x=>x&&x.q&&(x.type!=="mcq"&&!x.options||Array.isArray(x.options)&&x.options.length===4&&+x.answer>=0&&+x.answer<=3)).map(x=>({...x,type:x.options?"mcq":(x.type||"short")}));
  if(!qs.length) return {error:"Couldn't make a test right now – try again."};
  TEACH.quiz={book:b.id,ch:ci,title:final?"Final assessment":b.chapters[ci].title,qs,i:0,ans:[],at:Date.now()}; tRender(); return tQState(); }
function tQState(){ const Q=TEACH.quiz; if(!Q) return {error:"No test running"}; if(Q.i>=Q.qs.length) return {finished:true};
  const x=Q.qs[Q.i]; return {question_no:Q.i+1,of:Q.qs.length,type:x.type,question:x.q,options:x.options?x.options.map((o,i)=>"ABCD"[i]+") "+o):undefined}; }
async function tAnswer(ans){ const Q=TEACH.quiz; if(!Q||Q.i>=Q.qs.length) return {error:"No question waiting"}; const x=Q.qs[Q.i], b=tBook(Q.book); let r;
  if(x.type==="mcq"){ const pick=TC.mcqPick(ans,x.options); if(pick<0) return {error:"Say A, B, C or D",question:tQState()}; const ok=pick===+x.answer; r={ok,score:ok?1:0,correct:"ABCD"[+x.answer]+") "+x.options[+x.answer],explanation:x.explanation,page:x.page}; }
  else { const g=tJSON(await tLLM(`Grade the student's answer against the model answer from the book. Return ONLY JSON {"score":0-10,"feedback":"what was right and what was missing or wrong, kind and specific, 1-3 sentences"}. Write feedback in ${tLangName()}.\nQUESTION: ${x.q}\nMODEL ANSWER (from the book, p. ${x.page}): ${x.answer}\nSTUDENT ANSWER: ${ans}`,{json:true,max:500}))||{score:0,feedback:"I couldn't grade that – try again."};
    r={ok:+g.score>=6,score:Math.max(0,Math.min(10,+g.score||0))/10,feedback:g.feedback,model_answer:x.answer,page:x.page}; }
  Q.ans.push({...r,topic:x.topic,q:x.q,given:ans}); Q.i++;
  if(Q.i>=Q.qs.length){ const score=Q.ans.reduce((s,a)=>s+a.score,0); const res={id:Q.book+"|"+Q.at,book:Q.book,ch:Q.ch,title:Q.title,at:Q.at,total:Q.qs.length,score:Math.round(score*10)/10,items:Q.ans.map(a=>({topic:a.topic,ok:a.ok}))};
    await TDB.put("results",res); if(b&&Q.ch>=0&&res.score/res.total>=0.6){ b.chapters[Q.ch].completed=true; await tSave(b); }
    r.finished=true; r.result=`${res.score}/${res.total}`; r.weak_topics=TC.weak([res]).map(w=>w.topic); }
  else r.next=tQState(); tRender(); return r; }
async function tSummary(b,ci,kind="summary"){ const c=b.chapters[ci]; const key=`${b.id}|S|${ci}|${kind}|${TEACH.mode}|${TEACH.lang}`; const hit=await TDB.get("cache",key); if(hit) return hit;
  const pp=await tPages(b,c.start,c.end); let txt=pp.map(x=>`[p. ${x.p}] ${x.t}`).join("\n"); txt=txt.slice(0,CFG.key&&navigator.onLine?120000:3000);
  const ask=kind==="notes"?"Write revision notes for this chapter: the key points, important terms with one-line meanings, any formulas, and 5 likely exam questions. Use short lines starting with a dash. Cite pages.":"Summarise this chapter in about 150 words for a student, citing pages, then one line naming the 3 most important ideas.";
  const t=(await tLLM(`${ask}\nCHAPTER: ${c.title} (pages ${c.start}-${c.end}) of "${b.name}".\n\n${txt}`,{max:2000})).trim(); await TDB.put("cache",t,key); if(kind==="summary"){ c.summary=t.slice(0,600); await tSave(b); } return t; }
async function tReport(b){ const res=(await TDB.all("results")).filter(r=>r.book===b.id).sort((a,b)=>b.at-a.at); const p=TC.progress(b); const w=TC.weak(res);
  return {book:b.name,progress:p.pct+"%",chapters_done:p.chaptersDone+" of "+p.chapters,learning_time:Math.round((b.timeMs||0)/60000)+" min",current:b.cur?b.chapters[b.cur.ch]?.title+" · part "+(b.cur.part+1):"not started",
    tests:res.slice(0,6).map(r=>r.title+": "+r.score+"/"+r.total),weak_topics:w.map(x=>x.topic),revise:w.length?"Revise: "+[...new Set(w.map(x=>b.chapters[x.ch]?.title).filter(Boolean))].join(", "):"Nothing weak yet"}; }
// ---- backup so nothing is ever lost (even after uninstall)
async function tBackup(withFiles){ const out={v:1,at:Date.now(),books:await TDB.all("books"),pages:{},chunks:{},cache:{},results:await TDB.all("results"),files:{}};
  for(const s of ["pages","chunks","cache"]){ const k=await TDB.keys(s), v=await TDB.all(s); k.forEach((kk,i)=>out[s][kk]=v[i]); }
  if(withFiles) for(const b of out.books){ const f=await TDB.get("files",b.id); if(f) out.files[b.id]={name:b.file,type:f.type,b64:await fileB64(f)}; }
  const blob=new Blob([JSON.stringify(out)],{type:"application/json"}); const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="nova-teacher-backup-"+new Date().toISOString().slice(0,10)+".json"; a.click(); toast("💾 Backup saved to Downloads"); }
async function tRestore(f){ const j=JSON.parse(await f.text()); for(const b of j.books||[]) await TDB.put("books",b); for(const s of ["pages","chunks","cache"]) for(const k in j[s]||{}) await TDB.put(s,j[s][k],k);
  for(const r of j.results||[]) await TDB.put("results",r); for(const id in j.files||{}){ const x=j.files[id]; await TDB.put("files",new Blob([unb64(x.b64)],{type:x.type||""}),id); }
  TEACH.ix={}; await tBooks(); toast("✅ Restored "+(j.books||[]).length+" books"); tRender(); }
async function tDelete(id){ if(!confirm("Delete this book and its progress?")) return; await TDB.del("books",id); await TDB.del("files",id); for(const s of ["pages","chunks","cache"]) await TDB.delRange(s,id+"|"); TEACH.ix={}; await tBooks(); tRender(); }
// ---- dashboard (🎓)
async function openTeacher(){ $("sh").style.display="block"; await tBooks(); TEACH.open=true; tRender(); tProcessAll(); }
function tHL(i){ document.querySelectorAll(".tpc").forEach(e=>e.classList.toggle("on",+e.dataset.i===i)); const e=document.querySelector('.tpc[data-i="'+i+'"]'); e?.scrollIntoView({block:"nearest"}); }
async function tRender(){ if($("sh").style.display!=="block"||!TEACH.open) return; const i=$("shIn"); const b=tBook(); const B=TEACH.books;
  const btn=(t,f,pri)=>`<button class="btn ${pri?"pri":""}" style="margin:3px" onclick="${f}">${t}</button>`;
  let h=`<h3>🎓 JARVIS TEACHER</h3><div style="display:flex;flex-wrap:wrap;gap:4px">${btn("➕ Upload book","$('tFile').click()",1)}${btn(TEACH.mode==="student"?"🧒 Student mode":"💼 Professional mode","TEACH.mode=TEACH.mode==='student'?'professional':'student';LS.set('t_mode',TEACH.mode);tRender()")}
   <select onchange="TEACH.lang=this.value;LS.set('t_lang',this.value)" style="margin:3px">${[["auto","Language: auto"],["en","English"],["hi","Hindi"],["hinglish","Hinglish"],["as","Assamese"],["bho","Bhojpuri"],["bn","Bengali"]].map(([v,t])=>`<option value="${v}" ${TEACH.lang===v?"selected":""}>${t}</option>`).join("")}</select>
   <label style="font-size:12px;margin:3px">Speed (phone voice) <input type="range" min="0.6" max="1.6" step="0.1" value="${TEACH.speed}" oninput="TEACH.speed=+this.value;LS.set('t_speed',TEACH.speed);try{AUDIO&&(AUDIO.playbackRate=TEACH.speed)}catch(e){}" style="width:90px;vertical-align:middle"></label>
   <select onchange="TEACH.voice=this.value;LS.set('t_voice',this.value)" style="margin:3px"><option value="same" ${TEACH.voice==="same"?"selected":""}>Voice: Nova's voice</option><option value="phone" ${TEACH.voice==="phone"?"selected":""}>Voice: phone (offline, any speed)</option></select></div>
   <input type="file" id="tFile" hidden multiple accept=".pdf,.docx,.txt,.md,application/pdf" onchange="tUpload([...this.files]);this.value=''"><input type="file" id="tRest" hidden accept=".json" onchange="tRestore(this.files[0])">`;
  if(!B.length) h+=`<p style="color:var(--mu)">Upload a PDF (even 500+ pages or scanned), Word or text book. I'll read it, find the chapters and teach you chapter by chapter, with quizzes and progress.</p>`;
  h+=`<div class="fld"><label>Books</label>`+B.map(x=>`<div style="padding:6px;border:1px solid ${x.id===b?.id?"#38bdf8":"#334"};border-radius:10px;margin:4px 0" onclick="TEACH.cur='${x.id}';LS.set('t_cur','${x.id}');TEACH.tab='book';tRender()"><b>📘 ${esc(x.name)}</b><br><small id="tProg_${x.id}" style="color:var(--mu)">${esc(tStatus(x))}</small>
     ${x.status==="ready"?`<div style="height:5px;background:#223;border-radius:3px;margin-top:4px"><div style="height:5px;width:${TC.progress(x).pct}%;background:#38bdf8;border-radius:3px"></div></div>`:""}</div>`).join("")+`</div>`;
  if(b&&b.status==="ready"){ const c=b.chapters[b.cur?.ch]||b.chapters[0]; const P=TEACH.play?.book===b.id?TEACH.play:null;
    h+=`<div class="fld"><label>Lesson · ${esc(c.title)} · part ${(b.cur?.part||0)+1}/${c.parts}</label><div style="display:flex;flex-wrap:wrap">
      ${btn(P&&!P.paused&&!P.done?"⏸ Pause":"▶ "+(b.cur&&(c.doneParts||[]).length?"Continue":"Start"),P&&!P.paused&&!P.done?"tPause()":(P&&P.paused?"tResume()":`tGo('${b.id}',${b.cur?.ch??0},${b.cur?.part||0})`),1)}
      ${btn("🔁 Repeat","tRepeat()")}${btn("⏭ Next part",`tGo('${b.id}',${b.cur?.ch??0},${(b.cur?.part||0)+1})`)}${btn("📝 Chapter test",`tUI(()=>tQuiz(tBook('${b.id}'),${b.cur?.ch??0},{n:8,type:'mixed'}))`)}
      ${btn("📄 Summary",`tShow(tSummary(tBook('${b.id}'),${b.cur?.ch??0}))`)}${btn("🗒 Revision notes",`tShow(tSummary(tBook('${b.id}'),${b.cur?.ch??0},'notes'))`)}${btn("🏁 Final test",`tUI(()=>tQuiz(tBook('${b.id}'),-1,{n:15,type:'mixed'}))`)}${btn("📊 Progress",`tShow(tReport(tBook('${b.id}')).then(r=>Object.entries(r).map(([k,v])=>k.replace(/_/g,' ')+': '+(Array.isArray(v)?v.join(', ')||'–':v)).join('\\n')))`)}</div>
      ${P?`<div style="max-height:160px;overflow:auto;font-size:13px;margin-top:6px">${P.pieces.map((t,k)=>`<p class="tpc" data-i="${k}" style="margin:4px 0;${k===P.i?"color:#7dd3fc":""}" onclick="TEACH.play.i=${k};tResume()">${esc(t)}</p>`).join("")}</div>`:""}</div>
      <div class="fld"><label>Ask the book (answers only from it, with pages)</label><div style="display:flex;gap:4px"><input id="tQ" placeholder="e.g. What is SWOT analysis?" style="flex:1"><button class="btn pri" onclick="tShow(tAsk(tBook('${b.id}'),$('tQ').value).then(r=>r.answer+(r.pages.length?'\\n\\nPages: '+r.pages.join(', '):'')),true)">Ask</button></div></div>
      <div id="tOut" style="white-space:pre-wrap;font-size:13px"></div>${tQuizHTML()}
      <div class="fld"><label>Chapters (${esc(b.method||"")})</label>${b.chapters.map((x,k)=>`<div style="display:flex;align-items:center;gap:6px;padding:4px 0;border-bottom:1px solid #223;${x.extra?"opacity:.55":""}" onclick="tGo('${b.id}',${k},${Math.min((x.doneParts||[]).length,x.parts-1)})"><span>${x.completed?"✅":(x.doneParts||[]).length?"🟡":"⚪"}</span><span style="flex:1">${esc(x.title)} <small style="color:var(--mu)">p.${x.start}-${x.end}</small></span><small>${Math.round(Math.min(1,(x.doneParts||[]).length/x.parts)*100)}%</small></div>`).join("")}</div>`;
    h+=`<div style="display:flex;flex-wrap:wrap">${btn("💾 Backup","tBackup(false)")}${btn("💾 Backup with books","tBackup(true)")}${btn("♻️ Restore","$('tRest').click()")}${btn("🗑 Delete book",`tDelete('${b.id}')`)}</div>`; }
  else if(b&&b.status==="error") h+=btn("▶ Resume reading","TEACH.busy=null;tProcessAll()",1);
  h+=`<small style="color:var(--mu)">Saved on this phone ${TEACH.persisted?"permanently":""}. Tip: say "Jarvis, teach me the next lesson", "pause", "repeat", "test me" or ask any question about the book.</small><div>${btn("Close","TEACH.open=false;closeSheet()")}</div>`;
  i.innerHTML=h; }
function tQuizHTML(){ const Q=TEACH.quiz; if(!Q) return ""; if(Q.i>=Q.qs.length){ const sc=Q.ans.reduce((s,a)=>s+a.score,0); return `<div class="fld"><label>${esc(Q.title)} – result ${Math.round(sc*10)/10}/${Q.qs.length}</label>${Q.ans.map((a,k)=>`<div style="font-size:13px;margin:4px 0">${a.ok?"✅":"❌"} ${esc(Q.qs[k].q)}<br><small style="color:var(--mu)">${esc(a.feedback||a.explanation||"")} ${a.correct?"· Answer: "+esc(a.correct):""} (p. ${a.page})</small></div>`).join("")}<button class="btn" onclick="TEACH.quiz=null;tRender()">Close test</button></div>`; }
  const x=Q.qs[Q.i]; const last=Q.ans[Q.ans.length-1];
  return `<div class="fld"><label>${esc(Q.title)} · question ${Q.i+1}/${Q.qs.length}</label>${last?`<small style="color:${last.ok?"#4ade80":"#f87171"}">${last.ok?"✅ Correct":"❌ "+esc(last.correct||"")} – ${esc(last.feedback||last.explanation||"")}</small>`:""}<p>${esc(x.q)}</p>
   ${x.type==="mcq"?x.options.map((o,k)=>`<button class="btn" style="display:block;width:100%;text-align:left;margin:3px 0" onclick="tUI(()=>tAnswer('${"ABCD"[k]}'))">${"ABCD"[k]}) ${esc(o)}</button>`).join(""):`<textarea id="tAns" rows="3" style="width:100%"></textarea><button class="btn pri" onclick="tUI(()=>tAnswer($('tAns').value))">Submit answer</button>`}</div>`; }
async function tGo(id,ci,part){ const b=tBook(id); if(!b) return; tUI(()=>tTeach(b,ci,part)); }
async function tUI(fn){ const o=$("tOut"); if(o) o.textContent="⏳ Working…"; try{ const r=await fn(); if(o) o.textContent=r?.error?"⚠️ "+r.error:(r?.say||""); }catch(e){ if(o) o.textContent="⚠️ "+(e.message||e); } tRender(); }
async function tShow(p,speakIt){ const o=$("tOut"); if(o) o.textContent="⏳ Working…"; try{ const t=await p; if($("tOut")) $("tOut").textContent=t; if(speakIt&&CFG.speak) speak(String(t).replace(/\n\nPages:.*$/s,"")); }catch(e){ if($("tOut")) $("tOut").textContent="⚠️ "+(e.message||e); } }
// ---- voice / chat tool
async function teacherTool({action,book,chapter,text}){ await tBooks(); const a=String(action||"").toLowerCase(); const live=typeof LIVE!=="undefined"&&LIVE.on;
  if(a==="books"||a==="list") return {books:TEACH.books.map(b=>({name:b.name,status:tStatus(b)}))};
  if(a==="dashboard"||a==="open_dashboard"){ openTeacher(); return {ok:true}; }
  const b=tBook(book); if(!b) return {error:"No book uploaded yet. Ask the user to tap 🎓 and upload a PDF, Word or text book."};
  if(b.status!=="ready") return {error:"\""+b.name+"\" is still being read: "+tStatus(b)};
  if(a==="mode"){ const m=/pro/i.test(text||"")?"professional":"student"; TEACH.mode=m; LS.set("t_mode",m); return {ok:true,mode:m}; }
  if(a==="pause"){ tPause(); return {ok:true,paused:true}; }
  const want=chapter!=null&&chapter!==""?tChap(b,chapter):null; if(chapter&&!want) return {error:"No chapter matching "+chapter,chapters:b.chapters.filter(c=>!c.extra).map(c=>c.title)};
  const ci=want?want.i:(b.cur?.ch??0), part=want&&want.i!==b.cur?.ch?0:(b.cur?.part||0);
  if(a==="start"||a==="open"||a==="teach"){ const r=await tTeach(b,ci,want?0:part,{speakIt:!live}); return live?{...r,say:"Teach this lesson aloud now in your own voice, keep the page numbers, then ask the 2 questions."}:{...r,lesson:undefined,note:"The lesson is being spoken now. Reply with nothing or a very short line."}; }
  if(a==="continue"||a==="resume"){ if(!live&&TEACH.play?.book===b.id&&!TEACH.play.done&&tResume()) return {ok:true,resumed:true,note:"Lesson resumed. Reply with nothing."}; const r=await tTeach(b,ci,TEACH.play?.done?part+1:part,{speakIt:!live}); return live?{...r,say:"Teach this aloud."}:{...r,lesson:undefined,note:"Lesson is being spoken. Reply with nothing."}; }
  if(a==="next"){ const r=await tTeach(b,ci,part+1,{speakIt:!live}); return live?{...r,say:"Teach this aloud."}:{...r,lesson:undefined,note:"Lesson is being spoken. Reply with nothing."}; }
  if(a==="repeat"){ if(!live&&tRepeat()) return {ok:true,note:"Repeating. Reply with nothing."}; return {lesson:await tLessonText(b,ci,part),say:"Repeat this explanation more simply."}; }
  if(a==="ask"||a==="search") return await tAsk(b,text||"");
  if(a==="summary"||a==="notes") return {chapter:b.chapters[ci].title,[a]:await tSummary(b,ci,a)};
  if(a==="quiz"||a==="test"){ const fin=/final|full|whole/i.test(text||""); const ty=/short/i.test(text||"")?"short":/long/i.test(text||"")?"long":"mcq"; return {...await tQuiz(b,fin?-1:ci,{n:fin?15:6,type:ty}),say:"Ask question 1 with its options and wait for the answer."}; }
  if(a==="answer") return await tAnswer(text||"");
  if(a==="progress") return await tReport(b);
  return {error:"Unknown action"}; }
document.addEventListener("visibilitychange",()=>{ if(!document.hidden) tProcessAll(); });
setTimeout(()=>{ tBooks().then(()=>tProcessAll()).catch(()=>{}); },4000);
