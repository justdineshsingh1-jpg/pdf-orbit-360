/* ================= JARVIS AI TEACHER: books -> courses, taught chapter by chapter ================= */
const TDB={db:null,
  async open(){ if(this.db) return this.db; this.db=await new Promise((res,rej)=>{ const r=indexedDB.open("nova-teacher",2);
      // v1 → v2 only ADDS the audio stores; existing books, pages, chunks, cache and results are kept as they are
      r.onupgradeneeded=()=>{ const d=r.result, has=n=>d.objectStoreNames.contains(n);
        if(!has("books")) d.createObjectStore("books",{keyPath:"id"}); for(const n of ["files","pages","chunks","cache"]) if(!has(n)) d.createObjectStore(n);
        if(!has("results")) d.createObjectStore("results",{keyPath:"id"}); if(!has("audio")) d.createObjectStore("audio"); if(!has("aparts")) d.createObjectStore("aparts"); };
      r.onblocked=()=>{ try{ toast("Close other Nova tabs to finish the Teacher update"); }catch(e){} };
      r.onsuccess=()=>{ const d=r.result; d.onversionchange=()=>{ d.close(); TDB.db=null; }; res(d); }; r.onerror=()=>rej(r.error); });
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
  if(withFiles){ for(const b of out.books){ const f=await TDB.get("files",b.id); if(f) out.files[b.id]={name:b.file,type:f.type,b64:await fileB64(f)}; }
    out.audio={}; const ak=await TDB.keys("audio"); for(const k of ak){ const r=await TDB.get("audio",k); if(r&&r.blob){ const {blob,...m}=r; out.audio[k]={...m,b64:await fileB64(blob)}; } } }
  const blob=new Blob([JSON.stringify(out)],{type:"application/json"}); const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="nova-teacher-backup-"+new Date().toISOString().slice(0,10)+".json"; a.click(); toast("💾 Backup saved to Downloads"); }
async function tRestore(f){ const j=JSON.parse(await f.text()); for(const b of j.books||[]) await TDB.put("books",b); for(const s of ["pages","chunks","cache"]) for(const k in j[s]||{}) await TDB.put(s,j[s][k],k);
  for(const r of j.results||[]) await TDB.put("results",r); for(const id in j.files||{}){ const x=j.files[id]; await TDB.put("files",new Blob([unb64(x.b64)],{type:x.type||""}),id); }
  for(const id in j.audio||{}){ const {b64,...m}=j.audio[id]; await TDB.put("audio",{...m,blob:new Blob([unb64(b64)],{type:m.mime||"audio/mpeg"})},id); } TEACH.alist=null;
  TEACH.ix={}; await tBooks(); toast("✅ Restored "+(j.books||[]).length+" books"+(j.audio?" · "+Object.keys(j.audio).length+" audio notes":"")); tRender(); }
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
      <div class="fld"><label>Chapters (${esc(b.method||"")})</label>${b.chapters.map((x,k)=>`<div style="display:flex;align-items:center;gap:6px;padding:4px 0;border-bottom:1px solid #223;${x.extra?"opacity:.55":""}" onclick="tGo('${b.id}',${k},${Math.min((x.doneParts||[]).length,x.parts-1)})"><span>${x.completed?"✅":(x.doneParts||[]).length?"🟡":"⚪"}</span><span style="flex:1">${esc(x.title)} <small style="color:var(--mu)">p.${x.start}-${x.end}</small></span><small>${Math.round(Math.min(1,(x.doneParts||[]).length/x.parts)*100)}%</small>${x.extra?"":`<button class="btn" style="padding:2px 6px" title="Audio notes" onclick="event.stopPropagation();TEACH.ach=${k};tRender().then(()=>document.getElementById('aSec')?.scrollIntoView({block:'start'}))">🎧</button>`}</div>`).join("")}</div>
      ${await aSection(b)}`;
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
async function teacherTool({action,book,chapter,text,voice,style,lang}){ await tBooks(); const a=String(action||"").toLowerCase(); const live=typeof LIVE!=="undefined"&&LIVE.on;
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
  if(a==="audio"||a==="audio_notes") return await aToolMake(b,{chapter,voice,style,lang,text});
  if(a==="audio_list") return await aToolList(b);
  if(a==="audio_play") return await aToolPlay(b,chapter);
  if(a==="audio_pause"){ aQPause(); try{ TEACH.ap?.el?.pause(); }catch(e){} return {ok:true}; }
  return {error:"Unknown action"}; }
// ================= AUDIO NOTES: chapter scripts from the book → Gemini voice → MP3 saved on the phone =================
// stores: "audio"  key bookId|ch|style|lang|voice → {meta…, blob}   (finished notes; never deleted automatically)
//         "aparts" key <id>|meta and <id>|00007 → finished TTS chunks, so a killed app continues where it stopped
const AOFF0="Audio notes need internet (Gemini voice). Offline voices come in the next APK.";
const aAndroid=()=>!!(typeof window!=="undefined"&&window.TvBridge&&window.TvBridge.ttsFile);
const aOff=()=>aAndroid()?"Audio notes need internet for the script and online voices. A script made earlier can be voiced offline with “Offline phone voice”.":AOFF0;
// ---- voice engines: Gemini (default), OpenAI TTS, ElevenLabs, Azure, offline Android TTS (APK 1.6.0+). The engine is the voice's prefix ("openai:nova"); Gemini voices have none,
//      so note ids stay bookId|ch|style|lang|voice and older notes keep working.
const AENG={gemini:{label:"Gemini voice",hint:"add a Gemini key in ⚙️ Settings"},openai:{label:"OpenAI TTS",hint:"add an OpenAI profile with a key in 🔌 AI"},
  eleven:{label:"ElevenLabs",hint:"add an ElevenLabs key in ⚙️ Settings → Voice"},azure:{label:"Azure Speech",hint:"add an Azure Speech key in ⚙️ Settings → Voice"},
  android:{label:"Offline phone voice",hint:"needs Nova APK 1.6.0 or newer"}};
const AENG_MP3={openai:1,eleven:1,azure:1};   // these return MP3: chunks are joined frame by frame, no re-encoding
const AOAI_V=[["alloy","n"],["echo","m"],["fable","m"],["onyx","m"],["nova","f"],["shimmer","f"],["coral","f"],["sage","f"]];
const aEngOf=v=>{ const m=String(v||"").match(/^(openai|eleven|azure|android):/); return m?m[1]:"gemini"; };
const aVName=v=>String(v||"").replace(/^(openai|eleven|azure|android):/,"");
function aOAI(){ try{ const P=typeof aiLoad==="function"?aiLoad():(LS.get("providers",[])||[]); return P.find(p=>p&&p.apiKey&&p.enabled!==false&&(p.preset==="openai"||/api\.openai\.com/.test(p.baseUrl||"")))||null; }catch(e){ return null; } }
function aEngReady(e){ if(e==="android") return aAndroid(); if(!navigator.onLine) return false;
  return e==="gemini"?!!CFG.key:e==="openai"?!!aOAI():e==="eleven"?!!CFG.elKey:e==="azure"?!!CFG.azKey:false; }
const aScriptReady=()=>typeof aiReady==="function"?aiReady():!!CFG.key;
function aWhy(v){ const e=aEngOf(v); if(!aEngReady(e)) return (navigator.onLine||e==="android")?AENG[e].label+": "+AENG[e].hint+".":aOff();
  if(navigator.onLine&&!aScriptReady()) return "Audio scripts need an AI provider: a Gemini key in ⚙️ Settings or a profile in 🔌 AI."; return ""; }
function aVoices(e,lang){
  if(e==="openai") return AOAI_V.map(([v,g])=>["openai:"+v,v[0].toUpperCase()+v.slice(1)+" – "+(g==="f"?"female":g==="m"?"male":"neutral"),g]);
  if(e==="eleven"){ const V={...(typeof EL_DEF!=="undefined"?EL_DEF:{}),...(CFG.elVoices||{})}; const out=[];
    for(const [k,t] of [["en_f","English female"],["en_m","English male"],["hi_f","Hindi female"],["hi_m","Hindi male"]]){ const id=V[k]; if(id&&!out.some(x=>x[0]==="eleven:"+id)) out.push(["eleven:"+id,t+" ("+String(id).slice(0,6)+"…)",k.slice(-1)]); } return out; }
  if(e==="azure"){ const A=(typeof AZ_V!=="undefined"&&AZ_V[lang==="hi"?"hi":"en"])||{f:[["en-IN-NeerjaNeural","Neerja (India)"]],m:[["en-IN-PrabhatNeural","Prabhat (India)"]]};
    return [...A.f.map(x=>["azure:"+x[0],x[1]+" – female","f"]),...A.m.map(x=>["azure:"+x[0],x[1]+" – male","m"])]; }
  if(e==="android"){ let L=[]; try{ L=JSON.parse(window.TvBridge?.ttsVoices?.(lang==="hi"?"hi-IN":"en-IN")||"[]"); }catch(x){}
    return [["android:default","Phone default voice",""],...L.filter(x=>!x.net).map(x=>["android:"+x.name,x.name+" (offline)",""])]; }
  return TC.AVOICES.map(v=>[v[0],`${v[0]} – ${v[1]==="f"?"female":"male"}, ${v[2]}`,v[1]]); }
function aVInfo(v,lang){ const e=aEngOf(v); const hit=aVoices(e,lang||"en").find(x=>x[0]===v)||(e==="gemini"?null:aVoices(e,lang==="hi"?"en":"hi").find(x=>x[0]===v));
  const name=e==="gemini"?aVName(v):hit?hit[1].replace(/ – .*$/,"").replace(/ \(.*$/,""):aVName(v); return {engine:e,name,gender:hit?.[2]==="f"?"female":hit?.[2]==="m"?"male":""}; }
function aPickVoice(e,q,lang){ const L=aVoices(e,lang); const s=String(q||"").toLowerCase(); const named=L.find(x=>s.includes(aVName(x[0]).toLowerCase())); if(named) return named[0];
  const g=/\b(female|woman|lady|girl|mahila|ladki|aurat)\b|महिला|लड़की/.test(s)?"f":/\b(male|man|boy|gents|aadmi|ladka)\b|पुरुष|लड़का/.test(s)?"m":"";
  return (g&&L.find(x=>x[2]===g)||L[0]||[""])[0]; }
function aSetEng(e){ TEACH.aEng=e; LS.set("t_aeng",e); const L=aVoices(e,TEACH.aLang); const saved=LS.get("t_avoice_"+e,""); TEACH.aVoice=L.some(x=>x[0]===saved)?saved:(L[0]||[""])[0]; LS.set("t_avoice",TEACH.aVoice); try{ tRender(); }catch(x){} }
function aSetVoice(v){ TEACH.aVoice=v; LS.set("t_avoice",v); LS.set("t_avoice_"+aEngOf(v),v); }
const AQ=Object.assign({items:[],paused:false},LS.get("t_aq",{}));   // queue survives restarts
const aQSave=()=>LS.set("t_aq",{items:AQ.items,paused:AQ.paused,wait:AQ.wait||0});
TEACH.aStyle=LS.get("t_astyle","summary"); TEACH.aLang=LS.get("t_alang","en"); TEACH.aVoice=LS.get("t_avoice","Kore"); TEACH.aEng=aEngOf(TEACH.aVoice); TEACH.aRate=+LS.get("t_arate",1);
TEACH.arun=null; TEACH.alist=null;
const aId=(bid,ci,st,lg,v)=>[bid,ci,st,lg,v].join("|");
const aCanMake=v=>{ const e=aEngOf(v??TEACH.aVoice); return aEngReady(e)&&(navigator.onLine?aScriptReady():e==="android"); };
async function aList(force){ if(TEACH.alist&&!force) return TEACH.alist; const out=[]; for(const k of await TDB.keys("audio")){ const r=await TDB.get("audio",k); if(r){ const {blob,...m}=r; out.push({...m,id:k}); } }
  TEACH.alist=out.sort((a,b)=>a.book===b.book?a.ci-b.ci||b.created-a.created:b.created-a.created); return TEACH.alist; }
// the chapter's own chunks (the same ones the Teacher answers from)
async function aChunks(b,c){ const rows=await TDB.tx("chunks","readonly",st=>st.getAll(IDBKeyRange.bound(b.id+"|"+PAD(c.start),b.id+"|"+PAD(c.end)))); return (rows||[]).flat(); }
async function aScript(b,ci,style,lang){ const c=b.chapters[ci]; const key=`${b.id}|AS|${ci}|${style}|${lang}`; const hit=await TDB.get("cache",key); if(hit&&hit.text) return hit;
  const S=TC.ASTYLES[style]; const src=TC.aSource(await aChunks(b,c),S.src); if(!src.text.trim()) throw new Error("This chapter has no readable text yet.");
  if(!navigator.onLine) throw Object.assign(new Error(aOff()),{code:"OFFLINE"});
  const body={systemInstruction:{parts:[{text:"You write spoken study notes strictly from the book passages you are given. Never add outside facts. Never invent page numbers."}]},
    contents:[{role:"user",parts:[{text:TC.aPrompt(b.name,c,src.text,style,lang)}]}],generationConfig:{temperature:0.4,maxOutputTokens:S.max*(lang==="hi"?3:2)},_think:"low"};   // text only: no tools
  const j=(typeof aiCall==="function"&&typeof aiChain==="function"&&aiChain().length)?await aiCall(body,{timeout:240000}):await gemini(body,{timeout:240000,hedge:90000});
  const raw=partsText(j.candidates?.[0]); if(!raw) throw new Error((j._prov?.name||"The AI")+" returned no script – try again.");
  const cl=TC.aClean(raw,c.start,c.end,lang); const out={text:cl.text,refs:cl.refs,dropped:cl.bad,pages:[c.start,c.end],model:j._model||j._prov?.model||"",provider:j._prov?.name||"Gemini",at:Date.now()};
  await TDB.put("cache",out,key); return out; }
// one TTS request with a fixed voice; 429/5xx → wait (server's retryDelay or backoff) and retry, daily quota → next model
async function aTTS(text,voice,lang,o={}){ const e=aEngOf(voice), v=aVName(voice);
  if(e==="openai") return aTTSopenai(text,v,lang,o); if(e==="eleven") return aTTSeleven(text,v,lang,o); if(e==="azure") return aTTSazure(text,v,lang,o); if(e==="android") return aTTSandroid(text,v,lang,o);
  return aTTSgemini(text,v,lang,o); }
// one audio HTTP request with retries: network → wait (offline → stop), 429/5xx → Retry-After or backoff, key errors stop at once
async function aHttp(name,go,signal,soft=[]){ let last="";
  for(let a=0;a<4;a++){ if(signal?.paused) throw Object.assign(new Error("PAUSED"),{code:"PAUSED"}); let r;
    try{ r=await go(); }catch(e){ last="network"; if(!navigator.onLine) throw Object.assign(new Error(aOff()),{code:"OFFLINE"}); await sleep(3000*(a+1)); continue; }
    if(r.ok){ const u8=new Uint8Array(await r.arrayBuffer()); if(u8.length<64){ last="empty audio"; await sleep(2000); continue; } return {u8}; }
    const t=await r.text().catch(()=>""); last=r.status+" "+((t.match(/"message":\s*"([^"]{0,140})/)||[,t.slice(0,120)])[1]);
    if(soft.includes(r.status)) return {soft:true,err:last};
    if(r.status===401||r.status===403) throw new Error(name+" did not accept the key ("+r.status+") – check it in "+(name==="OpenAI"?"🔌 AI":"⚙️ Settings")+".");
    if(r.status===402||/quota|credits|insufficient/i.test(t)&&r.status!==429) throw new Error(name+": out of credits or quota ("+last+").");
    if(r.status===429||r.status>=500){ const ra=+(r.headers?.get?.("retry-after")||0); await sleep(Math.max(ra*1000,6000*2**a)); continue; }
    break; }
  throw new Error(name+" voice failed ("+last+")"); }
async function aTTSopenai(text,v,lang,{signal}={}){ const p=aOAI(); if(!p) throw new Error("OpenAI TTS: "+AENG.openai.hint+".");
  const base=String(p.baseUrl||"https://api.openai.com/v1").trim().replace(/\/+$/,"");
  const ins=lang==="hi"?"Speak Hindi like a warm, clear teacher, at a steady pace.":lang==="hinglish"?"Speak Hinglish like a friendly Indian teacher, at a steady pace.":"Speak like a warm, clear teacher, at a steady pace.";
  let last=""; for(const model of [...new Set([LS.get("t_oai_tts","gpt-4o-mini-tts"),"gpt-4o-mini-tts","tts-1"])]){
    const body=model==="tts-1"?{model,voice:v,input:text,response_format:"mp3"}:{model,voice:v,input:text,response_format:"mp3",instructions:ins};
    const r=await aHttp("OpenAI",()=>fetch(base+"/audio/speech",{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+p.apiKey},body:JSON.stringify(body)}),signal,[400,404]);
    if(r.soft){ last=r.err; continue; } LS.set("t_oai_tts",model); return {mp3:r.u8,model}; }
  throw new Error("OpenAI TTS refused the request ("+last+")"); }
async function aTTSeleven(text,v,lang,{signal}={}){ if(!CFG.elKey) throw new Error("ElevenLabs: "+AENG.eleven.hint+".");
  const r=await aHttp("ElevenLabs",()=>fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(v)}?output_format=mp3_44100_64`,{method:"POST",headers:{"xi-api-key":CFG.elKey,"Content-Type":"application/json",accept:"audio/mpeg"},
    body:JSON.stringify({text,model_id:"eleven_multilingual_v2",voice_settings:{stability:0.55,similarity_boost:0.8,style:0.15}})}),signal);
  return {mp3:r.u8,model:"eleven_multilingual_v2"}; }
const aXml=t=>String(t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
function aSSML(text,v,lang){ const xl=lang==="hi"?"hi-IN":"en-IN"; return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${xl}"><voice name="${aXml(v)}"><prosody rate="-4%">${aXml(text)}</prosody></voice></speak>`; }
async function aTTSazure(text,v,lang,{signal}={}){ if(!CFG.azKey) throw new Error("Azure: "+AENG.azure.hint+".");
  const r=await aHttp("Azure",()=>fetch(`https://${(CFG.azRegion||"centralindia").trim()}.tts.speech.microsoft.com/cognitiveservices/v1`,{method:"POST",
    headers:{"Ocp-Apim-Subscription-Key":CFG.azKey,"Content-Type":"application/ssml+xml","X-Microsoft-OutputFormat":"audio-24khz-48kbitrate-mono-mp3"},body:aSSML(text,v,lang)}),signal);
  return {mp3:r.u8,model:"azure "+v}; }
// offline: the APK's TvBridge.ttsFile(id,text,lang,voice,rate) runs TextToSpeech.synthesizeToFile and calls window.onNovaTtsFile({id,ok,url}); the WAV is fetched from that url
const ATTS_W={}; window.onNovaTtsFile=r=>{ const f=ATTS_W[r&&r.id]; if(f) f(r); };
function aWav(u8){ const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength); let rate=24000, ch=1, i=12, data=null;
  while(i+8<=u8.length){ const id=String.fromCharCode(u8[i],u8[i+1],u8[i+2],u8[i+3]), n=dv.getUint32(i+4,true);
    if(id==="fmt "){ ch=dv.getUint16(i+10,true); rate=dv.getUint32(i+12,true); } if(id==="data"){ data=u8.subarray(i+8,Math.min(u8.length,i+8+n)); break; } i+=8+n+(n&1); }
  if(!data) throw new Error("The phone voice made no audio"); let pcm=new Int16Array(data.buffer.slice(data.byteOffset,data.byteOffset+(data.byteLength&~1)));
  if(ch===2){ const m=new Int16Array(pcm.length>>1); for(let k=0;k<m.length;k++) m[k]=(pcm[2*k]+pcm[2*k+1])>>1; pcm=m; } return {pcm,rate}; }
async function aTTSandroid(text,v,lang,{signal}={}){ const B=window.TvBridge; if(!B?.ttsFile) throw new Error("Offline phone voice "+AENG.android.hint+".");
  if(signal?.paused) throw Object.assign(new Error("PAUSED"),{code:"PAUSED"});
  const id="t"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  const res=await new Promise((ok,no)=>{ const t=setTimeout(()=>{ delete ATTS_W[id]; no(new Error("The phone voice took too long")); },300000);
    ATTS_W[id]=r=>{ clearTimeout(t); delete ATTS_W[id]; ok(r); };
    let started=false; try{ started=B.ttsFile(id,text,lang==="hi"?"hi-IN":"en-IN",v==="default"?"":v,+CFG.rate||1); }catch(e){} if(!started){ clearTimeout(t); delete ATTS_W[id]; no(new Error("The phone voice is not ready – install a voice in Android Settings → Text-to-speech.")); } });
  if(!res.ok) throw new Error("Phone voice failed: "+(res.error||"unknown"));
  const r=await fetch(res.url); const u8=new Uint8Array(await r.arrayBuffer()); try{ B.ttsFileDel?.(id); }catch(e){}
  const w=aWav(u8); return {pcm:w.pcm,rate:w.rate,model:"android"}; }
async function aTTSgemini(text,voice,lang,{signal}={}){ const q=LS.get("tts_quota",{}); const pre=lang==="hi"?"Read this aloud in Hindi like a warm, clear teacher: ":lang==="hinglish"?"Read this aloud like a friendly Indian teacher speaking Hinglish: ":"Read this aloud like a warm, clear teacher: ";
  let tries=0, lastErr="";
  for(let round=0;round<2;round++){ let any=false;
    for(const m of TTS_MODELS){ if((q[m]||0)>Date.now()) continue; any=true;
      for(let a=0;a<3;a++){ if(signal?.paused) throw Object.assign(new Error("PAUSED"),{code:"PAUSED"}); tries++;
        const ac=new AbortController(); const to=setTimeout(()=>ac.abort(),150000); let r, t="";
        try{ r=await fetch(API+m+":generateContent",{method:"POST",signal:ac.signal,headers:{"Content-Type":"application/json","x-goog-api-key":CFG.key},
            body:JSON.stringify({contents:[{parts:[{text:pre+text}]}],generationConfig:{responseModalities:["AUDIO"],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voice}}}}})}); }
        catch(e){ clearTimeout(to); lastErr="network"; if(!navigator.onLine) throw Object.assign(new Error(aOff()),{code:"OFFLINE"}); await sleep(3000*(a+1)); continue; }
        clearTimeout(to);
        if(r.ok){ const j=await r.json(); const d=j.candidates?.[0]?.content?.parts?.find(p=>p.inlineData)?.inlineData; if(!d){ lastErr="no audio"; await sleep(2000); continue; }
          const u8=new Uint8Array(unb64(d.data)); let bytes=u8, rate=+(String(d.mimeType).match(/rate=(\d+)/)||[,24000])[1];
          if(/wav/i.test(d.mimeType)||(u8[0]===82&&u8[1]===73)){ rate=new DataView(u8.buffer,u8.byteOffset).getUint32(24,true)||rate; bytes=u8.subarray(44); }
          const pcm=new Int16Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+(bytes.byteLength&~1))); return {pcm,rate,model:m}; }
        t=await r.text().catch(()=>""); lastErr=r.status+" "+((t.match(/"message":\s*"([^"]{0,140})/)||[,""])[1]);
        if(r.status===400&&/API key not valid|API_KEY_INVALID/i.test(t)) throw new Error("Gemini key not accepted – check it in ⚙️ Settings.");
        if(r.status===429){ const daily=/PerDay|per day|daily/i.test(t); const rd=+((t.match(/"retryDelay":\s*"(\d+)/)||[])[1]||0);
          if(daily||rd>300){ const mm=t.match(/retry in (?:(\d+)h)?(?:(\d+)m)?/); q[m]=Date.now()+(mm&&(mm[1]||mm[2])?((+mm[1]||0)*3600+(+mm[2]||0)*60)*1000:(rd>300?rd*1000:3*3600e3)); LS.set("tts_quota",q); break; }
          await sleep(Math.max(rd*1000,8000*2**a)); continue; }
        if(r.status>=500){ await sleep(5000*2**a); continue; }
        break; } }
    if(!any) throw Object.assign(new Error("Gemini voice daily limit reached. Audio notes continue by themselves when the limit resets (or tap ▶ Resume later)."),{code:"QUOTA"});
    await sleep(4000); }
  throw new Error("Voice request failed after "+tries+" tries ("+lastErr+")"); }
// MP3: lamejs (lib/lame/lame.min.js, loaded only when needed); without it the note is saved as WAV
async function aLame(){ if(window.lamejs) return window.lamejs; try{ await loadScript("lib/lame/lame.min.js"); }catch(e){ return null; } return window.lamejs||null; }
async function aMp3(L,pcm,rate,kbps=64){ const enc=new L.Mp3Encoder(1,rate,kbps); const out=[]; const B=1152*8;
  for(let i=0,n=0;i<pcm.length;i+=B,n++){ const b=enc.encodeBuffer(pcm.subarray(i,i+B)); if(b.length) out.push(new Uint8Array(b)); if(n%40===39) await new Promise(r=>setTimeout(r,0)); }   // let the UI breathe
  const f=enc.flush(); if(f.length) out.push(new Uint8Array(f));
  const n=out.reduce((s,x)=>s+x.length,0), u=new Uint8Array(n); let o=0; for(const x of out){ u.set(x,o); o+=x.length; } return u; }
// make (or continue) one chapter's audio note
async function aMake(b,ci,{style,lang,voice},onProg){ const c=b.chapters[ci]; if(!c) throw new Error("No such chapter"); const id=aId(b.id,ci,style,lang,voice);
  if(await TDB.get("audio",id)) return {id,exists:true};
  const eng=aEngOf(voice); if(!aCanMake(voice)){ const w=aWhy(voice)||aOff(); throw Object.assign(new Error(w),{code:navigator.onLine||eng==="android"?"NOKEY":"OFFLINE"}); }
  const sig=TEACH.arun||{}; onProg?.({phase:"script"});
  const sc=await aScript(b,ci,style,lang); const pieces=TC.aSplit(sc.text,1500);
  let meta=await TDB.get("aparts",id+"|meta");
  if(!meta||meta.n!==pieces.length){ const copy=!!AENG_MP3[eng]; const L=copy?null:await aLame(); meta={id,n:pieces.length,eng,enc:copy?"copy":"lame",fmt:copy||L?"mp3":"pcm",rate:24000,started:Date.now()}; await TDB.put("aparts",meta,id+"|meta"); }
  const L=meta.fmt==="mp3"&&meta.enc!=="copy"?await aLame():null; if(meta.fmt==="mp3"&&meta.enc!=="copy"&&!L) throw new Error("The MP3 encoder didn't load – check internet and tap Resume.");
  for(let k=0;k<pieces.length;k++){ const pk=id+"|"+PAD(k); if(await TDB.get("aparts",pk)) continue;
    if(sig.paused) throw Object.assign(new Error("PAUSED"),{code:"PAUSED"});
    onProg?.({phase:"voice",k:k+1,n:pieces.length});
    const t=await aTTS(pieces[k],voice,lang,{signal:sig}); let rec;
    if(t.mp3){ const st=TC.mp3Strip(t.mp3,k===0); if(!st.frames) throw new Error(AENG[eng].label+" returned something that is not MP3 audio."); meta.rate=st.rate; rec={samples:Math.round(st.secs*st.rate),rate:st.rate,fmt:"mp3",data:st.data}; }
    else { meta.rate=t.rate; rec={samples:t.pcm.length,rate:t.rate,fmt:meta.fmt,data:meta.fmt==="mp3"?await aMp3(L,t.pcm,t.rate):new Uint8Array(t.pcm.buffer)}; }
    await TDB.put("aparts",rec,pk); await TDB.put("aparts",meta,id+"|meta"); }
  onProg?.({phase:"save",k:pieces.length,n:pieces.length});
  const parts=[]; let samples=0, rate=meta.rate; for(let k=0;k<pieces.length;k++){ const r=await TDB.get("aparts",id+"|"+PAD(k)); if(!r) throw new Error("A voice chunk is missing – tap Resume."); parts.push(r.data); samples+=r.samples; rate=r.rate; }
  const mime=meta.fmt==="mp3"?"audio/mpeg":"audio/wav"; const bytes=parts.reduce((s,x)=>s+x.byteLength,0);
  const blob=new Blob(meta.fmt==="mp3"?parts:[TC.wavHeader(bytes,rate),...parts],{type:mime});
  const chNo=b.chapters.filter((x,i)=>!x.extra&&i<=ci).length; const vi=aVInfo(voice,lang);
  const rec={book:b.id,bookName:b.name,ci,chNo,title:c.title,pages:[c.start,c.end],voice:vi.name,vkey:voice,engine:eng,gender:vi.gender,style,lang,dur:samples/rate,size:blob.size,mime,
    file:TC.aFile(b.name,chNo,c.title,vi.name,meta.fmt==="mp3"?"mp3":"wav"),refs:sc.refs,script:sc.provider||"",created:Date.now(),blob};
  await TDB.put("audio",rec,id); await TDB.delRange("aparts",id+"|");   // temporary chunks only; the finished note stays
  try{ if(!TEACH.persisted) navigator.storage?.persist?.().then(ok=>{ TEACH.persisted=ok; }); }catch(e){}
  TEACH.alist=null; return {id,rec}; }
// ---- queue: one chapter at a time in the background, pause / resume, survives an app restart
function aQAdd(items){ let n=0; for(const it of items){ const id=aId(it.book,it.ci,it.style,it.lang,it.voice); if(AQ.items.some(x=>aId(x.book,x.ci,x.style,x.lang,x.voice)===id)) continue; AQ.items.push(it); n++; } AQ.paused=false; aQSave(); aQRun(); return n; }
function aQPause(){ AQ.paused=true; aQSave(); if(TEACH.arun) TEACH.arun.paused=true; aStat(); }
function aQResume(){ AQ.paused=false; AQ.wait=0; TEACH.alastErr=""; aQSave(); aQRun(); aStat(); }
function aQCancel(){ if(!confirm("Clear the audio queue? Notes already saved stay.")) return; AQ.items=[]; aQSave(); if(TEACH.arun) TEACH.arun.paused=true; tRender(); }
async function aQRun(){ if(TEACH.arun||AQ.paused||!AQ.items.length) return; if(!aCanMake(AQ.items[0].voice)){ aStat(); return; } if((AQ.wait||0)>Date.now()){ aStat(); return; } AQ.wait=0;
  const R=TEACH.arun={paused:false,msg:"",err:""};
  try{ while(AQ.items.length&&!AQ.paused){ const it=AQ.items[0]; await tBooks(); const b=TEACH.books.find(x=>x.id===it.book);
      if(!b||!b.chapters[it.ci]){ AQ.items.shift(); aQSave(); continue; }
      R.it=it; R.title=b.chapters[it.ci].title;
      try{ await aMake(b,it.ci,it,p=>{ R.msg=p.phase==="script"?"✍️ Writing the script from the book…":p.phase==="save"?"💾 Saving MP3…":`🎙 Voice chunk ${p.k}/${p.n}`; aStat(); });
        AQ.items.shift(); aQSave(); TEACH.alist=null; R.err=""; try{ toast("🎧 Audio notes ready: "+R.title); }catch(e){} }
      catch(e){ if(e.code==="PAUSED") break; R.err=e.message||String(e);
        if(e.code==="OFFLINE") break;                                   // continues by itself when back online
        if(e.code==="NOKEY"){ AQ.paused=true; aQSave(); break; }
        if(e.code==="QUOTA"){ const q=LS.get("tts_quota",{}); const t=Math.min(...TTS_MODELS.map(m=>q[m]||0).filter(x=>x>Date.now()),Date.now()+3*3600e3); AQ.wait=t; aQSave(); setTimeout(()=>aQRun(),Math.max(60000,t-Date.now()+5000)); break; }
        AQ.paused=true; aQSave(); break; }   // any other error: pause, never loop
      try{ tRender(); }catch(e){} } }
  finally{ TEACH.arun=null; TEACH.alastErr=R.err; try{ tRender(); }catch(e){} } }
function aStat(){ const e=document.getElementById("aProg"); if(!e) return; e.textContent=aStatText(); }
function aStatText(){ const R=TEACH.arun; if(R) return (R.paused?"⏸ Pausing after this chunk… ":"")+"“"+R.title+"” "+R.msg+(AQ.items.length>1?` · ${AQ.items.length-1} more queued`:"");
  if(!AQ.items.length) return TEACH.alastErr?"⚠️ "+TEACH.alastErr:""; if(!aCanMake(AQ.items[0].voice)) return (aWhy(AQ.items[0].voice)||aOff())+` (${AQ.items.length} waiting)`;
  if((AQ.wait||0)>Date.now()) return `⏳ Gemini voice limit reached – continues at ${new Date(AQ.wait).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})} by itself · ${AQ.items.length} queued`;
  return (AQ.paused?"⏸ Paused":"⏳ Waiting")+` · ${AQ.items.length} chapter${AQ.items.length>1?"s":""} queued`+(TEACH.alastErr?" · ⚠️ "+TEACH.alastErr:""); }
// ---- play in the app (speed 0.75–2×, position remembered per note)
async function aPlay(id){ const P=TEACH.ap; if(P&&P.id===id){ if(P.el.paused){ try{ hushAll(); }catch(e){} P.el.play(); } else P.el.pause(); tRender(); return; }
  aStop(); const r=await TDB.get("audio",id); if(!r) return; try{ if(TEACH.play&&!TEACH.play.paused) tPause(); hushAll(); }catch(e){}
  const url=URL.createObjectURL(r.blob), el=new Audio(url); const pos=LS.get("t_apos",{}); el.playbackRate=TEACH.aRate; TEACH.ap={id,el,url,title:r.title};
  el.addEventListener("loadedmetadata",()=>{ if(pos[id]&&pos[id]<el.duration-3) el.currentTime=pos[id]; el.playbackRate=TEACH.aRate; });
  let last=0; el.addEventListener("timeupdate",()=>{ const now=Date.now(); if(now-last>4000){ last=now; const p=LS.get("t_apos",{}); p[id]=el.currentTime; LS.set("t_apos",p); } const e=document.getElementById("aPos"); if(e) e.textContent=TC.fmtDur(el.currentTime)+" / "+TC.fmtDur(el.duration||r.dur); });
  el.addEventListener("pause",()=>{ const p=LS.get("t_apos",{}); p[id]=el.currentTime; LS.set("t_apos",p); });
  el.addEventListener("ended",()=>{ const p=LS.get("t_apos",{}); delete p[id]; LS.set("t_apos",p); tRender(); });
  await el.play().catch(()=>{}); tRender(); }
function aStop(){ const P=TEACH.ap; if(!P) return; try{ P.el.pause(); URL.revokeObjectURL(P.url); }catch(e){} TEACH.ap=null; }
function aSeek(d){ const P=TEACH.ap; if(P) P.el.currentTime=Math.max(0,P.el.currentTime+d); }
function aRate(v){ TEACH.aRate=+v; LS.set("t_arate",TEACH.aRate); if(TEACH.ap) TEACH.ap.el.playbackRate=TEACH.aRate; }
// ---- download: native save bridge if the APK has one, else share sheet, else a normal download link (+ data: link fallback)
async function aDownload(id){ const r=await TDB.get("audio",id); if(!r) return; const name=r.file||"audio-notes.mp3"; const nb=window.TvBridge?.saveFile?window.TvBridge:window.AndroidBridge?.saveFile?window.AndroidBridge:null;
  if(nb){ try{ const ok=nb.saveFile(name,await fileB64(r.blob),r.mime); toast(ok===false?"⚠️ Couldn't save":"⬇ Saved to Downloads: "+name); return; }catch(e){} }
  const file=typeof File!=="undefined"?new File([r.blob],name,{type:r.mime}):null;
  if(file&&navigator.canShare?.({files:[file]})){ try{ await navigator.share({files:[file],title:name}); return; }catch(e){ if(e.name==="AbortError") return; } }
  const a=document.createElement("a"); a.href=URL.createObjectURL(r.blob); a.download=name; document.body.appendChild(a); a.click(); a.remove();
  if(bridge()){ // the Nova APK (v1.5.9) has no download handler for blob links yet: offer a data: link too
    if(r.size<25*1048576){ const fr=new FileReader(); fr.onload=()=>{ const d=document.createElement("a"); d.href=fr.result; d.download=name; d.click(); }; fr.readAsDataURL(r.blob); }
    toast("⬇ If nothing was saved, this APK can't save files yet – the next APK adds it. The note still plays here, offline."); }
  else toast("⬇ "+name); }
async function aDelete(id){ const r=await TDB.get("audio",id); if(!r) return false; if(!confirm(`Delete the audio note “${r.title}” (${r.voice}, ${TC.ASTYLES[r.style]?.label||r.style})? This can't be undone.`)) return false;
  if(TEACH.ap?.id===id) aStop(); await TDB.del("audio",id); const p=LS.get("t_apos",{}); delete p[id]; LS.set("t_apos",p); TEACH.alist=null; tRender(); return true; }
// ---- ▶ voice preview (a short sample, cached)
const APREV={en:"Hello! I'm your audio teacher. Let's revise this chapter together, one simple idea at a time.",hi:"नमस्ते! मैं आपका ऑडियो टीचर हूँ। चलिए, इस अध्याय को आसान भाषा में एक-एक करके दोहराते हैं।",hinglish:"Namaste! Main aapka audio teacher hoon. Chaliye, is chapter ko simple language mein revise karte hain."};
async function aPreview(voice,lang){ if(!aEngReady(aEngOf(voice))){ toast(aWhy(voice)||aOff()); return; } const key="AP|"+voice+"|"+lang; let blob=await TDB.get("cache",key);
  if(!blob){ toast("🔊 Getting a sample of "+aVInfo(voice,lang).name+"…"); const t=await aTTS(APREV[lang]||APREV.en,voice,lang);
    if(t.mp3) blob=new Blob([TC.mp3Strip(t.mp3,true).data],{type:"audio/mpeg"}); else { const pcm=new Uint8Array(t.pcm.buffer); blob=new Blob([TC.wavHeader(pcm.length,t.rate),pcm],{type:"audio/wav"}); }
    await TDB.put("cache",blob,key); }
  try{ hushAll(); }catch(e){} const el=new Audio(URL.createObjectURL(blob)); el.play().catch(()=>{}); }
// ---- dashboard section
async function aSection(b){ const L=await aList(); const mine=L.filter(x=>x.book===b.id); const orphans=L.filter(x=>!TEACH.books.some(bb=>bb.id===x.book));
  const ci=TEACH.ach!=null&&b.chapters[TEACH.ach]&&!b.chapters[TEACH.ach].extra?TEACH.ach:(b.cur?.ch??b.chapters.findIndex(c=>!c.extra)); const off=!aCanMake(TEACH.aVoice); const why=aWhy(TEACH.aVoice);
  const opt=(arr,cur)=>arr.map(([v,t])=>`<option value="${v}" ${v===cur?"selected":""}>${t}</option>`).join("");
  const voices=aVoices(TEACH.aEng||aEngOf(TEACH.aVoice),TEACH.aLang).map(v=>[v[0],v[1]]); if(!voices.some(v=>v[0]===TEACH.aVoice)&&voices[0]) aSetVoice(voices[0][0]);
  const engs=Object.entries(AENG).map(([k,v])=>{ const r=aEngReady(k); return `<option value="${k}" ${k===(TEACH.aEng||aEngOf(TEACH.aVoice))?"selected":""} ${r?"":"disabled"}>${v.label}${r?"":" – "+v.hint}</option>`; }).join("");
  const row=x=>{ const playing=TEACH.ap?.id===x.id; return `<div style="padding:6px 0;border-bottom:1px solid #223"><div><b>${esc(x.title)}</b></div><small style="color:var(--mu)">🎙 ${esc(x.voice)}${x.gender?" ("+x.gender+")":""} · ${esc(AENG[x.engine||"gemini"]?.label||"")} · ${esc(TC.ASTYLES[x.style]?.label||x.style)} · ${esc(TC.ALANGS[x.lang]||x.lang)} · ${TC.fmtDur(x.dur)} · ${TC.fmtSize(x.size)}${x.mime==="audio/wav"?" · WAV":""}</small>
    <div style="display:flex;flex-wrap:wrap;gap:2px;margin-top:3px"><button class="btn ${playing?"pri":""}" onclick="aPlay('${x.id}')">${playing&&!TEACH.ap.el.paused?"⏸ Pause":"▶ Play"}</button><button class="btn" onclick="aDownload('${x.id}')">⬇ Download</button><button class="btn" onclick="aDelete('${x.id}')">🗑</button></div>
    ${playing?`<div style="display:flex;align-items:center;gap:6px;margin-top:4px;font-size:12px"><button class="btn" onclick="aSeek(-15)">⏪ 15s</button><button class="btn" onclick="aSeek(15)">15s ⏩</button><span id="aPos">${TC.fmtDur(TEACH.ap.el.currentTime)} / ${TC.fmtDur(x.dur)}</span>
      <select onchange="aRate(this.value)">${opt([["0.75","0.75×"],["1","1×"],["1.25","1.25×"],["1.5","1.5×"],["1.75","1.75×"],["2","2×"]],String(TEACH.aRate))}</select></div>`:""}</div>`; };
  const q=AQ.items.length||TEACH.arun;
  return `<div class="fld" id="aSec"><label>🎧 Audio notes – listen anywhere, download as MP3</label>
   ${off?`<div style="color:#fbbf24;font-size:13px;margin:4px 0">${esc(why||(navigator.onLine?"Audio notes need a Gemini key (⚙️ Settings).":aOff()))} Saved notes below still play offline.</div>`:""}
   <div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center">
    <select onchange="TEACH.ach=+this.value" style="max-width:100%">${b.chapters.map((c,k)=>c.extra?"":`<option value="${k}" ${k===ci?"selected":""}>${esc(c.title.slice(0,60))}</option>`).join("")}</select>
    <select onchange="TEACH.aStyle=this.value;LS.set('t_astyle',this.value)">${opt(Object.entries(TC.ASTYLES).map(([k,v])=>[k,v.label+" ("+v.time+")"]),TEACH.aStyle)}</select>
    <select onchange="TEACH.aLang=this.value;LS.set('t_alang',this.value)">${opt(Object.entries(TC.ALANGS),TEACH.aLang)}</select>
    <select id="aEngSel" title="Voice engine" onchange="aSetEng(this.value)">${engs}</select>
    <select id="aVoiceSel" onchange="aSetVoice(this.value)">${opt(voices,TEACH.aVoice)}</select>
    <button class="btn" title="Hear a sample" onclick="aPreview(TEACH.aVoice,TEACH.aLang).catch(e=>toast('⚠️ '+e.message))">▶ Preview</button></div>
   <div style="display:flex;flex-wrap:wrap;margin-top:4px"><button class="btn pri" ${off?"disabled":""} onclick="aQAdd([{book:'${b.id}',ci:(TEACH.ach!=null?TEACH.ach:${ci}),style:TEACH.aStyle,lang:TEACH.aLang,voice:TEACH.aVoice}]);tRender()">🎧 Make audio for this chapter</button>
    <button class="btn" ${off?"disabled":""} onclick="aAll('${b.id}')">🎧 Make audio for all chapters</button>
    ${q?(AQ.paused&&!TEACH.arun?`<button class="btn" onclick="aQResume()">▶ Resume</button>`:`<button class="btn" onclick="aQPause()">⏸ Pause</button>`)+`<button class="btn" onclick="aQCancel()">✖ Clear queue</button>`:""}</div>
   <small id="aProg" style="display:block;color:#7dd3fc;margin:4px 0">${esc(aStatText())}</small>
   ${mine.length?mine.map(row).join(""):`<small style="color:var(--mu)">No audio notes for this book yet. Pick a chapter, style, language and voice, then tap Make audio.</small>`}
   ${orphans.length?`<div style="margin-top:6px"><small style="color:var(--mu)">From deleted books</small>${orphans.map(row).join("")}</div>`:""}</div>`; }
async function aAll(bid){ const b=tBook(bid); if(!b) return; const L=await aList(); const it=b.chapters.map((c,k)=>({c,k})).filter(({c,k})=>!c.extra&&!L.some(x=>x.id===aId(b.id,k,TEACH.aStyle,TEACH.aLang,TEACH.aVoice)))
  .map(({k})=>({book:b.id,ci:k,style:TEACH.aStyle,lang:TEACH.aLang,voice:TEACH.aVoice}));
  if(!it.length){ toast("All chapters already have these audio notes"); return; }
  if(!confirm(`Make ${TC.ASTYLES[TEACH.aStyle].label} audio for ${it.length} chapters with ${aVInfo(TEACH.aVoice,TEACH.aLang).name} (${AENG[aEngOf(TEACH.aVoice)].label})? It runs in the background one chapter at a time; you can pause any time.`)) return; aQAdd(it); tRender(); }
// ---- voice / chat tool
async function aToolMake(b,{chapter,voice,style,lang,text}){ const hint=[voice,style,lang,text].filter(Boolean).join(" ");
  const st=TC.ASTYLES[style]?style:TC.aStyle(style||text,TEACH.aStyle), lg=TC.ALANGS[lang]?lang:TC.aLang(lang||text,TEACH.aLang);
  const hs=String(voice||hint).toLowerCase(); let eng=/openai|chatgpt/.test(hs)?"openai":/eleven/.test(hs)?"eleven":/azure|microsoft/.test(hs)?"azure":/offline|phone voice|android/.test(hs)?"android":TC.AVOICES.some(x=>hs.includes(x[0].toLowerCase()))?"gemini":(TEACH.aEng||aEngOf(TEACH.aVoice));
  const v=eng==="gemini"?TC.aVoice(voice||text,aEngOf(TEACH.aVoice)==="gemini"?TEACH.aVoice:"Kore"):aPickVoice(eng,voice||text,lg);
  if(!aCanMake(v)) return {error:aWhy(v)||(navigator.onLine?"Audio notes need a Gemini key in Settings.":aOff())};
  let list; if(/^(all|every|sab|saare|poori)/i.test(String(chapter||""))||/all chapters|every chapter|sab chapter|saare chapter/i.test(hint)) list=b.chapters.map((c,k)=>c.extra?null:k).filter(k=>k!=null);
  else { const c=chapter!=null&&chapter!==""?tChap(b,chapter):b.chapters[b.cur?.ch??0]; if(!c) return {error:"No chapter matching "+chapter,chapters:b.chapters.filter(c=>!c.extra).map(c=>c.title)}; list=[c.i??b.chapters.indexOf(c)]; }
  const n=aQAdd(list.map(ci=>({book:b.id,ci,style:st,lang:lg,voice:v}))); const vi=aVInfo(v,lg);
  return {queued:n,chapters:list.map(k=>b.chapters[k].title),voice:vi.name+(vi.gender?" ("+vi.gender+")":"")+(eng!=="gemini"?" · "+AENG[eng].label:""),style:TC.ASTYLES[st].label,language:TC.ALANGS[lg],
    estimate:`about ${st==="full"?"4-8":st==="summary"?"1-3":"1-2"} minutes per chapter while online`,note:"It is being made in the background; it will appear under 🎧 Audio notes in the Teacher dashboard, ready to play or download as MP3. Tell the user that in one short line."}; }
async function aToolList(b){ const L=(await aList(true)).filter(x=>x.book===b.id);
  return {book:b.name,audio_notes:L.map(x=>({chapter:x.title,voice:x.voice+(x.gender?" ("+x.gender+")":"")+(x.engine&&x.engine!=="gemini"?" · "+AENG[x.engine].label:""),engine:AENG[x.engine||"gemini"]?.label,style:TC.ASTYLES[x.style]?.label,language:TC.ALANGS[x.lang],duration:TC.fmtDur(x.dur),size:TC.fmtSize(x.size)})),queue:aStatText()||"empty"}; }
async function aToolPlay(b,chapter){ const L=(await aList(true)).filter(x=>x.book===b.id); const c=chapter!=null&&chapter!==""?tChap(b,chapter):null; const x=c?L.find(r=>r.ci===b.chapters.indexOf(c)):L[0];
  if(!x) return {error:"No audio note for that chapter yet. Offer to make one."}; await aPlay(x.id); return {ok:true,playing:x.title,note:"Playing. Reply with nothing."}; }
document.addEventListener("visibilitychange",()=>{ if(!document.hidden){ tProcessAll(); aQRun(); } });
window.addEventListener?.("online",()=>{ aQRun(); });
setTimeout(()=>{ tBooks().then(()=>{ tProcessAll(); aQRun(); }).catch(()=>{}); },4000);
