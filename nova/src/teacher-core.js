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
if(typeof module!=="undefined") module.exports=TC;
/*TCORE_END*/
