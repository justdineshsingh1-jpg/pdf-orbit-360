/*TCORE*/
// ===== Jarvis Teacher: pure logic (tested in node with a real 609-page book) =====
const TC={};
// group pdf.js text items into lines (top to bottom), keeping font height
TC.lines=function(items){
  const rows=[]; for(const it of items){ const s=it.str; if(!s||!s.trim()) { if(it.hasEOL&&rows.length) rows[rows.length-1].eol=true; continue; }
    const y=it.transform[5], x=it.transform[4], h=Math.abs(it.transform[3])||Math.abs(it.height)||10;
    let r=rows.find(r=>Math.abs(r.y-y)<Math.max(2,h*0.45)); if(!r){ r={y,h:0,parts:[]}; rows.push(r); }
    r.parts.push({x,s,w:it.width||0}); r.h=Math.max(r.h,h); }
  rows.sort((a,b)=>b.y-a.y);
  return rows.map(r=>{ r.parts.sort((a,b)=>a.x-b.x); let t="", end=null, gaps=0;
    for(const p of r.parts){ if(end!=null){ const g=p.x-end; if(g>r.h*2.2){ t+="   "; gaps++; } else if(g>r.h*0.15&&!/\s$/.test(t)&&!/^\s/.test(p.s)) t+=" "; } t+=p.s; end=p.x+p.w; }
    return {t:t.replace(/\s+$/,""),h:r.h,y:r.y,cols:gaps}; });
};
const CH_RE=/^(chapter|unit|part|lesson|module|section|book|अध्याय|पाठ|इकाई|খণ্ড|অধ্যায়|পাঠ)\s*[\dIVXLC]+\b|^(chapter|unit|lesson)\b/i;
// what one page holds: its text, heading candidates, tables and figure captions
TC.pageInfo=function(lines,p){
  const hs=lines.map(l=>l.h).filter(Boolean).sort((a,b)=>a-b); const med=hs.length?hs[Math.floor(hs.length/2)]:10;
  const heads=[]; lines.forEach((l,i)=>{ const t=l.t.trim(); if(t.length<3||t.length>90) return; if(/^\d+$/.test(t)) return;
    const big=l.h>=med*1.3, top=i<Math.max(4,lines.length*0.35);
    if((big&&top)||CH_RE.test(t)) heads.push({t,h:l.h/med,page:p,chap:CH_RE.test(t)}); });
  const tableRows=lines.filter(l=>l.cols>=2).length;
  const figs=lines.map(l=>l.t.trim()).filter(t=>/^(fig(ure)?\.?|table|exhibit|diagram|chart)\s*\d+[\.\d]*/i.test(t)).slice(0,6);
  return {text:lines.map(l=>l.t).join("\n"),heads,table:tableRows>=3,figs};
};
// pdf bookmarks -> [{title,page,level}]
TC.outline=async function(doc){
  let ol=null; try{ ol=await doc.getOutline(); }catch(e){} if(!ol||!ol.length) return [];
  const out=[]; const walk=async(items,level)=>{ for(const it of items){ let page=null;
      try{ let d=it.dest; if(typeof d==="string") d=await doc.getDestination(d); if(Array.isArray(d)&&d[0]!=null){ page=(typeof d[0]==="object")?(await doc.getPageIndex(d[0]))+1:(+d[0]+1); } }catch(e){}
      const title=String(it.title||"").replace(/\s+/g," ").trim(); if(title&&page) out.push({title,page,level});
      if(it.items?.length&&level<2) await walk(it.items,level+1); } };
  await walk(ol,0); return out;
};
// chapters from bookmarks, else detected headings, else blocks of pages
TC.chapters=function(toc,heads,nPages,pageChars){
  let tops=[], method="";
  const lv=[0,1,2].map(L=>toc.filter(t=>t.level===L));
  if(toc.length){
    // prefer the level that holds real "N Chapter" entries; book outlines often put chapters at level 0
    let L=lv.findIndex(a=>a.filter(t=>CH_RE.test(t.title)||/^\d+\s+\S/.test(t.title)).length>=3); if(L<0) L=lv.findIndex(a=>a.length>=3); if(L<0) L=0;
    tops=lv[L].map(t=>({title:t.title,start:t.page})); method="bookmarks";
    tops.forEach(c=>{ c.sections=toc.filter(t=>t.level===L+1&&t.page>=c.start).map(t=>({title:t.title,page:t.page})); });
  }
  if(tops.length<2){
    const ch=heads.filter(h=>h.chap); let pick=ch.length>=3?ch:heads.filter(h=>h.h>=1.8);
    const seen=new Set(); tops=pick.sort((a,b)=>a.page-b.page).filter(h=>{ if(seen.has(h.page)) return false; seen.add(h.page); return true; })
      .map(h=>({title:h.t,start:h.page,sections:[]})); method="headings";
    for(let i=tops.length-1;i>0;i--) if(tops[i].start-tops[i-1].start<3) tops.splice(i,1);   // headings 1-2 pages apart are one chapter
  }
  if(tops.length<2){ tops=[]; const step=Math.max(8,Math.min(25,Math.ceil(nPages/20))); for(let p=1;p<=nPages;p+=step) tops.push({title:"Pages "+p+"–"+Math.min(nPages,p+step-1),start:p,sections:[]}); method="pages"; }
  tops.sort((a,b)=>a.start-b.start); const out=[];
  if(tops[0].start>1) out.push({title:"Front matter",start:1,sections:[],front:true});
  out.push(...tops);
  const EXTRA=/^(contents|table of contents|preface|foreword|references|bibliography|index|appendix|appendices|acknowledg|glossary|answer key|about the author|front matter)\b/i;
  out.forEach((c,i)=>{ if(EXTRA.test(c.title.replace(/^(chapter\s*)?(\d+|[IVX]+)(?=[\s.:])[.:]?\s*/i,""))) c.extra=true; if(c.front) c.extra=true; c.end=i<out.length-1?Math.max(c.start,out[i+1].start-1):nPages; c.i=i;
    let n=0; for(let p=c.start;p<=c.end;p++) n+=pageChars[p]||0; c.chars=n; c.parts=Math.max(1,Math.ceil(n/7000));
    c.sections=(c.sections||[]).filter(s=>s.page>=c.start&&s.page<=c.end).slice(0,40); });
  return {chapters:out,method};
};
// ~800-character chunks that remember their page
TC.chunk=function(page,text,size=800){
  const t=text.replace(/[ \t]+/g," ").replace(/\n{2,}/g,"\n").trim(); if(t.length<30) return [];
  const sents=t.match(/[^.!?।\n]+[.!?।]*\s*|\n/g)||[t]; const out=[]; let cur="";
  for(const s of sents){ if((cur+s).length>size&&cur.length>200){ out.push(cur.trim()); cur=cur.slice(-120); } cur+=s; }
  if(cur.trim().length>40) out.push(cur.trim()); return out.map((x,k)=>({page,k,t:x}));
};
const STOP=new Set("the a an and or of to in on for is are was were be been it this that with as by at from which who what when where how why not no but if then than so such can could will would shall should may might do does did has have had its their there they them he she his her we our you your i me my also into about over under more most other some any each all these those है हैं का की के को में से और भी यह वह एक पर तो ही था थी थे".split(" "));
TC.tok=t=>(String(t).toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>w.length>1&&!STOP.has(w)).map(w=>w.length>4&&/^[a-z]+$/.test(w)?w.replace(/(ies|es|s|ing|ed|ly)$/,""):w);
// BM25 keyword index – works offline, no model needed
TC.index=function(chunks){
  const docs=chunks.map(c=>{ const tf=new Map(); const toks=TC.tok(c.t); toks.forEach(w=>tf.set(w,(tf.get(w)||0)+1)); return {c,tf,len:toks.length}; });
  const df=new Map(); docs.forEach(d=>d.tf.forEach((_,w)=>df.set(w,(df.get(w)||0)+1)));
  const avg=docs.reduce((s,d)=>s+d.len,0)/Math.max(1,docs.length); return {docs,df,avg,N:docs.length};
};
TC.search=function(ix,q,k=6,filter){
  const qt=[...new Set(TC.tok(q))]; if(!qt.length) return []; const K1=1.4,B=0.75; const res=[];
  for(const d of ix.docs){ if(filter&&!filter(d.c)) continue; let s=0;
    for(const w of qt){ const f=d.tf.get(w); if(!f) continue; const n=ix.df.get(w)||0; const idf=Math.log(1+(ix.N-n+0.5)/(n+0.5)); s+=idf*f*(K1+1)/(f+K1*(1-B+B*d.len/ix.avg)); }
    if(s>0) res.push({s,page:d.c.page,t:d.c.t}); }
  res.sort((a,b)=>b.s-a.s); const out=[], seen=new Set(); for(const r of res){ const key=r.page+"|"+r.t.slice(0,40); if(seen.has(key)) continue; seen.add(key); out.push(r); if(out.length>=k) break; }
  return out;
};
// a chapter's text split into lesson parts, each line tagged with its page
TC.parts=function(pages,maxChars=7000){
  const out=[]; let cur="", from=null, to=null;
  for(const {p,t} of pages){ const tt=String(t||"").trim(); if(!tt) continue;
    const block="[p. "+p+"]\n"+tt+"\n";
    if(cur&&(cur.length+block.length)>maxChars){ out.push({text:cur,from,to}); cur=""; from=null; }
    if(block.length>maxChars){ for(let i=0;i<block.length;i+=maxChars){ const piece=(i?"[p. "+p+"]\n":"")+block.slice(i,i+maxChars); if(cur){ out.push({text:cur,from,to}); cur=""; } out.push({text:piece,from:p,to:p}); } continue; }
    if(from==null) from=p; to=p; cur+=block; }
  if(cur) out.push({text:cur,from,to}); return out.length?out:[{text:"",from:null,to:null}];
};
// spoken text: split long lessons into speakable pieces
TC.speakPieces=function(t,max=560){ const paras=String(t).replace(/\r/g,"").split(/\n+/).map(x=>x.trim()).filter(Boolean); const out=[];
  for(const p of paras){ if(p.length<=max){ out.push(p); continue; } let cur=""; for(const s of (p.match(/[^.!?।]+[.!?।]*\s*/g)||[p])){ if((cur+s).length>max&&cur){ out.push(cur.trim()); cur=""; } cur+=s; } if(cur.trim()) out.push(cur.trim()); }
  return out; };
// check a multiple-choice answer: "B", "2", "option b", or the option text itself
TC.mcqPick=function(ans,options){ const a=String(ans||"").trim().toLowerCase(); if(!a) return -1;
  let m=a.match(/^(?:option\s*)?([a-d])\b[\).]?/i); if(m) return "abcd".indexOf(m[1].toLowerCase());
  m=a.match(/^([1-4])\b/); if(m) return +m[1]-1;
  const hin={"पहला":0,"दूसरा":1,"तीसरा":2,"चौथा":3,"ए":0,"बी":1,"सी":2,"डी":3}; for(const k in hin) if(a.includes(k)) return hin[k];
  let best=-1,bs=0; options.forEach((o,i)=>{ const ow=new Set(TC.tok(o)); const aw=TC.tok(a); const s=aw.filter(w=>ow.has(w)).length/Math.max(1,ow.size); if(s>bs){bs=s;best=i;} }); return bs>=0.5?best:-1; };
// weak topics: topics answered wrong at least as often as right
TC.weak=function(results){ const m={}; for(const r of results) for(const it of r.items||[]){ const k=(it.topic||"general").toLowerCase(); m[k]=m[k]||{ok:0,bad:0,topic:it.topic||"general",ch:r.ch}; it.ok?m[k].ok++:m[k].bad++; }
  return Object.values(m).filter(x=>x.bad>=1&&x.bad>=x.ok).sort((a,b)=>b.bad-a.bad).slice(0,8); };
TC.progress=function(book){ const ch=(book.chapters||[]).filter(c=>!c.extra); const tot=ch.reduce((s,c)=>s+c.parts,0)||1; const done=ch.reduce((s,c)=>s+Math.min(c.parts,(c.doneParts||[]).length),0);
  return {pct:Math.round(done*100/tot),chaptersDone:ch.filter(c=>c.completed).length,chapters:ch.length}; };
// ===== AUDIO NOTES (pure helpers; the app does the network + storage) =====
TC.AVOICES=[["Kore","f","firm, clear"],["Aoede","f","breezy"],["Leda","f","youthful"],["Zephyr","f","bright"],["Callirrhoe","f","easy-going"],["Despina","f","smooth"],["Sulafat","f","warm"],["Achernar","f","soft"],["Vindemiatrix","f","gentle"],
  ["Charon","m","informative"],["Puck","m","upbeat"],["Fenrir","m","lively"],["Orus","m","firm"],["Iapetus","m","clear"],["Sadaltager","m","knowledgeable"],["Algieba","m","smooth"],["Rasalgethi","m","informative"],["Achird","m","friendly"]];
TC.ASTYLES={full:{label:"Full lesson",time:"10–20 min",words:"1600 to 2600",src:150000,max:12000},summary:{label:"Summary",time:"3–5 min",words:"450 to 700",src:90000,max:4000},quick:{label:"Quick revision",time:"~2 min",words:"250 to 320",src:60000,max:2500}};
TC.ALANGS={en:"English",hi:"Hindi",hinglish:"Hinglish"};
TC.aVoice=function(q,def){ const s=String(q||"").toLowerCase(); const hit=TC.AVOICES.find(v=>s.includes(v[0].toLowerCase())); if(hit) return hit[0];
  if(/\b(female|woman|lady|girl|mahila|ladki|aurat)\b|महिला|लड़की/.test(s)) return "Kore"; if(/\b(male|man|boy|gents|aadmi|ladka)\b|पुरुष|लड़का/.test(s)) return "Charon"; return def||"Kore"; };
TC.aLang=function(q,def){ const s=String(q||"").toLowerCase(); if(/hinglish/.test(s)) return "hinglish"; if(/\bhi\b|hindi|हिन्दी|हिंदी/.test(s)) return "hi"; if(/\ben\b|english|angrezi/.test(s)) return "en"; return def||"en"; };
TC.aStyle=function(q,def){ const s=String(q||"").toLowerCase(); if(/quick|revision|2 ?min|short/.test(s)) return "quick"; if(/summary|saar|brief|\b[35] ?min/.test(s)) return "summary"; if(/full|lesson|detail|complete|poora/.test(s)) return "full"; return def||"summary"; };
// chapter text for the script, built from the chapter's own chunks; every block is tagged with its page.
// Long chapters are sampled evenly from start to end so the whole chapter is covered.
TC.aSource=function(chunks,maxChars){ const byP=new Map(); for(const c of chunks){ if(!c||!c.t) continue; const a=byP.get(c.page)||[]; a.push(c); byP.set(c.page,a); }
  const blocks=[...byP.keys()].sort((a,b)=>a-b).map(p=>{ const cs=byP.get(p).sort((a,b)=>a.k-b.k); let t=""; for(const c of cs){ const tt=c.t; const ov=t?Math.min(120,tt.length):0; let cut=0; for(let n=ov;n>=20;n--){ if(t.endsWith(tt.slice(0,n))){ cut=n; break; } } t+=(t&&!cut?" ":"")+tt.slice(cut); } return {p,t:"[p. "+p+"] "+t}; });
  let total=blocks.reduce((s,b)=>s+b.t.length+1,0); if(total<=maxChars) return {text:blocks.map(b=>b.t).join("\n"),pages:blocks.map(b=>b.p)};
  const per=Math.max(400,Math.floor(maxChars/blocks.length)); const out=blocks.map(b=>b.t.length>per?b.t.slice(0,per).replace(/\s+\S*$/,"")+" …":b.t);
  let text=out.join("\n"); if(text.length>maxChars){ const step=text.length/maxChars; const keep=out.filter((_,i)=>Math.floor(i%Math.ceil(step))===0); text=keep.join("\n"); }
  return {text,pages:blocks.map(b=>b.p)}; };
TC.aPrompt=function(bookName,ch,src,style,lang){ const S=TC.ASTYLES[style]||TC.ASTYLES.summary;
  const L=lang==="hi"?"Hindi in Devanagari script (keep technical terms in English where Indian students use them, e.g. \"management\", \"SWOT analysis\"). Always write page numbers as digits, like \"पेज 112 पर\" or \"पेज 35\", never as Hindi number words."
   :lang==="hinglish"?"Hinglish: conversational Hindi written in Roman (English) letters, mixed with English terms, the way Indian teachers speak in class. Always write page numbers as digits, like \"page 112 par\", never as words."
   :"simple Indian English. Say page numbers like \"on page 112\".";
  const what=style==="full"?"a FULL spoken lesson ("+S.words+" words, about "+S.time+"): go through the chapter in order, section by section, explain every key idea in simple language, use the examples the book gives, explain each formula or model step by step in words, and finish with a short recap of the main points."
   :style==="quick"?"a QUICK REVISION ("+S.words+" words, about "+S.time+"): only the must-remember points, key terms with one-line meanings and any formulas, in crisp short sentences, then a 3-point recap."
   :"a SPOKEN SUMMARY ("+S.words+" words, about "+S.time+"): the main ideas in order, key terms with one-line meanings, formulas in words, and a recap of the 3 most important points.";
  return `Write the script for an AUDIO NOTE that a text-to-speech voice will read aloud. It is ${what}
BOOK: "${bookName}". CHAPTER: ${ch.title} (pages ${ch.start}-${ch.end}).
LANGUAGE: ${L}
STRICT RULES:
1. Use ONLY the facts, examples, numbers, definitions and formulas in the BOOK PASSAGES below. Do not add anything from outside knowledge, no new examples, no new numbers. If the passages do not cover something, leave it out.
2. Mention page numbers naturally while speaking, using only page numbers that appear as [p. N] tags in the passages.
3. It will be heard, not read: short sentences, no markdown, no bullet symbols, no tables, no headings, no emojis, no URLs, no brackets. Read formulas out in words (for example "profit equals revenue minus cost").
4. Begin with one line naming the chapter and the book. Output only the script.

BOOK PASSAGES (from the chapter's own pages ${ch.start}-${ch.end}):
${src}`; };
// tidy a script for speech and drop any page number that is not inside the chapter
TC.aClean=function(t,start,end,lang){ let s=String(t||"").replace(/[०-९]/g,d=>String("०१२३४५६७८९".indexOf(d))).replace(/\r/g,"").replace(/```[a-z]*\n?|```/g,"").replace(/^#+\s*/gm,"").replace(/\*\*?|__|`/g,"").replace(/^\s*[-•*]\s+/gm,"").replace(/https?:\/\/\S+/g,"");
  const bad=[], refs=[]; const ok=n=>n>=start&&n<=end;
  const word=lang==="hi"?"पेज":"page";
  s=s.replace(/\(\s*(?:p|pp|pg|page|pages)\.?\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*\)/gi,(m,a,b)=>{ a=+a; b=b?+b:a; if(!ok(a)||!ok(b)){ bad.push(a); return ""; } refs.push(a); return "("+word+" "+a+(b!==a?" to "+b:"")+")"; });
  s=s.replace(/\[\s*p\.?\s*(\d+)\s*\]/gi,(m,a)=>{ a=+a; if(!ok(a)){ bad.push(a); return ""; } refs.push(a); return "("+word+" "+a+")"; });
  s=s.replace(/((?:on|at|see|from|in)\s+)?(page|pages|पेज|पृष्ठ)\s+(\d+)(\s*(?:to|-|–|and|से)\s*(\d+))?(\s*(?:par|पर))?/gi,(m,pre,w,a,rng,b)=>{ a=+a; if(!ok(a)||(b&&!ok(+b))){ bad.push(a); return pre?"in this chapter":""; } refs.push(a); return m; });
  s=s.replace(/\(\s*\)/g,"").replace(/[ \t]{2,}/g," ").replace(/ +([,.!?।])/g,"$1").replace(/\n{3,}/g,"\n\n").trim();
  return {text:s,bad:[...new Set(bad)],refs:[...new Set(refs)].sort((a,b)=>a-b)}; };
// split a script into TTS requests: whole paragraphs where possible, else sentences
TC.aSplit=function(t,max=1500){ const paras=String(t).split(/\n+/).map(x=>x.trim()).filter(Boolean); const out=[]; let cur="";
  const push=()=>{ if(cur.trim()) out.push(cur.trim()); cur=""; };
  for(const p of paras){ if(p.length>max){ push(); for(const s of (p.match(/[^.!?।]+[.!?।]*["')]*\s*/g)||[p])){ if((cur+s).length>max&&cur) push(); if(s.length>max){ for(let i=0;i<s.length;i+=max){ cur=s.slice(i,i+max); push(); } continue; } cur+=s; } push(); continue; }
    if((cur+"\n"+p).length>max) push(); cur+=(cur?"\n":"")+p; }
  push(); return out; };
TC.aWords=t=>(String(t).match(/[\p{L}\p{N}]+/gu)||[]).length;
TC.aEstMin=(t,lang)=>Math.round(TC.aWords(t)/(lang==="hi"?120:140)*10)/10;
// WAV (fallback when no MP3 encoder): 16-bit mono
TC.wavHeader=function(bytes,rate){ const h=new Uint8Array(44), v=new DataView(h.buffer); const w=(o,s)=>{ for(let i=0;i<s.length;i++) h[o+i]=s.charCodeAt(i); };
  w(0,"RIFF"); v.setUint32(4,36+bytes,true); w(8,"WAVE"); w(12,"fmt "); v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true); v.setUint32(24,rate,true); v.setUint32(28,rate*2,true); v.setUint16(32,2,true); v.setUint16(34,16,true); w(36,"data"); v.setUint32(40,bytes,true); return h; };
// MP3 check: walks the frame headers (MPEG-1/2/2.5 layer III) and counts valid frames
TC.mp3Check=function(u8){ let i=0; if(u8[0]===0x49&&u8[1]===0x44&&u8[2]===0x33) i=10+((u8[6]&127)<<21|(u8[7]&127)<<14|(u8[8]&127)<<7|(u8[9]&127));
  const BR={1:[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],2:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160]}; const SR={3:[44100,48000,32000],2:[22050,24000,16000],0:[11025,12000,8000]};
  let frames=0, first=null, bad=0, secs=0;
  while(i+4<=u8.length){ if(u8[i]!==0xFF||(u8[i+1]&0xE0)!==0xE0){ bad++; i++; if(bad>4096) break; continue; }
    const ver=(u8[i+1]>>3)&3, layer=(u8[i+1]>>1)&3, bri=u8[i+2]>>4, sri=(u8[i+2]>>2)&3, pad=(u8[i+2]>>1)&1; if(ver===1||layer!==1||bri===0||bri===15||sri===3){ bad++; i++; continue; }
    const br=BR[ver===3?1:2][bri]*1000, sr=SR[ver][sri]; const len=Math.floor((ver===3?144:72)*br/sr)+pad; if(len<4) break;
    if(!first) first={offset:i,mpeg:ver===3?1:ver===2?2:2.5,kbps:br/1000,rate:sr,mono:((u8[i+3]>>6)&3)===3};
    frames++; secs+=(ver===3?1152:576)/sr; i+=len; }
  return {ok:frames>0&&!!first,frames,first,secs:Math.round(secs*10)/10,junk:bad}; };
// MP3 chunks from an online voice (OpenAI / ElevenLabs / Azure) are joined as they are, frame by frame:
// drop the ID3v2 tag at the start (chunks after the first), an ID3v1 "TAG" at the end, and the Xing/Info/VBRI header frame
// (its frame count is for that chunk alone). Returns the cleaned bytes and the playing time.
TC.mp3Strip=function(u8,first){ let a=0, b=u8.length;
  if(u8[0]===0x49&&u8[1]===0x44&&u8[2]===0x33) a=Math.min(b,10+((u8[6]&127)<<21|(u8[7]&127)<<14|(u8[8]&127)<<7|(u8[9]&127))+((u8[5]&0x10)?10:0));
  if(b-a>=128&&u8[b-128]===0x54&&u8[b-127]===0x41&&u8[b-126]===0x47) b-=128;
  let f=a; while(f+4<=b&&!(u8[f]===0xFF&&(u8[f+1]&0xE0)===0xE0)) f++;          // first frame
  let s=f;
  if(f+40<=b){ const ver=(u8[f+1]>>3)&3, mono=((u8[f+3]>>6)&3)===3, side=ver===3?(mono?17:32):(mono?9:17);
    const tag=String.fromCharCode(...u8.subarray(f+4+side,f+8+side)), vbri=String.fromCharCode(...u8.subarray(f+36,f+40));
    if(tag==="Xing"||tag==="Info"||vbri==="VBRI"){ const bri=u8[f+2]>>4, sri=(u8[f+2]>>2)&3, pad=(u8[f+2]>>1)&1;
      const BR={1:[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],2:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160]}, SR={3:[44100,48000,32000],2:[22050,24000,16000],0:[11025,12000,8000]};
      const br=(BR[ver===3?1:2][bri]||0)*1000, sr=(SR[ver]||[])[sri]; if(br&&sr) s=f+Math.floor((ver===3?144:72)*br/sr)+pad; } }
  const head=first?u8.subarray(0,a):new Uint8Array(0), body=u8.subarray(Math.min(s,b),b);
  const out=new Uint8Array(head.length+body.length); out.set(head); out.set(body,head.length);
  const c=TC.mp3Check(out); return {data:out,secs:c.secs,rate:c.first?.rate||0,frames:c.frames,junk:c.junk}; };
TC.aFile=function(bookName,chNo,title,voice,ext){ const c=s=>String(s||"").replace(/[\\/:*?"<>|\u0000-\u001f]+/g," ").replace(/\s+/g," ").trim().slice(0,70);
  return `${c(bookName)} - Ch${String(chNo).padStart(2,"0")} - ${c(String(title).replace(/^(chapter|unit|lesson)\s*\d+[:.\s-]*/i,""))||"Chapter"} (${c(voice)}).${ext||"mp3"}`; };
TC.fmtDur=s=>{ s=Math.round(s||0); return Math.floor(s/60)+":"+String(s%60).padStart(2,"0"); };
TC.fmtSize=b=>b>=1048576?(b/1048576).toFixed(1)+" MB":Math.max(1,Math.round(b/1024))+" KB";
if(typeof module!=="undefined") module.exports=TC;
/*TCORE_END*/
