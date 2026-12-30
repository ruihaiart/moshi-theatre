/* 默识 · 学习页 结构 B 版：左目录 · 中放映 · 右知识栏。
   五步：预习 → 看剧 → 逐句跟读 → 练习 → 结课；词汇 / 连读 / 知识点不再是一步，而是右栏随时可切的资料。
   进度字段仍按 v1.0 的 1–6 编号存（4 = 词汇步映射到跟读 + 右栏词汇页签），和现版共用本机存储不串。 */
(function(){
const S=State.get();
const lid=qs('id')||'lle1-01';
const found=Cat.lessonByLid(lid);
if(!found){location.replace('course.html');return}
const {series,lesson}=found; const L=window.LESSONS[lid]; const unit=Cat.unitOf(series,lesson.n);
const DLG=Cat.dialogue(L), TAIL=Cat.tailWords(L);
const SET=S.settings||(S.settings={sub:'both',slow:0.75,lang:'zh'});
const STEPS=[{n:1,name:'预习',t:'30 秒'},{n:2,name:'看剧',t:'1 分钟'},{n:3,name:'逐句跟读',t:'4 分钟'},{n:5,name:'练习',t:'2 分钟'},{n:6,name:'结课',t:'1 分钟'}];
const RES=[{id:'text',name:'原文',short:'原文',n:`${DLG.length} 句`},{id:'vocab',name:'词汇短语',short:'词汇',n:String(L.keywords.length)},{id:'lia',name:'连读',short:'连读',n:String(L.liaisons.length)},{id:'kp',name:'知识点',short:'知识点',n:String(L.knowledge_points.length)}];
const esc=window.escHtml,toast=window.toast;
const I=Object.assign({},window.Icons,{
  check:'<svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg>',
  chevL:'<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
  chevR:'<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  chevD:'<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  list:'<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h10"/></svg>',
  text:'<svg viewBox="0 0 24 24"><path d="M4 6h16M4 11h16M4 16h10"/></svg>',
  vocab:'<svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 0-3 3z"/><path d="M5 4v16M9 9h6"/></svg>',
  lia:'<svg viewBox="0 0 24 24"><path d="M4 15c3-6 7-6 10 0s5 4 6-1"/><path d="M4 9h3M17 9h3"/></svg>',
  kp:'<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.6 1 1.3 1 2.5h6c0-1.2.3-1.9 1-2.5A6 6 0 0 0 12 3z"/></svg>',
  mic:'<svg viewBox="0 0 24 24"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM19 11a7 7 0 0 1-14 0M12 18v3"/></svg>',
  ear2:'<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14"/></svg>'
});
let step=parseInt(qs('step')||'1',10);let initTab=null;
if(step===4){step=3;initTab='vocab'}
if(!STEPS.some(s=>s.n===step))step=1;
if(String(step)!==qs('step'))history.replaceState(null,'',`?id=${lid}&step=${step}`);
const prog=S.progress[lid]||(S.progress[lid]={step:1});
const session={reads:{},added:new Set(S.words.filter(w=>w.lid===lid).map(w=>w.w)),score:null,quiz:null};
let video=null, player=null, loop=true, slow=false, subMode=SET.sub||'both', ticker=null, si=0, curSub=null;
window.onSettings=st=>{subMode=st.sub||'both';if(video&&slow)video.playbackRate=st.slow||0.75};
const PHONE=matchMedia('(max-width:760px)'),NARROW=matchMedia('(max-width:1240px)'),TABLET=matchMedia('(max-width:1100px)');
const stepIdx=()=>STEPS.findIndex(s=>s.n===step);
const isVideo=()=>step===2||step===3;

/* ---------- bench state: the two side columns, remembered on this device apart from the learning state ---------- */
const UIKEY='moshi.b.ui';
const UI=(()=>{try{return JSON.parse(localStorage.getItem(UIKEY)||'{}')}catch(e){return {}}})();
let railOpen=UI.rail!=null?!!UI.rail:!TABLET.matches;
let panelOpen=UI.panel!=null?!!UI.panel:true;
let tab=initTab||'text';
function saveUI(){try{localStorage.setItem(UIKEY,JSON.stringify({rail:railOpen,panel:panelOpen}))}catch(e){}}
const bench=document.getElementById('bench'),rail=document.getElementById('rail'),panel=document.getElementById('panel'),stagecol=document.getElementById('stagecol'),shead=document.getElementById('shead'),view=document.getElementById('view'),action=document.getElementById('action'),mbar=document.getElementById('mbar');
function applyBench(){
  /* ≤1240 the two columns never both stay open: the knowledge panel wins, the directory folds to its 56 */
  const rc=!railOpen||(NARROW.matches&&panelOpen);
  bench.classList.toggle('rail-c',rc);bench.classList.toggle('panel-c',!panelOpen);
  const rt=document.getElementById('railTg');if(rt){rt.innerHTML=rc?I.chevR:I.chevL;rt.title=rc?'展开目录':'收起目录';rt.setAttribute('aria-expanded',String(!rc))}
  rail.querySelectorAll('.rres button').forEach(b=>b.classList.toggle('on',panelOpen&&b.dataset.tab===tab));
  requestAnimationFrame(fitScreen);setTimeout(fitScreen,240);
}

/* media (as v1.0): streams natively; a plain static server without Range gets the file swapped in as a blob once */
let blobUrl=null,blobJob=null;
function ensureSeekable(v){if(blobUrl||blobJob||location.protocol==='file:'||!v.duration)return;
  const ok=v.seekable.length&&v.seekable.end(v.seekable.length-1)>=v.duration-0.5;if(ok)return;
  blobJob=fetch(L.video).then(r=>r.ok?r.blob():Promise.reject()).then(b=>{blobUrl=URL.createObjectURL(b);const cur=video;if(cur&&cur.isConnected){const t=cur.currentTime,paused=cur.paused;cur.src=blobUrl;cur.load();cur.addEventListener('loadedmetadata',()=>{cur.currentTime=t;if(!paused)cur.play().catch(()=>{})},{once:true})}}).catch(()=>{blobJob=null})}
const PRELOAD=PHONE.matches?'metadata':'auto';

/* ---------- header: brand / 返回课程 / 我的 / 设置 ---------- */
const hdr=renderHeader({solid:true});
const left=document.createElement('div');left.className='hdr-left';
left.innerHTML=`<a class="back" href="course.html?series=${series.id}">${I.chevL}<span>课程</span></a>`;
hdr.querySelector('.brand').after(left);
hdr.querySelector('.brand').innerHTML='<span class="mark"></span>';
document.getElementById('amb').style.backgroundImage=`url(${L.poster})`;

/* ---------- navigation between steps ---------- */
function go(n,opts){
  opts=opts||{};stopVideo();step=n;
  if(!prog.done){prog.step=Math.max(prog.step||1,n)}
  S.last={lid,step:n};State.touch();State.save();
  history.replaceState(null,'',`?id=${lid}&step=${n}`);
  if(isVideo()&&!opts.keepTab)tab='text';
  if(opts.tab){tab=opts.tab;panelOpen=true;saveUI()}
  renderAll();
}
function stopVideo(){if(video){video.pause();video=null}player=null;if(ticker){cancelAnimationFrame(ticker);ticker=null}curSub=null}
function renderAll(){renderRail();renderHead();renderMbar();render();renderPanel();renderAction();applyBench();view.scrollTop=0}

/* ---------- left: this lesson's directory ---------- */
function renderRail(){
  const ci=stepIdx();
  const prev=series.lessons.find(l=>l.n===lesson.n-1&&l.lid),next=series.lessons.find(l=>l.n===lesson.n+1),nextMade=next&&next.lid;
  rail.innerHTML=`<div class="rhead"><span class="eyebrow">${esc(series.short)} · ${unit?esc(unit.title):''}</span><button class="rtg" id="railTg" title="收起目录" aria-expanded="true">${I.chevL}</button></div>
  <div class="rbody">
    <div class="rlesson"><div class="ep"><span class="l">${PHONE.matches?`${esc(series.short)} · 第 ${lesson.n} 集`:`第 ${lesson.n} 集`}</span><span class="c">${String(lesson.n).padStart(2,'0')}</span></div><div class="tt">${esc(lesson.title)}</div><div class="cn">${esc(lesson.cn)}</div><div class="dur">${lesson.duration} · ${DLG.length} 句对白 · 本课约 12 分钟</div></div>
    <div class="rsec">本课<span>${prog.done?'已完成':`第 ${ci+1}/5 步`}</span></div>
    <nav class="rsteps" aria-label="学习步骤">${STEPS.map((s,i)=>`<button data-s="${s.n}" class="${i<ci?'done':i===ci?'cur':''}" title="${s.name}" aria-current="${i===ci?'step':'false'}"><span class="k">${i<ci?I.check:i+1}</span><span class="l">${s.name}</span><span class="t">${s.t}</span></button>`).join('')}</nav>
    <div class="rsec">资料<span>在右栏打开</span></div>
    <nav class="rres" aria-label="本课资料">${RES.map(r=>`<button data-tab="${r.id}" class="${panelOpen&&tab===r.id?'on':''}" title="${r.name}"><span class="k">${I[r.id]}</span><span class="l">${r.name}</span><span class="t">${r.n}</span></button>`).join('')}</nav>
  </div>
  <div class="rfoot"><div class="epnav">${prev?`<a href="lesson-b.html?id=${prev.lid}" title="上一集">${I.chevL}<span class="l">上一集</span></a>`:`<span title="这是第一集">${I.chevL}<span class="l">上一集</span></span>`}${nextMade?`<a href="lesson-b.html?id=${next.lid}" title="下一集">${I.chevR}<span class="l">下一集</span></a>`:`<span title="${next?'下一集制作中':'本系列最后一集'}">${I.chevR}<span class="l">${next?'下一集':'最后一集'}</span></span>`}</div>
    <button class="cat" id="openCat" title="课程目录">${I.list}<span class="l">课程目录</span></button></div>`;
  rail.querySelectorAll('.rsteps button').forEach(b=>b.onclick=()=>{closeSheet();go(+b.dataset.s)});
  rail.querySelectorAll('.rres button').forEach(b=>b.onclick=()=>{closeSheet();openTab(b.dataset.tab)});
  rail.querySelector('#railTg').onclick=()=>{if(NARROW.matches&&panelOpen&&!railOpen){railOpen=true;panelOpen=false}else railOpen=!railOpen;saveUI();applyBench()};
  rail.querySelector('#openCat').onclick=()=>{closeSheet();openDrawer()};
}
function renderHead(){
  const s=STEPS[stepIdx()];
  shead.innerHTML=`<span class="eyebrow">第 ${lesson.n} 集</span><h1>${esc(lesson.title)}<span>${esc(lesson.cn)}</span></h1><span class="stepname">第 ${stepIdx()+1}/5 步 · ${s.name}</span>`;
}
function renderMbar(){
  const s=STEPS[stepIdx()];
  mbar.innerHTML=`<button id="mcat" aria-haspopup="dialog">${I.list}<span class="e">第 ${lesson.n} 集 · ${esc(lesson.title)}</span>${I.chevD}</button><span class="pos">第 ${stepIdx()+1}/5 步 · ${s.name}</span>`;
  mbar.querySelector('#mcat').onclick=openSheet;
}
/* phone: the directory as a bottom sheet */
function openSheet(){document.body.classList.add('sheet-open');Layers.open('sheet',61,()=>{document.body.classList.remove('sheet-open');const m=document.getElementById('mcat');if(m)m.focus()},rail)}
function closeSheet(){if(Layers.isOpen('sheet'))Layers.close('sheet')}

/* ---------- the action row: one primary action, always inside the first screen ---------- */
function renderAction(){
  const i=stepIdx(),s=STEPS[i];
  let btns='';
  if(step===1)btns=`<button class="btn btn-amber" id="next">开始看剧 · ${lesson.duration}</button>`;
  else if(step===2)btns=`<button class="btn btn-amber" id="next">下一步 · 逐句跟读 →</button>`;
  else if(step===3)btns=`<button class="btn btn-amber" id="next">下一步 · 练习 →</button>`;
  else if(step===5)btns=session.quiz&&session.quiz.i>=session.quiz.qs.length?`<button class="btn btn-amber" id="next">结课 →</button>`:`<button class="btn btn-ghost" id="next">跳到结课</button>`;
  action.innerHTML=`<div class="t3">第 ${i+1}/5 步 · ${s.name} · ${s.t}${step===3?` · 已读 ${Object.keys(session.reads).length}/${DLG.length} 句`:''}</div><div class="btns">${btns}</div>`;
  const nx=action.querySelector('#next');if(nx)nx.onclick=()=>{if(step===3){prog.read=Object.keys(session.reads).length;State.save()}go(STEPS[Math.min(i+1,STEPS.length-1)].n)};
}

/* ---------- audio helpers (as v1.0): a slice of the episode's own sound ---------- */
let clipEl=null,clipStop=null;
function liaisonsOf(s){const full=L.subs.indexOf(s);let lia=L.liaisons.filter(x=>x.subtitle_index===full);if(!lia.length)lia=L.liaisons.filter(x=>x.context_sentence&&s.en.includes(x.context_sentence.split('.')[0].slice(0,12)));return lia}
function clipSpan(x){const s=L.subs[x.subtitle_index]||L.subs.find(q=>q.en.toLowerCase().includes((x.original||'').toLowerCase()))||L.subs[0];return s}
function playClip(s,e,btn){if(!clipEl){clipEl=document.createElement('audio');clipEl.preload='auto';document.body.appendChild(clipEl);clipEl.addEventListener('error',()=>{document.querySelectorAll('.playing').forEach(b=>b.classList.remove('playing'));toast('这段原声没能加载，检查网络后再试')})}
  const src=blobUrl||L.video;if(clipEl.getAttribute('src')!==src){clipEl.setAttribute('src',src);clipEl.load()}
  if(video&&!video.paused)video.pause();
  clearTimeout(clipStop);document.querySelectorAll('.playing').forEach(b=>b.classList.remove('playing'));if(btn)btn.classList.add('playing');
  const run=()=>{clipEl.currentTime=s;clipEl.play().catch(()=>{if(btn)btn.classList.remove('playing');toast('点一下播放键开始')});clipStop=setTimeout(()=>{clipEl.pause();if(btn)btn.classList.remove('playing')},Math.max(300,(e-s)*1000))};
  if(clipEl.readyState>=1)run();else clipEl.addEventListener('loadedmetadata',run,{once:true});}
function playSentence(x,btn){const s=clipSpan(x);playClip(s.s,s.e,btn)}
function playPhrase(x,btn){const s=clipSpan(x);const txt=s.en.toLowerCase(),ph=(x.original||'').toLowerCase();let i=txt.indexOf(ph);if(i<0){playClip(s.s,s.e,btn);return}
  const d=s.e-s.s,a=s.s+d*(i/txt.length),b=s.s+d*((i+ph.length)/txt.length);playClip(Math.max(s.s,a-0.12),Math.min(s.e,b+0.18),btn)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-clip]');if(!b)return;e.stopPropagation();const x=L.liaisons[+b.dataset.clip];if(b.dataset.clipKind==='phrase')playPhrase(x,b);else playSentence(x,b)});
/* tap a keyword inside any sentence */
const kwList=L.keywords.map((k,i)=>({k,i,re:new RegExp('(^|[^A-Za-z])('+k.word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/'/g,"['’]")+')(?=$|[^A-Za-z])','i')})).sort((a,b)=>b.k.word.length-a.k.word.length);
function kwWrap(text){let out=esc(text);kwList.forEach(({k,i,re})=>{out=out.replace(re,(m,p,w)=>`${p}<span class="kw" data-kw="${i}" tabindex="0" role="button">${w}</span>`)});return out}
function kwIn(s){return s?kwList.filter(x=>x.re.test(s.en)).map(x=>x.i):[]}
function firstSentenceWith(i){const re=kwList.find(x=>x.i===i).re;return DLG.find(s=>re.test(s.en))||null}
let kwpop=null;
function closeKw(){if(kwpop&&kwpop.classList.contains('open')){kwpop.classList.remove('open');if(kwpop._anchor&&kwpop._anchor.focus)kwpop._anchor.focus()}}
function showKw(i,anchor){const k=L.keywords[i];if(!kwpop){kwpop=document.createElement('div');kwpop.className='kwpop';kwpop.setAttribute('role','dialog');document.body.appendChild(kwpop);document.addEventListener('click',e=>{if(kwpop.classList.contains('open')&&!kwpop.contains(e.target)&&!e.target.classList.contains('kw'))Layers.close('kwpop')})}
  kwpop._anchor=anchor;
  const on=session.added.has(k.word);
  kwpop.innerHTML=`<div class="w"><span>${esc(k.word)}</span><button title="发音"><svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7"/></svg></button></div><div class="pos">${esc(k.pos)} · ${esc(k.difficulty)}</div><div class="def">${esc(k.definition_cn)}</div><div class="ex">${esc((k.more_examples||[''])[0])}</div><button class="add ${on?'on':''}">${on?'已在生词本':'+ 生词本'}</button>`;
  kwpop.querySelector('.w button').onclick=()=>speak(k.word,audioFor(lid,'kw-'+i));
  kwpop.querySelector('.add').onclick=()=>{toggleWord(k);showKw(i,anchor)};
  const r=anchor.getBoundingClientRect();kwpop.classList.add('open');if(!Layers.isOpen('kwpop'))Layers.open('kwpop',75,closeKw,kwpop);const w=Math.min(320,innerWidth-32),h=kwpop.offsetHeight;
  let x=Math.min(innerWidth-w-16,Math.max(16,r.left+r.width/2-w/2)),y=r.top-h-12;if(y<72)y=r.bottom+12;kwpop.style.left=x+'px';kwpop.style.top=y+'px';}
document.addEventListener('click',e=>{const t=e.target.closest('.kw');if(t){e.stopPropagation();showKw(+t.dataset.kw,t)}});
document.addEventListener('keydown',e=>{const t=e.target.closest&&e.target.closest('.kw');if(t&&(e.key==='Enter'||e.key===' ')){e.preventDefault();showKw(+t.dataset.kw,t)}});
function toggleWord(k){if(session.added.has(k.word)){session.added.delete(k.word);S.words=S.words.filter(w=>!(w.w===k.word&&w.lid===lid));toast('已移出生词本')}else{session.added.add(k.word);S.words.push({w:k.word,cn:k.definition_cn,lid,kw:L.keywords.indexOf(k),addedAt:State.today(),stage:0});State.touch();toast(`「${k.word}」已加入生词本 · 明天「今日复习」见`)}State.save();
  document.querySelectorAll('.vcard .add').forEach(b=>{const kk=L.keywords[+b.dataset.w];const on=session.added.has(kk.word);b.classList.toggle('on',on);b.textContent=on?'已在生词本':'+ 生词本'})}

/* ---------- the player: screen sized to the column, subtitle and controls fixed ---------- */
function subAt(t){return L.subs.find(s=>t>=s.s&&t<s.e)||(t<L.subs[0].s?L.subs[0]:null)}
function mkPlayer(opts){
  const wrap=document.createElement('div');wrap.className='player';
  wrap.innerHTML=`<div class="fitbox"><div class="screen paused" id="screen"><video src="${blobUrl||L.video}" poster="${L.poster}" preload="${PRELOAD}" playsinline></video><div class="bigplay"><i></i></div><div class="sub" id="sub"><div class="en"></div><div class="cn"></div></div><div class="verr" hidden><div class="vbox"><p class="verr-note">视频没加载出来，检查网络后重试</p><div class="acts"><button class="btn btn-ghost btn-sm" data-retry>重试</button><a class="btn btn-ghost btn-sm" href="${L.video}" download>下载视频</a></div></div></div></div></div>
    <div class="below" id="below">
    <div class="ctrl"><div class="grp l"><button class="play" id="play" aria-label="播放"></button>
      <button id="b3" title="后退 3 秒"><svg viewBox="0 0 24 24"><path d="M11 17l-5-5 5-5M18 17l-5-5 5-5"/></svg>3s</button><button id="f3" title="前进 3 秒">3s<svg viewBox="0 0 24 24"><path d="M13 7l5 5-5 5M6 7l5 5-5 5"/></svg></button></div>
      <div class="seek"><span id="tc">0:00</span><div class="track" id="track" role="slider" aria-label="进度"><div class="rail"><div class="seg" id="segm" style="display:none"></div><div class="fill" id="fill"></div><div class="knob" id="knob" style="left:0"></div></div></div><span id="td">${lesson.duration}</span></div>
      <div class="grp r">${opts.shadow?`<button id="loop" class="${loop?'on':''}" title="循环本句">循环</button><button id="slow" class="${slow?'on':''}" title="慢速 ${SET.slow||0.75}x">慢速 ${SET.slow||0.75}x</button>`:`<button id="spd" title="倍速">1.0x</button><button id="subm" class="${subMode==='off'?'on':''}" title="字幕">${({both:'双语',en:'英文',cn:'中文',off:'无字幕'})[subMode]}</button><button id="one" title="单句循环：反复听当前这一句">单句</button>`}</div></div></div>`;
  let seg=null;
  const v=wrap.querySelector('video'),scr=wrap.querySelector('.screen'),play=wrap.querySelector('#play');
  const icons={play:'<svg class="f" viewBox="0 0 24 24"><path d="M7 5v14l12-7z"/></svg>',pause:'<svg class="f" viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'};
  play.innerHTML=icons.play;
  v.addEventListener('play',()=>{scr.classList.remove('paused');play.innerHTML=icons.pause});
  v.addEventListener('pause',()=>{scr.classList.add('paused');play.innerHTML=icons.play});
  v.addEventListener('loadedmetadata',()=>{wrap.querySelector('#td').textContent=fmt(v.duration);if(!PHONE.matches)ensureSeekable(v)});
  v.addEventListener('play',()=>{if(PHONE.matches)ensureSeekable(v)},{once:true});
  const verr=wrap.querySelector('.verr'),vnote=wrap.querySelector('.verr-note'),ctrl=wrap.querySelector('.ctrl');let fails=0;
  v.addEventListener('error',()=>{fails++;verr.hidden=false;vnote.textContent='视频没加载出来，检查网络后重试'+(fails>=3?'，或稍后再来':'');scr.classList.add('err');scr.classList.remove('paused');ctrl.classList.add('disabled');wrap.querySelector('#sub').classList.add('err')});
  verr.querySelector('[data-retry]').onclick=e=>{e.stopPropagation();verr.hidden=true;scr.classList.remove('err');scr.classList.add('paused');ctrl.classList.remove('disabled');wrap.querySelector('#sub').classList.remove('err');v.load()};
  verr.addEventListener('click',e=>e.stopPropagation());
  let denied=0;
  const tryPlay=()=>v.play().catch(e=>{if(v.error)return;denied++;toast(denied>1?'这台设备不允许自动播放':'点一下播放键开始')});
  play.onclick=()=>v.paused?tryPlay():v.pause(); scr.onclick=()=>{if(scr.classList.contains('err'))return;v.paused?tryPlay():v.pause()};
  wrap.querySelector('#b3').onclick=()=>{v.currentTime=Math.max(0,v.currentTime-3)};
  wrap.querySelector('#f3').onclick=()=>{v.currentTime=Math.min(v.duration||1e9,v.currentTime+3)};
  const spd=wrap.querySelector('#spd');if(spd)spd.onclick=()=>{const r=[1,0.75,0.5,1.25];const i=(r.indexOf(v.playbackRate)+1)%r.length;v.playbackRate=r[i];spd.textContent=r[i].toFixed(2).replace(/0$/,'')+'x'};
  const subm=wrap.querySelector('#subm');if(subm)subm.onclick=()=>{const m=['both','en','cn','off'];subMode=m[(m.indexOf(subMode)+1)%m.length];subm.textContent=({both:'双语',en:'英文',cn:'中文',off:'无字幕'})[subMode];subm.classList.toggle('on',subMode==='off');paintSub(v.currentTime,true)};
  const one=wrap.querySelector('#one');if(one)one.onclick=()=>{if(seg){wrap.setSeg(null);one.classList.remove('on')}else{const s=subAt(v.currentTime);if(s){wrap.setSeg(s);one.classList.add('on');if(v.currentTime<s.s||v.currentTime>s.e)v.currentTime=s.s}}};
  const lp=wrap.querySelector('#loop');if(lp)lp.onclick=()=>{loop=!loop;lp.classList.toggle('on',loop);syncShadowToggles()};
  const sl=wrap.querySelector('#slow');if(sl)sl.onclick=()=>{slow=!slow;sl.classList.toggle('on',slow);v.playbackRate=slow?(SET.slow||0.75):1;syncShadowToggles()};
  /* seek: click + drag */
  const track=wrap.querySelector('#track'),fill=wrap.querySelector('#fill'),knob=wrap.querySelector('#knob'),tc=wrap.querySelector('#tc');
  let dragging=false;
  const ratioAt=e=>{const r=track.getBoundingClientRect();return Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))};
  const seekTo=e=>{if(!v.duration)return;const t=ratioAt(e)*v.duration;if(seg&&(t<seg.s||t>seg.e)){wrap.setSeg(null);if(one)one.classList.remove('on')}v.currentTime=t};
  track.addEventListener('pointerdown',e=>{dragging=true;track.setPointerCapture(e.pointerId);seekTo(e)});
  track.addEventListener('pointermove',e=>{if(dragging)seekTo(e)});
  track.addEventListener('pointerup',()=>{dragging=false});
  track.addEventListener('pointercancel',()=>{dragging=false});
  let lastSub=null;
  const mode=()=>opts.shadow?'both':subMode;
  function paintSub(t,force){const s=subAt(t);if(s===lastSub&&!force)return;lastSub=s;const el=wrap.querySelector('#sub'),m=mode();
    el.querySelector('.en').innerHTML=s&&m!=='cn'&&m!=='off'?kwWrap(s.en):'';el.querySelector('.cn').innerHTML=s&&m!=='en'&&m!=='off'?esc(s.cn):'';el.classList.toggle('off',m==='off');
    if(s!==curSub){curSub=s;onSubChange(s)}}
  function paint(){const d=v.duration||1,t=v.currentTime;const p=(t/d*100)+'%';fill.style.width=p;knob.style.left=p;tc.textContent=fmt(t);paintSub(t);
    if(seg){if(t>=seg.e-0.02){if(loop){v.currentTime=seg.s}else{v.pause();v.currentTime=seg.s}}}
    ticker=requestAnimationFrame(paint)}
  ticker=requestAnimationFrame(paint);
  wrap.setSeg=s=>{seg=s;const sg=wrap.querySelector('#segm');if(s&&v.duration){sg.style.display='block';sg.style.left=(s.s/v.duration*100)+'%';sg.style.width=((s.e-s.s)/v.duration*100)+'%'}else if(s){v.addEventListener('loadedmetadata',()=>{if(video===v&&seg===s)wrap.setSeg(s)},{once:true})}else sg.style.display='none'};
  wrap.playSeg=s=>{wrap.setSeg(s);v.currentTime=s.s;v.playbackRate=slow?(SET.slow||0.75):1;tryPlay()};
  wrap.seek=(t,play)=>{if(seg&&(t<seg.s||t>seg.e)){wrap.setSeg(null);if(one)one.classList.remove('on')}v.currentTime=t;if(play)tryPlay()};
  wrap.tryPlay=tryPlay;
  video=v;player=wrap;return wrap;
}
/* the screen takes the width the column gives, or the height the viewport leaves, whichever is smaller */
function fitScreen(){
  const scr=document.getElementById('screen'),below=document.getElementById('below');if(!scr)return;
  if(PHONE.matches){scr.style.width='';if(below)below.style.width='';document.documentElement.style.setProperty('--stage-h',(isVideo()?stagecol.offsetHeight:0)+'px');return}
  const box=scr.parentElement;let w=box.clientWidth,h;
  if(step===1){h=view.clientHeight-(48+8+24)}/* the still sits exactly where the screen will be: the same height account as the video steps */
  else{const pl=box.parentElement;h=pl.clientHeight-(below?below.offsetHeight+8:0)}
  const vw=Math.max(240,Math.floor(Math.min(w,h*16/9)));
  scr.style.width=vw+'px';if(below)below.style.width=vw+'px';
}
new ResizeObserver(()=>fitScreen()).observe(stagecol);
addEventListener('resize',()=>{applyBench()});

/* ---------- the stage, by step ---------- */
function render(){
  stagecol.classList.toggle('noamb',step===1||step===6);stagecol.classList.toggle('video',isVideo());
  const old=stagecol.querySelector('.wrapbg');if(old)old.remove();
  view.className='view'+(isVideo()?'':' scroll');
  [v1,v2,v3,null,v5,v6][step-1]();
}
/* 预习 */
function v1(){
  view.innerHTML=`<div class="pre"><div class="fitbox"><div class="screen" id="screen"><img class="still" src="${L.poster}" alt=""><div class="cap"><div><h2>${esc(lesson.title)}<span>${esc(lesson.cn)}</span></h2><p>${esc(lesson.summary||'')}</p></div><div class="go"><button class="btn btn-amber" id="start">开始看剧 · ${lesson.duration}</button><div class="t3">${DLG.length} 句对白 · 本课约 12 分钟</div></div></div></div></div>
    <div class="cols"><div><h4>本课 ${L.keywords.length} 个词 · 点开看释义</h4><div class="words">${L.keywords.map((k,i)=>`<span class="kw" data-kw="${i}" tabindex="0" role="button">${esc(k.word)}<i>${esc(k.definition_cn)}</i></span>`).join('')}</div></div>
      <div><h4>1 个语法点</h4><div class="gram">${esc(lesson.grammar||L.knowledge_points[0].title)}<small>${L.knowledge_points.length} 个知识点 · ${L.liaisons.length} 处连读 · 都在右栏</small></div></div></div></div>`;
  view.querySelector('#start').onclick=()=>go(2);
  requestAnimationFrame(fitScreen);
}
/* 看剧 */
function v2(){
  view.innerHTML='';const p=mkPlayer({});view.appendChild(p);
  video.addEventListener('ended',()=>{toast('看完了，去逐句跟读')});
  requestAnimationFrame(fitScreen);
}
/* 逐句跟读: the same player; the sentence card lives in the right panel's 原文 tab */
function v3(){
  view.innerHTML='';const p=mkPlayer({shadow:true});view.appendChild(p);
  si=Math.min(si,DLG.length-1);p.setSeg(DLG[si]);video.currentTime=DLG[si].s;
  if(!panelOpen){panelOpen=true;saveUI()}
  document.onkeydown=e=>{if(step!==3||e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||Layers.top())return;
    if(e.key==='ArrowRight'&&si<DLG.length-1){e.preventDefault();pick(si+1)}else if(e.key==='ArrowLeft'&&si>0){e.preventDefault();pick(si-1)}
    else if(e.key===' '){e.preventDefault();video.paused?p.playSeg(DLG[si]):video.pause()}else if(e.key==='r'||e.key==='R'){readOnce()}};
  requestAnimationFrame(fitScreen);
}
function pick(i){si=i;if(player)player.playSeg(DLG[si]);paintTab();}
function readOnce(){session.reads[si]=(session.reads[si]||0)+1;const c=panel.querySelector('#cnt');if(c)c.textContent=session.reads[si];if(player)player.playSeg(DLG[si]);paintTab();renderAction();}
function syncShadowToggles(){const a=panel.querySelector('#tgLoop'),b=panel.querySelector('#tgSlow');if(a)a.classList.toggle('on',loop);if(b)b.classList.toggle('on',slow)}

/* 练习 (as v1.0) */
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function buildQuiz(){
  const q=[];const kw=L.keywords;
  shuffle(kw).slice(0,4).forEach(k=>q.push({type:'词义选择',q:k.word,hint:'选出这个词在本课里的意思',ans:k.definition_cn,opts:shuffle([k.definition_cn,...shuffle(kw.filter(x=>x!==k)).slice(0,3).map(x=>x.definition_cn)])}));
  shuffle(L.liaisons).slice(0,3).forEach(l=>q.push({type:'连读匹配',q:l.original,hint:`出自「${l.context_sentence}」· 母语者会怎么读？`,ans:l.spoken,opts:shuffle([l.spoken,...shuffle(L.liaisons.filter(x=>x!==l)).slice(0,3).map(x=>x.spoken)])}));
  shuffle(DLG.filter(s=>s.en.split(' ').length>=4&&s.en.split(' ').length<=9)).slice(0,2).forEach(s=>q.push({type:'句子重组',q:s.cn,hint:'按顺序点词，拼出这句英文',ans:s.en,words:shuffle(s.en.split(' '))}));
  return q;
}
function v5(){
  if(!session.quiz)session.quiz={qs:buildQuiz(),i:0,right:0,wrong:[]};
  const Q=session.quiz;
  if(Q.i>=Q.qs.length){const sc=Math.round(Q.right/Q.qs.length*100);session.score=sc;prog.score=sc;if(!prog.done){prog.done=true;prog.doneAt=State.today()}if(prog.read==null)prog.read=Object.keys(session.reads).length;Q.wrong.forEach(w=>{if(!S.wrong.find(x=>x.q===w.q))S.wrong.push(Object.assign({addedAt:State.today()},w))});State.touch();State.save();
    view.innerHTML=`<div class="quiz"><div class="score"><div class="eyebrow">本课练习</div><div class="big">${sc}</div><p>${Q.qs.length} 题答对 ${Q.right} 题${Q.wrong.length?` · ${Q.wrong.length} 题已进错题本`:' · 全对'}</p><div style="margin-top:var(--space-32)"><button class="btn btn-ghost" id="again">再练一遍</button></div></div></div>`;
    view.querySelector('#again').onclick=()=>{session.quiz=null;v5();renderAction()};renderAction();renderRail();return}
  const cq=Q.qs[Q.i];
  view.innerHTML=`<div class="quiz"><div class="top"><span>第 <b>${Q.i+1}</b>/${Q.qs.length} 题</span><span>答对 <b>${Q.right}</b></span></div>
    <div class="q"><div class="ty">${cq.type}</div><h3>${esc(cq.q)}</h3><div class="hint">${esc(cq.hint)}</div>
    ${cq.opts?`<div class="opts">${cq.opts.map(o=>`<button>${esc(o)}</button>`).join('')}</div>`:`<div class="built" id="built"></div><div class="chips" id="chips">${cq.words.map((w,i)=>`<button data-i="${i}">${esc(w)}</button>`).join('')}</div>`}
    <div class="fb"><div class="msg" id="msg"></div><div id="nxwrap"></div></div></div></div>`;
  const msg=view.querySelector('#msg'),nxw=view.querySelector('#nxwrap');
  function finish(ok){msg.textContent=ok?'答对了':`正确答案：${cq.ans}`;msg.className='msg '+(ok?'ok':'bad');if(ok)Q.right++;else Q.wrong.push({q:cq.q,a:cq.ans,lid,type:cq.type});
    nxw.innerHTML=`<button class="btn btn-amber btn-sm" id="qn">${Q.i+1<Q.qs.length?'下一题 →':'看得分 →'}</button>`;nxw.querySelector('#qn').onclick=()=>{Q.i++;v5();view.scrollTop=0}}
  if(cq.opts){view.querySelectorAll('.opts button').forEach(b=>b.onclick=()=>{const ok=b.textContent===cq.ans;b.classList.add(ok?'ok':'bad');view.querySelectorAll('.opts button').forEach(x=>{x.disabled=true;if(x.textContent===cq.ans)x.classList.add('ok')});finish(ok)})}
  else{const built=view.querySelector('#built');let picked=[];
    const paint=()=>{built.innerHTML=picked.map((p,k)=>`<span data-k="${k}">${esc(cq.words[p])}</span>`).join('');built.querySelectorAll('span').forEach(s=>s.onclick=()=>{const k=+s.dataset.k;const w=picked.splice(k,1)[0];const c=view.querySelector(`#chips [data-i="${w}"]`);c.disabled=false;c.style.opacity=1;paint()});
      if(picked.length===cq.words.length){const sent=picked.map(p=>cq.words[p]).join(' ');const ok=sent===cq.ans;built.classList.add(ok?'ok':'bad');finish(ok);built.querySelectorAll('span').forEach(s=>s.onclick=null)}};
    view.querySelectorAll('#chips button').forEach(b=>b.onclick=()=>{picked.push(+b.dataset.i);b.disabled=true;b.style.opacity=.3;paint()})}
}
/* 结课 (as v1.0) */
function v6(){
  if(!prog.done)prog.step=6;if(prog.read==null&&Object.keys(session.reads).length)prog.read=Object.keys(session.reads).length;State.save();
  const nxL=series.lessons.find(l=>l.n===lesson.n+1);const nxMade=nxL&&nxL.lid;const altLid=Cat.nextMade(lid);const alt=altLid?Cat.lessonByLid(altLid):null;
  const hasScore=session.score!=null||prog.score!=null;const sc=session.score!=null?session.score:(prog.score!=null?prog.score:'–');
  const bg=document.createElement('div');bg.className='wrapbg'+(nxMade?'':' soon');bg.innerHTML=`<img src="${nxMade?nxL.poster:L.poster}" alt="">`;stagecol.prepend(bg);
  const next=nxMade?`<div class="next"><div class="eyebrow">下一集 · ${series.short} 第 ${nxL.n} 集</div><h3>${esc(nxL.title)}<span>${esc(nxL.cn)}</span></h3><p>${esc(nxL.summary||'')}</p><div class="acts" style="margin-top:var(--space-24);display:flex;justify-content:flex-end;gap:var(--space-12)"><a class="btn btn-amber" data-finish href="lesson-b.html?id=${nxL.lid}">开始下一集 →</a></div></div>`
    :`<div class="next"><div class="eyebrow">下一集 · ${series.short} 第 ${nxL?nxL.n:lesson.n} 集${nxL?' · 即将上线':''}</div><h3>${esc(nxL?nxL.title:'本系列最后一集')}<span>${esc(nxL?nxL.cn:'')}</span></h3>${alt?`<p>${nxL?'制作中。先去别的剧看看：':''}${alt.series.short} 第 ${alt.lesson.n} 集 · ${esc(alt.lesson.title)}</p><div class="acts" style="margin-top:var(--space-24);display:flex;justify-content:flex-end;gap:var(--space-12)"><a class="btn btn-amber" data-finish href="lesson-b.html?id=${alt.lesson.lid}">看 ${alt.series.short} 第 ${alt.lesson.n} 集 →</a></div>`:`<p>${nxL?'制作中，上线后在课程页就能看到。':'新的剧集上线后在课程页就能看到。'}</p><div class="acts" style="margin-top:var(--space-24);display:flex;justify-content:flex-end;gap:var(--space-12)"><a class="btn btn-amber" data-finish href="course.html?series=${series.id}">回到课程页 →</a></div>`}</div>`;
  view.innerHTML=`<div class="wrap7"><div class="sum"><h2>${hasScore||prog.done?`第 ${lesson.n} 集学完了`:`第 ${lesson.n} 集 · 结课`}<small>${series.short} · ${esc(lesson.title)} · ${esc(lesson.cn)}</small></h2>
      <div class="stats"><div><b>${prog.read||0}</b><span>跟读句数 / ${DLG.length}</span></div><div><b>${L.keywords.length}</b><span>学到的词 · ${session.added.size} 个进生词本</span></div><div><b>${sc}</b><span>练习得分</span></div></div>
      ${hasScore||prog.done?'':`<div class="undone"><span>还没做练习，做完练习这一集才记为完成。</span><button class="btn btn-ghost btn-sm" id="toQuiz">去做练习</button></div>`}
      <div class="acts"><a class="btn btn-ghost" data-finish href="course.html?series=${series.id}">回到课程页</a><a class="btn btn-ghost" data-finish href="me.html">看我的进步</a></div></div>${next}</div>`;
  const tq=view.querySelector('#toQuiz');if(tq)tq.onclick=()=>go(5);
  view.querySelectorAll('[data-finish]').forEach(a=>a.addEventListener('click',()=>{if(!prog.done){prog.done=true;prog.doneAt=State.today()}if(prog.read==null)prog.read=Object.keys(session.reads).length;State.touch();State.save()}));
}

/* ---------- right: the knowledge panel ---------- */
function openTab(id){tab=id;if(!panelOpen){panelOpen=true;saveUI()}renderPanel();applyBench();}
function renderPanel(){
  panel.innerHTML=`<div class="ptabs" role="tablist">${RES.map(r=>`<button class="tab ${tab===r.id?'on':''}" role="tab" aria-selected="${tab===r.id}" data-tab="${r.id}">${r.short}</button>`).join('')}<span class="sp"></span><button class="ico" id="exportNotes" title="导出本课笔记">${I.down}</button><button class="ptg" id="panelTg" title="收起知识栏" aria-expanded="true">${I.chevR}</button></div><div class="pbody" id="pbody"></div>
    <div class="pedge"><button id="panelTg2" title="展开知识栏" aria-expanded="false">${I.chevL}</button><span class="sep"></span>${RES.map(r=>`<button data-tab="${r.id}" class="${tab===r.id?'on':''}" title="${r.name}">${I[r.id]}</button>`).join('')}<span class="sep"></span><button id="exportNotes2" title="导出本课笔记">${I.down}</button></div>`;
  panel.querySelectorAll('.ptabs .tab').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;renderPanel();applyBench()});
  panel.querySelectorAll('.pedge [data-tab]').forEach(b=>b.onclick=()=>openTab(b.dataset.tab));
  panel.querySelector('#panelTg').onclick=()=>{panelOpen=false;saveUI();applyBench()};
  panel.querySelector('#panelTg2').onclick=()=>{panelOpen=true;saveUI();applyBench()};
  panel.querySelector('#exportNotes').onclick=exportNotes;panel.querySelector('#exportNotes2').onclick=exportNotes;
  paintTab();
}
function paintTab(){
  const body=document.getElementById('pbody');if(!body)return;const shadow=step===3;
  if(tab==='text'){
    const reads=Object.keys(session.reads).length;
    body.innerHTML=`<div class="phint">${shadow?`<span>逐句跟读 · 已读 <b>${reads}</b>/${DLG.length} 句</span><span>← → 换句 · 空格 播放 · R 跟读</span>`:`<span>${DLG.length} 句对白 · 点句跳到那一秒</span><span>点词看释义</span>`}</div><div class="plist">${DLG.map((s,i)=>{const r=session.reads[i]||0,cur=shadow?i===si:s===curSub;
      return `<div class="s ${cur?'cur':''} ${r?'read':''}" data-i="${i}"><span class="n">${String(i+1).padStart(2,'0')}</span><span class="en">${kwWrap(s.en)}</span><span class="k">${r?`跟读 ${r} 遍`:fmt(s.s)}</span><span class="cn">${esc(s.cn)}</span>${shadow&&cur?shadowActs(s,i):''}</div>`}).join('')}</div>`;
    body.querySelectorAll('.plist .s').forEach(d=>d.onclick=e=>{if(e.target.closest('button,a'))return;const i=+d.dataset.i;if(shadow)pick(i);else if(player)player.seek(DLG[i].s,true)});
    const hr=body.querySelector('#hear');if(hr)hr.onclick=()=>player&&player.playSeg(DLG[si]);
    const rd=body.querySelector('#rd');if(rd)rd.onclick=readOnce;
    const tl=body.querySelector('#tgLoop');if(tl)tl.onclick=()=>{loop=!loop;tl.classList.toggle('on',loop);const b=view.querySelector('#loop');if(b)b.classList.toggle('on',loop)};
    const ts=body.querySelector('#tgSlow');if(ts)ts.onclick=()=>{slow=!slow;ts.classList.toggle('on',slow);const b=view.querySelector('#slow');if(b)b.classList.toggle('on',slow);if(video)video.playbackRate=slow?(SET.slow||0.75):1};
    const nx=body.querySelector('#nxs');if(nx)nx.onclick=()=>{if(si===DLG.length-1){prog.read=Object.keys(session.reads).length;State.save();go(5)}else pick(si+1)};
    revealRow(body);
  }else if(tab==='vocab'){
    body.innerHTML=`<div class="phint"><span>本课 ${L.keywords.length} 个词 · 播到那句时点亮</span><span>点卡回到出处</span></div><div class="pcards">${L.keywords.map((k,i)=>{const src=firstSentenceWith(i);const lit=curSub&&kwIn(curSub).includes(i);
      return `<div class="vcard ${lit?'lit':''}" id="vc${i}" data-i="${i}"><div class="w"><span>${esc(k.word)}</span><button title="发音" data-say="${i}">${I.ear2}</button></div><div class="pos">${esc(k.pos)} · ${esc(k.difficulty)} · ${esc(k.register)}</div><div class="def">${esc(k.definition_cn)}</div><div class="use">${esc(k.usage_note)}</div>${k.common_mistake?`<div class="mis"><b>易错 </b>${esc(k.common_mistake)}</div>`:''}<div class="foot"><span class="src">${src?`出处 ${fmt(src.s)}`:'片尾关键词'}</span><button class="add ${session.added.has(k.word)?'on':''}" data-w="${i}">${session.added.has(k.word)?'已在生词本':'+ 生词本'}</button></div></div>`}).join('')}</div>`;
    body.querySelectorAll('.add').forEach(b=>b.onclick=e=>{e.stopPropagation();toggleWord(L.keywords[+b.dataset.w])});
    body.querySelectorAll('[data-say]').forEach(b=>b.onclick=e=>{e.stopPropagation();speak(L.keywords[+b.dataset.say].word,audioFor(lid,'kw-'+b.dataset.say))});
    body.querySelectorAll('.vcard').forEach(c=>c.onclick=e=>{if(e.target.closest('button'))return;const src=firstSentenceWith(+c.dataset.i);if(src)seekSentence(src)});
  }else if(tab==='lia'){
    body.innerHTML=`<div class="phint"><span>${L.liaisons.length} 处连读 · 每条都能听原声</span><span>点句子定位视频</span></div><div class="pcards">${L.liaisons.map((x,j)=>{const s=clipSpan(x);const lit=curSub&&liaisonsOf(curSub).includes(x);
      return `<div class="lcard ${lit?'lit':''}" id="lc${j}"><div class="top"><div class="pair">${esc(x.original)} → <b>${esc(x.spoken)}</b></div><div class="btns"><button class="clipbtn" data-clip="${j}" data-clip-kind="phrase" title="听连读词">${I.ear}<span>连读词</span></button><button class="clipbtn" data-clip="${j}" data-clip-kind="sentence" title="听整句">${I.play}<span>整句</span></button></div></div>
      <div class="ipa">${esc(x.ipa_spoken)}</div><span class="rule">${esc(x.rule)}</span><div class="ctx" data-t="${s.s}" title="视频跳到这一句">${kwWrap(s.en)}<small>${esc(s.cn)} · ${fmt(s.s)}</small></div><p>${esc(x.explanation)}</p>${(x.more_examples||[]).length?`<div class="more">也这样读：${x.more_examples.map(m=>`<span>${esc(m)}</span>`).join('')}</div>`:''}</div>`}).join('')}</div>`;
    body.querySelectorAll('.ctx').forEach(c=>c.onclick=e=>{if(e.target.closest('.kw'))return;const s=L.subs.find(q=>q.s===+c.dataset.t);if(s)seekSentence(s)});
  }else{
    body.innerHTML=`<div class="phint"><span>${L.knowledge_points.length} 个知识点</span><span>${lesson.grammar?`语法点：${esc(lesson.grammar)}`:''}</span></div><div class="pcards">${L.knowledge_points.map(k=>`<div class="kcard"><div class="ty">${esc(k.type)}</div><h4>${esc(k.title)}</h4><p>${esc(k.explanation)}</p><div class="exs">${(k.examples||[]).map(e=>`<div>${kwWrap(e)}</div>`).join('')}</div></div>`).join('')}</div>`;
  }
}
function shadowActs(s,i){const lia=liaisonsOf(s);const r=session.reads[i]||0;
  return `<div class="acts"><button class="btn btn-ghost" id="hear">${I.ear2}听这句</button><button class="btn btn-amber" id="rd">${I.mic}跟读 +1</button><span class="cnt" id="cnt">${r||''}</span><button class="tg ${loop?'on':''}" id="tgLoop">循环</button><button class="tg ${slow?'on':''}" id="tgSlow">慢速 ${SET.slow||0.75}x</button><button class="tg" id="nxs">${i===DLG.length-1?'跟读完成 →':'下一句 →'}</button></div>
    <div class="lia">${lia.length?`本句连读 ${lia.map(x=>{const j=L.liaisons.indexOf(x);return `<span class="pr">${esc(x.original)} → <b>${esc(x.spoken)}</b><button class="clipbtn" data-clip="${j}" data-clip-kind="phrase" title="听这个连读" aria-label="听这个连读">${I.ear}</button></span>`}).join('')}`:'这一句没有特别的连读，按自然语速读即可。'}</div>`}
/* seek the video to a sentence from a card; in 跟读态 that also makes it the current sentence */
function seekSentence(s){const i=DLG.indexOf(s);
  if(step===3){if(i>=0){si=i;if(player)player.playSeg(s)}return}
  if(!isVideo()){go(2,{keepTab:true});requestAnimationFrame(()=>{if(player)player.seek(s.s,true)});return}
  if(player)player.seek(s.s,true)}
/* keep the current row inside the scrolling list (scrollIntoView would scroll the window too) */
function revealRow(body){const c=body.querySelector('.plist .s.cur');if(!c)return;const top=c.offsetTop-body.offsetTop;const h=body.clientHeight;
  if(top<body.scrollTop+40||top+c.offsetHeight>body.scrollTop+h-40)body.scrollTop=Math.max(0,top-h/2+c.offsetHeight/2)}
/* playback moved to another sentence: the panel follows without a repaint */
function onSubChange(s){const body=document.getElementById('pbody');if(!body)return;
  if(tab==='text'&&step!==3){const i=DLG.indexOf(s);body.querySelectorAll('.plist .s').forEach((d,k)=>d.classList.toggle('cur',k===i));if(i>=0)revealRow(body)}
  else if(tab==='vocab'){const ks=kwIn(s);body.querySelectorAll('.vcard').forEach(c=>c.classList.toggle('lit',ks.includes(+c.dataset.i)))}
  else if(tab==='lia'){const ls=s?liaisonsOf(s):[];body.querySelectorAll('.lcard').forEach((c,j)=>c.classList.toggle('lit',ls.includes(L.liaisons[j])))}
}

/* ---------- export this lesson's notes as Markdown (as v1.0) ---------- */
function exportNotes(){
  const lines=[`# ${series.short} · 第 ${lesson.n} 集 · ${lesson.title}（${lesson.cn}）`,'',lesson.summary?`> ${lesson.summary}`:'',lesson.grammar?`语法点：${lesson.grammar}`:'','',`## 本课 ${L.keywords.length} 个词`,''];
  L.keywords.forEach(k=>{lines.push(`### ${k.word}  ·  ${k.pos} · ${k.difficulty}`,`- 释义：${k.definition_cn}`,`- 用法：${k.usage_note}`);if(k.common_mistake)lines.push(`- 易错：${k.common_mistake}`);(k.more_examples||[]).forEach(e=>lines.push(`- 例句：${e}`));lines.push('')});
  lines.push('## 知识点','');L.knowledge_points.forEach(k=>{lines.push(`### ${k.title}  ·  ${k.type}`,k.explanation);(k.examples||[]).forEach(e=>lines.push(`- 课内：${e}`));(k.extended_examples||[]).forEach(e=>lines.push(`- 拓展：${e}`));lines.push('')});
  lines.push('## 连读','');L.liaisons.forEach(x=>{const s=clipSpan(x);lines.push(`### ${x.original} → ${x.spoken}  ${x.ipa_spoken}`,`- 规则：${x.rule}`,`- 出处：${s.en}（${fmt(s.s)}）`,`- 讲解：${x.explanation}`);(x.more_examples||[]).forEach(e=>lines.push(`- 也这样读：${e}`));lines.push('')});
  lines.push(`## 全部对白 · ${DLG.length} 句`,'');DLG.forEach((s,i)=>lines.push(`${String(i+1).padStart(2,'0')}  ${s.en}`,`    ${s.cn}`));if(TAIL.length){lines.push('',`## 片尾关键词`,'',TAIL.map(s=>s.en).join(' · '))}
  const md=lines.join('\n');
  try{const blob=new Blob([md],{type:'text/markdown;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`默识 ${series.short} 第${lesson.n}集 ${lesson.title} 笔记.md`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);toast('已导出本课笔记（Markdown）')}
  catch(e){const show=()=>openModal({t:'本课笔记',b:`<p class="note">这个浏览器没让下载文件，全选下面的内容复制即可。</p><textarea readonly class="notes" rows="12">${esc(md)}</textarea>`});
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(md).then(()=>toast('没能导出，把内容复制到剪贴板了'),show);else show()}
}

/* ---------- drawer: the course catalogue (as v1.0, links to this version) ---------- */
const drawer=document.getElementById('drawer'),mask=document.getElementById('mask');
let dsid=series.id;
function openDrawer(){document.body.classList.add('drawer-open');paintDrawer();Layers.open('drawer',62,()=>{document.body.classList.remove('drawer-open');const o=document.getElementById('openCat');if(o)o.focus()},drawer);const c=drawer.querySelector('#dclose');if(c)c.focus()}
function closeDrawer(){Layers.close('drawer')}
mask.addEventListener('click',()=>{if(Layers.isOpen('drawer'))closeDrawer();else closeSheet()});
function paintDrawer(){
  const s=Cat.bySeries(dsid);
  drawer.innerHTML=`<div class="dh"><b>课程</b><button id="dclose" aria-label="关闭">${I.x}</button></div>
    <div class="tabs">${Cat.series.map(x=>`<button data-s="${x.id}" class="${x.id===dsid?'on':''}">${x.short}</button>`).join('')}</div>
    <div class="list">${s.units.map((u,i)=>{const ls=s.lessons.filter(l=>l.n>=u.range[0]&&l.n<=u.range[1]);const made=ls.filter(l=>l.lid);if(!made.length)return '';
      return `<div class="u"><span>${String(i+1).padStart(2,'0')} · ${u.title}</span><span>${u.range[0]}–${u.range[1]}</span></div>`+
        made.map(l=>{const p=S.progress[l.lid];const st=l.lid===lid?'正在学':p?(p.done?'已完成':`学到第 ${p.step} 步`):'未开始';
          return `<a class="l ${l.lid===lid?'cur':''}" href="lesson-b.html?id=${l.lid}${p&&!p.done?`&step=${p.step}`:''}"><div class="th"><img src="${l.poster}" alt=""></div><div><div class="tt">${esc(l.title)}<span>${esc(l.cn)}</span></div><div class="st">第 ${l.n} 集 · ${l.duration} · ${st}</div></div></a>`}).join('')}).join('')+
      (()=>{const r=Cat.soonRange(s);return r?`<div class="u"><span>即将上线</span><span>${r.a}–${r.b}</span></div><div class="soon"><div class="th">${r.a}–${r.b}</div><div class="nm">${r.n} ${Cat.noun(s).lesson}制作中${r.units.length?` · ${r.units.map(u=>u.title).join(' / ')}`:''}</div></div>`:''})()}</div>`;
  drawer.querySelector('#dclose').onclick=closeDrawer;
  drawer.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{dsid=b.dataset.s;paintDrawer();drawer.querySelector('.tabs button.on').focus()});
  revealIn(drawer.querySelector('.tabs'),drawer.querySelector('.tabs button.on'));
}

renderAll();
})();
