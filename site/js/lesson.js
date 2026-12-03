/* 默识 · 学习页：六步、放映、跟读、词卡、练习、结课、课程浮层 */
(function(){
const S=State.get();
const lid=qs('id')||'lle1-01';
const found=Cat.lessonByLid(lid);
if(!found){location.replace('course.html');return}
const {series,lesson}=found; const L=window.LESSONS[lid]; const unit=Cat.unitOf(series,lesson.n);
/* D-05: the subtitle track ends with an on-screen key-word list; everything the learner reads, shadows, is quizzed on and is counted against is the dialogue */
const DLG=Cat.dialogue(L), TAIL=Cat.tailWords(L);
const SET=S.settings||(S.settings={sub:'both',slow:0.75,lang:'zh'});
let step=Math.min(6,Math.max(1,parseInt(qs('step')||'1',10)));
const prog=S.progress[lid]||(S.progress[lid]={step:1});
const session={reads:{},added:new Set(S.words.filter(w=>w.lid===lid).map(w=>w.w)),score:null,quiz:null};
let video=null, loop=true, slow=false, subMode=SET.sub||'both', ticker=null;
window.onSettings=st=>{subMode=st.sub||'both';if(video&&slow)video.playbackRate=st.slow||0.75};
/* media: the episode streams natively (GitHub Pages answers Range requests, so the seek bar works without a blob);
   desktop preloads the file, phones only the metadata until the person presses play */
const PHONE=matchMedia('(max-width:760px)');
/* GitHub Pages answers Range requests, so the file is seekable at once. A plain static server (python3 -m http.server) is not:
   the seekable range stops at what has downloaded. Then, once, the file is fetched whole and swapped in as a blob. */
let blobUrl=null,blobJob=null;
function ensureSeekable(v){if(blobUrl||blobJob||location.protocol==='file:'||!v.duration)return;
  const ok=v.seekable.length&&v.seekable.end(v.seekable.length-1)>=v.duration-0.5;if(ok)return;
  blobJob=fetch(L.video).then(r=>r.ok?r.blob():Promise.reject()).then(b=>{blobUrl=URL.createObjectURL(b);const cur=video;if(cur&&cur.isConnected){const t=cur.currentTime,paused=cur.paused;cur.src=blobUrl;cur.load();cur.addEventListener('loadedmetadata',()=>{cur.currentTime=t;if(!paused)cur.play().catch(()=>{})},{once:true})}}).catch(()=>{blobJob=null})}
const PRELOAD=PHONE.matches?'metadata':'auto';
const toast=window.toast;

/* header */
const hdr=renderHeader({solid:true,center:`<div class="stepbar" id="stepbar"></div>`});
const left=document.createElement('div');left.className='hdr-left';
left.innerHTML=`<a class="back" href="course.html?series=${series.id}"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg><span>课程</span></a><button class="cat" id="openCat"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h10"/></svg><span>课程目录</span></button>`;
hdr.querySelector('.brand').after(left);
hdr.querySelector('.brand').innerHTML='<span class="mark"></span>';
document.getElementById('openCat').addEventListener('click',openDrawer);
document.getElementById('amb').style.backgroundImage=`url(${L.poster})`;

const stepbar=document.getElementById('stepbar');
function renderStepbar(){
  stepbar.innerHTML=Cat.stepNames.map((n,i)=>`<button data-s="${i+1}" class="${i+1<step?'done':i+1===step?'cur':''}"><span class="k">${i+1<step?'✓':i+1}</span>${n}<span class="t">${Cat.stepTimes[i]}</span></button>`).join('<span class="ln"></span>');
  stepbar.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>go(+b.dataset.s)));
  const cur=stepbar.querySelector('.cur');const sc=stepbar.closest('.hdr-center')||stepbar;requestAnimationFrame(()=>revealIn(sc,cur));
}
function go(n,anchor){
  stopVideo();step=n;
  if(!prog.done){prog.step=Math.max(prog.step||1,n)}   /* a finished lesson keeps its step; only 'last' moves */
  S.last={lid,step:n};State.touch();State.save();
  history.replaceState(null,'',`?id=${lid}&step=${n}`);
  renderStepbar();render();scrollTo(0,0);
  if(anchor){const el=document.getElementById(anchor);if(el)requestAnimationFrame(()=>el.scrollIntoView({block:'start'}))}
}
function stopVideo(){if(video){video.pause();video=null}if(ticker){cancelAnimationFrame(ticker);ticker=null}}
const esc=window.escHtml;
/* play a slice of the episode's own audio: a whole sentence, or a phrase inside it (span estimated by its position in the line) */
let clipEl=null,clipStop=null;
/* R-10: a liaison's subtitle_index counts the FULL subs array; the sentence list is the dialogue slice, so match through subs.indexOf */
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
document.addEventListener('click',e=>{const b=e.target.closest('[data-clip]');if(!b)return;const x=L.liaisons[+b.dataset.clip];if(b.dataset.clipKind==='phrase')playPhrase(x,b);else playSentence(x,b)});
/* wrap the lesson's keywords inside a sentence so they can be tapped */
const kwList=L.keywords.map((k,i)=>({k,i,re:new RegExp('(^|[^A-Za-z])('+k.word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/'/g,"['’]")+')(?=$|[^A-Za-z])','i')})).sort((a,b)=>b.k.word.length-a.k.word.length);
function kwWrap(text){let out=esc(text);kwList.forEach(({k,i,re})=>{out=out.replace(re,(m,p,w)=>`${p}<span class="kw" data-kw="${i}" tabindex="0" role="button">${w}</span>`)});return out}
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
const view=document.getElementById('view'),nav=document.getElementById('stepnav');
function stepNav(prevLbl,nextLbl,nextFn){
  nav.innerHTML=`<div>${step>1?`<button class="btn btn-ghost btn-sm" id="prev">← ${prevLbl||Cat.stepNames[step-2]}</button>`:''}</div>
    <div class="t3">第 ${step}/6 步 · ${Cat.stepTimes[step-1]}</div>
    <div>${step<6?`<button class="btn btn-amber" id="next">${nextLbl||'下一步 · '+Cat.stepNames[step]} →</button>`:''}</div>`;
  const p=nav.querySelector('#prev');if(p)p.onclick=()=>go(step-1);
  const nx=nav.querySelector('#next');if(nx)nx.onclick=nextFn||(()=>go(step+1));
}
function stageHead(){return `<div class="stagehead"><div><div class="eyebrow">${series.short} · ${unit?unit.title:''} · 第 ${lesson.n} 集 · ${Cat.stepNames[step-1]}</div><h1>${esc(lesson.title)}<span>${esc(lesson.cn)}</span></h1></div></div>`}
function render(){ document.querySelector('.stage').classList.remove('noamb'); view.className=view.className.replace(/\bs[1-6]\b/g,'').trim()+' s'+step; const old=document.querySelector('.wrapbg'); if(old) old.remove(); view.classList.toggle('centered',step===5); const fit=step===3&&!matchMedia('(max-width:1000px)').matches; view.classList.toggle('fit',fit); document.querySelector('.stage').classList.toggle('fitstage',fit); [v1,v2,v3,v4,v5,v6][step-1](); if(step>1){view.insertAdjacentHTML('afterbegin',stageHead())} }

/* ---------- 1 预习 ---------- */
function v1(){
  document.querySelector('.stage').classList.add('noamb');
  view.innerHTML=`<div class="pre2"><div class="pic"><img src="${L.poster}" alt=""><div class="t"><div><div class="eyebrow">${series.short} · ${unit?unit.title:''} · 第 ${lesson.n} 集</div>
      <h1 data-role="title">${esc(lesson.title)}<span>${esc(lesson.cn)}</span></h1><p class="scene" data-role="reader">${esc(lesson.summary||'')}</p></div>
      <div class="go"><button class="btn btn-amber" id="start">开始看剧 · ${lesson.duration}</button><div class="t3">${DLG.length} 句对白 · 六步约 12 分钟</div></div></div></div>
    <div class="cols"><div><h4>本课 ${L.keywords.length} 个词</h4><div class="words">${L.keywords.map(k=>`<span>${esc(k.word)}<i>${esc(k.definition_cn)}</i></span>`).join('')}</div></div>
      <div><h4>1 个语法点</h4><div class="gram">${esc(lesson.grammar||L.knowledge_points[0].title)}<small>${L.knowledge_points.length} 个知识点 · ${L.liaisons.length} 处连读</small></div></div></div></div>`;
  view.querySelector('#start').onclick=()=>go(2);
  stepNav(null,'看剧');
}

/* ---------- video kit ---------- */
function subAt(t){return L.subs.find(s=>t>=s.s&&t<s.e)||(t<L.subs[0].s?L.subs[0]:null)}
function mkPlayer(opts){
  const wrap=document.createElement('div');wrap.className=opts.cls||'';
  wrap.innerHTML=`<div class="screen paused"><video src="${blobUrl||L.video}" poster="${L.poster}" preload="${PRELOAD}" playsinline></video><div class="bigplay"><i></i></div><div class="verr" hidden><div><button class="btn btn-ghost btn-sm" data-retry>重试</button><a class="btn btn-ghost btn-sm" href="${L.video}" download>下载视频</a></div></div></div>
    <div class="below"><div class="verr-note" hidden>视频没加载出来，检查网络后重试</div><div class="sub" id="sub"><div class="en">&nbsp;</div><div class="cn"></div></div>
    <div class="ctrl"><div class="grp"><button class="play" id="play" aria-label="播放"></button>
      <button id="b3" title="后退 3 秒"><svg viewBox="0 0 24 24"><path d="M11 17l-5-5 5-5M18 17l-5-5 5-5"/></svg>3s</button><button id="f3" title="前进 3 秒">3s<svg viewBox="0 0 24 24"><path d="M13 7l5 5-5 5M6 7l5 5-5 5"/></svg></button></div>
      <div class="seek"><span id="tc">0:00</span><div class="track" id="track"><div class="rail"><div class="seg" id="segm" style="display:none"></div><div class="fill" id="fill"></div><div class="knob" id="knob" style="left:0"></div></div></div><span id="td">${lesson.duration}</span></div>
      <div class="grp">${opts.shadow?`<button id="loop" class="on" title="循环本句">循环</button><button id="slow" title="慢速 ${SET.slow||0.75}x">慢速 ${SET.slow||0.75}x</button>`:`<button id="spd">1.0x</button><button id="subm" class="${subMode==='off'?'on':''}">${({both:'双语',en:'英文',cn:'中文',off:'无字幕'})[subMode]}</button>`}</div></div></div>`;
  let seg=null;
  const v=wrap.querySelector('video'),scr=wrap.querySelector('.screen'),play=wrap.querySelector('#play');
  const icons={play:'<svg class="f" viewBox="0 0 24 24"><path d="M7 5v14l12-7z"/></svg>',pause:'<svg class="f" viewBox="0 0 24 24"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>'};
  play.innerHTML=icons.play;
  v.addEventListener('play',()=>{scr.classList.remove('paused');play.innerHTML=icons.pause});
  v.addEventListener('pause',()=>{scr.classList.add('paused');play.innerHTML=icons.play});
  v.addEventListener('loadedmetadata',()=>{wrap.querySelector('#td').textContent=fmt(v.duration);if(!PHONE.matches)ensureSeekable(v)});
  v.addEventListener('play',()=>{if(PHONE.matches)ensureSeekable(v)},{once:true});
  /* error state: poster stays, the screen explains, retry reloads the same src */
  const verr=wrap.querySelector('.verr'),vnote=wrap.querySelector('.verr-note'),ctrl=wrap.querySelector('.ctrl');let fails=0;
  v.addEventListener('error',()=>{fails++;verr.hidden=false;vnote.hidden=false;vnote.textContent='视频没加载出来，检查网络后重试'+(fails>=3?'，或稍后再来':'');scr.classList.add('err');scr.classList.remove('paused');ctrl.classList.add('disabled')});
  verr.querySelector('[data-retry]').onclick=e=>{e.stopPropagation();verr.hidden=true;vnote.hidden=true;scr.classList.remove('err');scr.classList.add('paused');ctrl.classList.remove('disabled');v.load()};
  verr.addEventListener('click',e=>e.stopPropagation());
  let denied=0;
  const tryPlay=()=>v.play().catch(e=>{if(v.error)return;denied++;toast(denied>1?'这台设备不允许自动播放':'点一下播放键开始')});
  play.onclick=()=>v.paused?tryPlay():v.pause(); scr.onclick=()=>{if(scr.classList.contains('err'))return;v.paused?tryPlay():v.pause()};
  wrap.querySelector('#b3').onclick=()=>{v.currentTime=Math.max(0,v.currentTime-3)};
  wrap.querySelector('#f3').onclick=()=>{v.currentTime=Math.min(v.duration||1e9,v.currentTime+3)};
  const spd=wrap.querySelector('#spd');if(spd)spd.onclick=()=>{const r=[1,0.75,0.5,1.25];const i=(r.indexOf(v.playbackRate)+1)%r.length;v.playbackRate=r[i];spd.textContent=r[i].toFixed(2).replace(/0$/,'')+'x'};
  const sm=wrap.querySelector('#subm');if(sm)sm.onclick=()=>{const m=['both','en','cn','off'],lbl={both:'双语',en:'英文',cn:'中文',off:'无字幕'};subMode=m[(m.indexOf(subMode)+1)%4];sm.classList.toggle('on',subMode==='off');sm.textContent=lbl[subMode];paintSub(v.currentTime,true)};
  const lp=wrap.querySelector('#loop');if(lp)lp.onclick=()=>{loop=!loop;lp.classList.toggle('on',loop)};
  const sl=wrap.querySelector('#slow');if(sl)sl.onclick=()=>{slow=!slow;sl.classList.toggle('on',slow);v.playbackRate=slow?(SET.slow||0.75):1};
  /* seek: click + drag */
  const track=wrap.querySelector('#track'),fill=wrap.querySelector('#fill'),knob=wrap.querySelector('#knob'),tc=wrap.querySelector('#tc');
  let dragging=false;
  const ratioAt=e=>{const r=track.getBoundingClientRect();return Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))};
  const seekTo=e=>{if(!v.duration)return;const t=ratioAt(e)*v.duration;if(seg&&(t<seg.s||t>seg.e))wrap.setSeg(null);v.currentTime=t};
  track.addEventListener('pointerdown',e=>{dragging=true;track.setPointerCapture(e.pointerId);seekTo(e)});
  track.addEventListener('pointermove',e=>{if(dragging)seekTo(e)});
  track.addEventListener('pointerup',e=>{dragging=false});
  track.addEventListener('pointercancel',()=>{dragging=false});
  let lastSub=null;
  function paintSub(t,force){const s=subAt(t);if(s===lastSub&&!force)return;lastSub=s;const el=wrap.querySelector('#sub');
    el.querySelector('.en').innerHTML=s&&subMode!=='cn'&&subMode!=='off'?kwWrap(s.en):'&nbsp;';el.querySelector('.cn').textContent=s&&subMode!=='en'&&subMode!=='off'?s.cn:'';el.classList.toggle('off',subMode==='off');
    if(opts.onSub)opts.onSub(s)}
  function paint(){const d=v.duration||1,t=v.currentTime;const p=(t/d*100)+'%';fill.style.width=p;knob.style.left=p;tc.textContent=fmt(t);paintSub(t);
    if(seg){if(t>=seg.e-0.02){if(loop){v.currentTime=seg.s}else{v.pause();v.currentTime=seg.s}}}
    ticker=requestAnimationFrame(paint)}
  ticker=requestAnimationFrame(paint);
  wrap.setSeg=s=>{seg=s;const sg=wrap.querySelector('#segm');if(s&&v.duration){sg.style.display='block';sg.style.left=(s.s/v.duration*100)+'%';sg.style.width=((s.e-s.s)/v.duration*100)+'%'}else if(s){v.addEventListener('loadedmetadata',()=>{if(video===v&&seg===s)wrap.setSeg(s)},{once:true})}else sg.style.display='none'};
  wrap.playSeg=s=>{wrap.setSeg(s);v.currentTime=s.s;v.playbackRate=slow?(SET.slow||0.75):1;tryPlay()};
  video=v;return wrap;
}

/* ---------- 2 看剧 ---------- */
function v2(){
  view.innerHTML='';const p=mkPlayer({cls:'watch'});view.appendChild(p);
  video.addEventListener('ended',()=>{toast('看完了，去逐句跟读');});
  stepNav('预习','下一步 · 逐句跟读');
}

/* ---------- 3 逐句跟读 ---------- */
let si=0;
function v3(){
  view.innerHTML='';const grid=document.createElement('div');grid.className='shadow';
  const p=mkPlayer({shadow:true});p.querySelector('.sub').classList.add('hidden');grid.appendChild(p);
  const card=document.createElement('div');card.className='card-s';grid.appendChild(card);view.appendChild(grid);
  const dots=document.createElement('div');dots.className='slist';(matchMedia('(max-width:1000px)').matches?grid:p.querySelector('.below')).appendChild(dots);
  function paintCard(){
    const s=DLG[si];const lia=liaisonsOf(s);
    const reads=session.reads[si]||0;
    card.innerHTML=`<div class="no"><span>第 <b>${si+1}</b>/${DLG.length} 句</span><span>${fmt(s.s)} – ${fmt(s.e)}</span></div>
      <div class="en">${kwWrap(s.en)}</div><div class="cn">${esc(s.cn)}</div>
      <div class="acts"><button class="btn btn-ghost" id="hear"><svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14"/></svg>听这句</button>
        <button class="btn btn-amber" id="rd"><svg viewBox="0 0 24 24"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM19 11a7 7 0 0 1-14 0M12 18v3"/></svg>跟读 +1</button><span class="cnt" id="cnt">${reads||''}</span></div>
      <div class="lia"><h5>本句连读</h5>${lia.length?`<div class="sumline">${lia.map(x=>{const j=L.liaisons.indexOf(x);return `<span class="pr"><span>${esc(x.original)} → <b>${esc(x.spoken)}</b></span><button class="clipbtn round" data-clip="${j}" data-clip-kind="phrase" title="听这个连读" aria-label="听这个连读">${window.Icons.ear}</button></span>`}).join('')}<a class="golia" href="?step=4#lia" data-golia="${L.liaisons.indexOf(lia[0])}">去连读模块 →</a></div>`:'<div class="none">这一句没有特别的连读，按自然语速读即可。</div>'}</div>
      <div class="nav"><button class="btn btn-ghost btn-sm" id="pv" ${si===0?'disabled':''}>← 上一句</button><button class="btn btn-ghost btn-sm" id="nx">${si===DLG.length-1?'跟读完成 →':'下一句 →'}</button></div>`;
    card.querySelector('#hear').onclick=()=>p.playSeg(s);
    const gl=card.querySelector('[data-golia]');if(gl)gl.onclick=e=>{e.preventDefault();prog.read=Object.keys(session.reads).length;State.save();go(4,'lia');const tg=document.getElementById('lc'+gl.dataset.golia);if(tg){tg.classList.add('hl');setTimeout(()=>tg.classList.remove('hl'),1600)}};
    card.querySelector('#rd').onclick=()=>{session.reads[si]=(session.reads[si]||0)+1;card.querySelector('#cnt').textContent=session.reads[si];paintDots();p.playSeg(s)};
    card.querySelector('#pv').onclick=()=>{si=Math.max(0,si-1);paintCard();p.playSeg(DLG[si])};
    card.querySelector('#nx').onclick=()=>{if(si===DLG.length-1){prog.read=Object.keys(session.reads).length;State.save();go(4)}else{si++;paintCard();p.playSeg(DLG[si])}};
    paintDots();
  }
  function paintDots(){dots.innerHTML=DLG.map((s,i)=>`<div class="s ${i===si?'cur':''} ${session.reads[i]?'read':''}"><span class="n">${String(i+1).padStart(2,'0')}</span><span class="en">${esc(s.en)}</span><span class="k">${session.reads[i]?`跟读 ${session.reads[i]} 遍`:fmt(s.s)}</span></div>`).join('');dots.querySelectorAll('.s').forEach((d,i)=>d.onclick=()=>{si=i;paintCard();p.playSeg(DLG[i])});const c=dots.querySelector('.s.cur');if(c&&dots.scrollHeight>dots.clientHeight+4){const top=c.offsetTop-dots.offsetTop;if(top<dots.scrollTop||top+c.offsetHeight>dots.scrollTop+dots.clientHeight)dots.scrollTop=top-dots.clientHeight/2+c.offsetHeight/2}}
  paintCard();p.setSeg(DLG[si]);video.currentTime=DLG[si].s;
  view.onkeydown=null;document.onkeydown=e=>{if(step!==3||e.target.tagName==='INPUT'||Layers.top())return;if(e.key==='ArrowRight'&&si<DLG.length-1){si++;paintCard();p.playSeg(DLG[si])}else if(e.key==='ArrowLeft'&&si>0){si--;paintCard();p.playSeg(DLG[si])}else if(e.key===' '){e.preventDefault();video.paused?p.playSeg(DLG[si]):video.pause()}else if(e.key==='r'||e.key==='R'){card.querySelector('#rd').click()}};
  stepNav('看剧','下一步 · 词汇与知识点',()=>{prog.read=Object.keys(session.reads).length;State.save();go(4)});
}

/* ---------- 4 词汇与知识点 ---------- */
function v4(){
  view.innerHTML=`<div class="vocab"><div class="vband"><img src="${L.poster}" alt=""><div class="chips"><span class="cap">这一集里说到的词</span>${L.keywords.map((k,i)=>`<span data-j="${i}" tabindex="0">${esc(k.word)}</span>`).join('')}</div>
      <nav class="anchors" aria-label="本步分节"><a href="#vocab" data-a="vocab">词汇</a><a href="#kp" data-a="kp">知识点</a><a href="#lia" data-a="lia">连读</a></nav></div>
    <h2 id="vocab">本课 ${L.keywords.length} 个词<small>点「+ 生词本」，明天的「今日复习」会再见到它；点喇叭听发音</small></h2><div class="vgrid">${L.keywords.map((k,i)=>`<div class="vcard" id="vc${i}"><div class="w"><span>${esc(k.word)}</span><button title="发音" data-say="${i}"><svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14"/></svg></button></div><div class="pos">${esc(k.pos)} · ${esc(k.difficulty)} · ${esc(k.register)}</div><div class="def">${esc(k.definition_cn)}</div><div class="use">${esc(k.usage_note)}</div>${k.common_mistake?`<div class="mis"><b>易错 </b>${esc(k.common_mistake)}</div>`:''}<div class="foot"><div class="ex">${esc((k.more_examples||[''])[0])}</div><button class="add ${session.added.has(k.word)?'on':''}" data-w="${i}">${session.added.has(k.word)?'已在生词本':'+ 生词本'}</button></div></div>`).join('')}</div>
    <h2 id="kp">${L.knowledge_points.length} 个知识点<small><button class="btn btn-ghost btn-sm" id="exportNotes">${window.Icons.down}导出本课笔记</button></small></h2><div class="kgrid">${L.knowledge_points.map(k=>`<div class="kcard"><div class="ty">${esc(k.type)}</div><h4>${esc(k.title)}</h4><p>${esc(k.explanation)}</p><div class="exs">${(k.examples||[]).map(e=>`<div>${esc(e)}</div>`).join('')}</div></div>`).join('')}</div></div>`;
  view.querySelector('.vocab').insertAdjacentHTML('beforeend',`<h2 id="lia">${L.liaisons.length} 处连读<small>每条都能听原声：整句，或只听连读的那几个词</small></h2><div class="lgrid">${L.liaisons.map((x,j)=>{const s=clipSpan(x);return `<div class="lcard" id="lc${j}"><div class="top"><div class="pair">${esc(x.original)} → <b>${esc(x.spoken)}</b></div><div class="btns"><button class="clipbtn" data-clip="${j}" data-clip-kind="phrase" title="听连读词">${window.Icons.ear}<span>连读词</span></button><button class="clipbtn" data-clip="${j}" data-clip-kind="sentence" title="听整句">${window.Icons.play}<span>整句</span></button></div></div>
      <div class="ipa">${esc(x.ipa_spoken)}</div><span class="rule">${esc(x.rule)}</span><div class="ctx">${kwWrap(s.en)}<small>${esc(s.cn)} · ${fmt(s.s)}</small></div><p>${esc(x.explanation)}</p>${(x.more_examples||[]).length?`<div class="more">也这样读：${x.more_examples.map(m=>`<span>${esc(m)}</span>`).join('')}</div>`:''}</div>`}).join('')}</div>`);
  view.querySelector('#exportNotes').onclick=exportNotes;
  view.querySelectorAll('.anchors a').forEach(a=>a.onclick=e=>{e.preventDefault();document.getElementById(a.dataset.a).scrollIntoView({behavior:'smooth',block:'start'})});
  view.querySelectorAll('.add').forEach(b=>b.onclick=()=>toggleWord(L.keywords[+b.dataset.w]));
  view.querySelectorAll('[data-say]').forEach(b=>b.onclick=()=>speak(L.keywords[+b.dataset.say].word,audioFor(lid,'kw-'+b.dataset.say)));
  view.querySelectorAll('.vband .chips span[data-j]').forEach(c=>{const f=()=>{const el=document.getElementById('vc'+c.dataset.j);el.scrollIntoView({behavior:'smooth',block:'center'});document.querySelectorAll('.vcard').forEach(v=>v.classList.remove('hl'));el.classList.add('hl');setTimeout(()=>el.classList.remove('hl'),1600)};c.onclick=f;c.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();f()}}});
  stepNav('逐句跟读','下一步 · 练习');
}

/* ---------- export this lesson's notes as Markdown ---------- */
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

/* ---------- 5 练习 ---------- */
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
    view.querySelector('#again').onclick=()=>{session.quiz=null;v5()};stepNav('词汇与知识点','结课 →');return}
  const cq=Q.qs[Q.i];
  view.innerHTML=`<div class="quiz"><div class="top"><span>第 <b>${Q.i+1}</b>/${Q.qs.length} 题</span><span>答对 <b>${Q.right}</b></span></div>
    <div class="q"><div class="ty">${cq.type}</div><h3>${esc(cq.q)}</h3><div class="hint">${esc(cq.hint)}</div>
    ${cq.opts?`<div class="opts">${cq.opts.map(o=>`<button>${esc(o)}</button>`).join('')}</div>`:`<div class="built" id="built"></div><div class="chips" id="chips">${cq.words.map((w,i)=>`<button data-i="${i}">${esc(w)}</button>`).join('')}</div>`}
    <div class="fb"><div class="msg" id="msg"></div><div id="nxwrap"></div></div></div></div>`;
  const msg=view.querySelector('#msg'),nxw=view.querySelector('#nxwrap');
  function finish(ok,ansShown){msg.textContent=ok?'答对了':`正确答案：${cq.ans}`;msg.className='msg '+(ok?'ok':'bad');if(ok)Q.right++;else Q.wrong.push({q:cq.type==='句子重组'?cq.q:cq.q,a:cq.ans,lid,type:cq.type});
    nxw.innerHTML=`<button class="btn btn-amber btn-sm" id="qn">${Q.i+1<Q.qs.length?'下一题 →':'看得分 →'}</button>`;nxw.querySelector('#qn').onclick=()=>{Q.i++;v5()}}
  if(cq.opts){view.querySelectorAll('.opts button').forEach(b=>b.onclick=()=>{const ok=b.textContent===cq.ans;b.classList.add(ok?'ok':'bad');view.querySelectorAll('.opts button').forEach(x=>{x.disabled=true;if(x.textContent===cq.ans)x.classList.add('ok')});finish(ok)})}
  else{const built=view.querySelector('#built');let picked=[];
    const paint=()=>{built.innerHTML=picked.map((p,k)=>`<span data-k="${k}">${esc(cq.words[p])}</span>`).join('');built.querySelectorAll('span').forEach(s=>s.onclick=()=>{const k=+s.dataset.k;const w=picked.splice(k,1)[0];view.querySelector(`#chips [data-i="${w}"]`).disabled=false;view.querySelector(`#chips [data-i="${w}"]`).style.opacity=1;paint()});
      if(picked.length===cq.words.length){const sent=picked.map(p=>cq.words[p]).join(' ');const ok=sent===cq.ans;built.classList.add(ok?'ok':'bad');finish(ok);built.querySelectorAll('span').forEach(s=>s.onclick=null)}};
    view.querySelectorAll('#chips button').forEach(b=>b.onclick=()=>{picked.push(+b.dataset.i);b.disabled=true;b.style.opacity=.3;paint()})}
  stepNav('词汇与知识点','跳到结课');nav.querySelector('#next').className='btn btn-ghost';
}

/* ---------- 6 结课 ---------- */
function v6(){
  if(!prog.done)prog.step=6;if(prog.read==null&&Object.keys(session.reads).length)prog.read=Object.keys(session.reads).length;State.save();
  const nxL=series.lessons.find(l=>l.n===lesson.n+1);const nxMade=nxL&&nxL.lid;const altLid=Cat.nextMade(lid);const alt=altLid?Cat.lessonByLid(altLid):null;
  const hasScore=session.score!=null||prog.score!=null;const sc=session.score!=null?session.score:(prog.score!=null?prog.score:'–');
  document.querySelector('.stage').classList.add('noamb');
  const bg=document.createElement('div');bg.className='wrapbg'+(nxMade?'':' soon');bg.innerHTML=`<img src="${nxMade?nxL.poster:L.poster}" alt="">`;document.querySelector('.stage').prepend(bg);
  const next=nxMade?`<div class="next"><div class="eyebrow">下一集 · ${series.short} 第 ${nxL.n} 集</div><h3>${esc(nxL.title)}<span>${esc(nxL.cn)}</span></h3><p>${esc(nxL.summary||'')}</p><div class="acts"><a class="btn btn-amber" data-finish href="lesson.html?id=${nxL.lid}">开始下一集 →</a></div></div>`
    :`<div class="next"><div class="eyebrow">下一集 · ${series.short} 第 ${nxL?nxL.n:lesson.n} 集${nxL?' · 即将上线':''}</div><h3>${esc(nxL?nxL.title:'本系列最后一集')}<span>${esc(nxL?nxL.cn:'')}</span></h3>${alt?`<p>${nxL?'制作中。先去别的剧看看：':''}${alt.series.short} 第 ${alt.lesson.n} 集 · ${esc(alt.lesson.title)}</p><div class="acts"><a class="btn btn-amber" data-finish href="lesson.html?id=${alt.lesson.lid}">看 ${alt.series.short} 第 ${alt.lesson.n} 集 →</a></div>`:`<p>${nxL?'制作中，上线后在课程页就能看到。':'新的剧集上线后在课程页就能看到。'}</p><div class="acts"><a class="btn btn-amber" data-finish href="course.html?series=${series.id}">回到课程页 →</a></div>`}</div>`;
  view.innerHTML=`<div class="wrap7"><div class="sum"><h2>${hasScore||prog.done?`第 ${lesson.n} 集学完了`:`第 ${lesson.n} 集 · 结课`}<small>${series.short} · ${esc(lesson.title)} · ${esc(lesson.cn)}</small></h2>
      <div class="stats"><div><b>${prog.read||0}</b><span>跟读句数 / ${DLG.length}</span></div><div><b>${L.keywords.length}</b><span>学到的词 · ${session.added.size} 个进生词本</span></div><div><b>${sc}</b><span>练习得分</span></div></div>
      ${hasScore||prog.done?'':`<div class="undone"><span>还没做练习，做完练习这一集才记为完成。</span><button class="btn btn-ghost btn-sm" id="toQuiz">去做练习</button></div>`}
      <div class="acts" style="margin-top:var(--space-40);display:flex;gap:var(--space-12)"><a class="btn btn-ghost" data-finish href="course.html?series=${series.id}">回到课程页</a><a class="btn btn-ghost" data-finish href="me.html">看我的进步</a></div></div>${next}</div>`;
  const tq=view.querySelector('#toQuiz');if(tq)tq.onclick=()=>go(5);
  view.querySelectorAll('[data-finish]').forEach(a=>a.addEventListener('click',()=>{if(!prog.done){prog.done=true;prog.doneAt=State.today()}if(prog.read==null)prog.read=Object.keys(session.reads).length;State.touch();State.save()}));
  stepNav('练习');
}

/* ---------- drawer ---------- */
const drawer=document.getElementById('drawer'),mask=document.getElementById('mask');
let dsid=series.id;
function openDrawer(){document.body.classList.add('drawer-open');paintDrawer();Layers.open('drawer',61,()=>{document.body.classList.remove('drawer-open');const o=document.getElementById('openCat');if(o)o.focus()},drawer);const c=drawer.querySelector('#dclose');if(c)c.focus()}
function closeDrawer(){Layers.close('drawer')}
mask.addEventListener('click',closeDrawer);
function paintDrawer(){
  const s=Cat.bySeries(dsid);
  drawer.innerHTML=`<div class="dh"><b>课程</b><button id="dclose" aria-label="关闭"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="tabs">${Cat.series.map(x=>`<button data-s="${x.id}" class="${x.id===dsid?'on':''}">${x.short}</button>`).join('')}</div>
    <div class="list">${s.units.map((u,i)=>{const ls=s.lessons.filter(l=>l.n>=u.range[0]&&l.n<=u.range[1]);const made=ls.filter(l=>l.lid);if(!made.length)return '';
      return `<div class="u"><span>${String(i+1).padStart(2,'0')} · ${u.title}</span><span>${u.range[0]}–${u.range[1]}</span></div>`+
        made.map(l=>{const p=S.progress[l.lid];const st=l.lid===lid?'正在学':p?(p.done?'已完成':`学到第 ${p.step} 步`):'未开始';
          return `<a class="l ${l.lid===lid?'cur':''}" href="lesson.html?id=${l.lid}${p&&!p.done?`&step=${p.step}`:''}"><div class="th"><img src="${l.poster}" alt=""></div><div><div class="tt">${esc(l.title)}<span>${esc(l.cn)}</span></div><div class="st">第 ${l.n} 集 · ${l.duration} · ${st}</div></div></a>`}).join('')}).join('')+
      (()=>{const r=Cat.soonRange(s);return r?`<div class="u"><span>即将上线</span><span>${r.a}–${r.b}</span></div><div class="soon"><div class="th">${r.a}–${r.b}</div><div class="nm">${r.n} ${Cat.noun(s).lesson}制作中${r.units.length?` · ${r.units.map(u=>u.title).join(' / ')}`:''}</div></div>`:''})()}</div>`;
  drawer.querySelector('#dclose').onclick=closeDrawer;
  drawer.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>{dsid=b.dataset.s;paintDrawer();drawer.querySelector('.tabs button.on').focus()});
  revealIn(drawer.querySelector('.tabs'),drawer.querySelector('.tabs button.on'));
}

/* ---------- unit review mode: ?review=<series>-<unit> ---------- */
const reviewKey=qs('review');
if(reviewKey){
  const [rs,ru]=reviewKey.split('~');const S2=Cat.bySeries(rs);const U=S2&&S2.units.find(u=>u.id===ru);
  if(S2&&U){
    const made=S2.lessons.filter(l=>l.lid&&l.n>=U.range[0]&&l.n<=U.range[1]);
    stepbar.innerHTML=`<button class="cur"><span class="k">★</span>${Cat.noun(S2).units}复习 · ${U.title}<span class="t">12 题</span></button>`;
    document.getElementById('amb').style.backgroundImage=`url(${made[0]?made[0].poster:L.poster})`;
    const pool=made.map(l=>window.LESSONS[l.lid]);
    const kws=pool.flatMap(x=>x.keywords),lias=pool.flatMap(x=>x.liaisons),subs=pool.flatMap(x=>Cat.dialogue(x));
    let Q=null;
    function build(){const q=[];shuffle(kws).slice(0,6).forEach(k=>q.push({type:'词汇抽查',q:k.word,hint:'这个词在本单元里的意思',ans:k.definition_cn,opts:shuffle([k.definition_cn,...shuffle(kws.filter(x=>x!==k)).slice(0,3).map(x=>x.definition_cn)])}));
      shuffle(lias).slice(0,3).forEach(l=>q.push({type:'连读匹配',q:l.original,hint:`出自「${l.context_sentence}」`,ans:l.spoken,opts:shuffle([l.spoken,...shuffle(lias.filter(x=>x!==l)).slice(0,3).map(x=>x.spoken)])}));
      shuffle(subs.filter(s=>s.en.split(' ').length>=4&&s.en.split(' ').length<=9)).slice(0,3).forEach(s=>q.push({type:'句子重组',q:s.cn,hint:'按顺序点词',ans:s.en,words:shuffle(s.en.split(' '))}));return q}
    function intro(){document.querySelector('.stage').classList.add('noamb');view.innerHTML=`<div class="rv2"><div class="strip">${made.map(l=>`<div class="ep"><img src="${l.poster}" alt=""><span><i>第 ${l.n} 集</i>${esc(l.title)}</span></div>`).join('')}</div>
      <div class="head review-head"><div class="eyebrow">${S2.short} · 第 ${U.range[0]}–${U.range[1]} 课</div><h1>${Cat.noun(S2).units}复习 · ${esc(U.title)}</h1><p>${U.focus?esc(U.focus)+' · ':''}词汇抽查 6 题 + 连读 3 题 + 句子重组 3 题，取自本${Cat.noun(S2).unit}已上线的 ${made.length} 集。通过后这个${Cat.noun(S2).unit}点亮。</p>
      <div style="margin-top:var(--space-32)"><button class="btn btn-amber" id="rgo">开始复习</button></div></div>
      <div class="rvcols"><div><b>6</b><h4>词汇抽查</h4><p>本${Cat.noun(S2).unit}已学的 ${kws.length} 个词里抽 6 个，选出中文释义。</p><div class="ws">${kws.map(k=>`<span>${esc(k.word)}</span>`).join('')}</div></div>
        <div><b>3</b><h4>连读匹配</h4><p>${lias.length} 处连读里抽 3 处，听出母语者怎么读。</p><div class="ws">${lias.map(l=>`<span>${esc(l.original)} → ${esc(l.spoken)}</span>`).join('')}</div></div>
        <div><b>3</b><h4>句子重组</h4><p>从 ${subs.length} 句对白里抽 3 句，按顺序拼回去。</p><div class="ws">${made.map(l=>`<span>第 ${l.n} 集 · ${Cat.meta(l)}</span>`).join('')}</div></div></div></div>`;
      view.querySelector('#rgo').onclick=()=>{document.querySelector('.stage').classList.remove('noamb');view.classList.add('centered');Q={qs:build(),i:0,right:0,wrong:[]};run()};
      nav.innerHTML=`<div><a class="btn btn-ghost btn-sm" href="course.html?series=${rs}">← 课程</a></div><div></div><div></div>`}
    function run(){
      if(Q.i>=Q.qs.length){const sc=Math.round(Q.right/Q.qs.length*100);const pass=sc>=70;S.units=S.units||{};if(pass&&!(S.units[reviewKey]&&S.units[reviewKey].score>sc))S.units[reviewKey]={score:sc,at:Date.now()};Q.wrong.forEach(w=>{if(!S.wrong.find(x=>x.q===w.q))S.wrong.push(Object.assign({addedAt:State.today()},w))});State.touch();State.save();
        view.innerHTML=`<div class="quiz"><div class="score"><div class="eyebrow">${S2.short} · ${esc(U.title)} · ${Cat.noun(S2).units}复习</div><div class="big">${sc}</div><p>${Q.qs.length} 题答对 ${Q.right} 题${Q.wrong.length?` · ${Q.wrong.length} 题进了错题本`:''}</p>${pass?`<div class="lit">★ 本${Cat.noun(S2).unit}已点亮</div>`:'<p class="t3">70 分通过，再练一遍试试</p>'}<div style="margin-top:var(--space-32);display:flex;gap:var(--space-12);justify-content:center"><button class="btn btn-ghost" id="again">再练一遍</button><a class="btn btn-amber" href="course.html?series=${rs}">回到课程页</a></div></div></div>`;
        view.querySelector('#again').onclick=()=>{Q={qs:build(),i:0,right:0,wrong:[]};run()};return}
      const cq=Q.qs[Q.i];
      view.innerHTML=`<div class="quiz"><div class="top"><span>第 <b>${Q.i+1}</b>/${Q.qs.length} 题</span><span>答对 <b>${Q.right}</b></span></div>
        <div class="q"><div class="ty">${cq.type}</div><h3>${esc(cq.q)}</h3><div class="hint">${esc(cq.hint)}</div>
        ${cq.opts?`<div class="opts">${cq.opts.map(o=>`<button>${esc(o)}</button>`).join('')}</div>`:`<div class="built" id="built"></div><div class="chips" id="chips">${cq.words.map((w,i)=>`<button data-i="${i}">${esc(w)}</button>`).join('')}</div>`}
        <div class="fb"><div class="msg" id="msg"></div><div id="nxwrap"></div></div></div></div>`;
      const msg=view.querySelector('#msg'),nxw=view.querySelector('#nxwrap');
      function finish(ok){msg.textContent=ok?'答对了':`正确答案：${cq.ans}`;msg.className='msg '+(ok?'ok':'bad');if(ok)Q.right++;else Q.wrong.push({q:cq.q,a:cq.ans,lid:made[0].lid,type:cq.type});
        nxw.innerHTML=`<button class="btn btn-amber btn-sm" id="qn">${Q.i+1<Q.qs.length?'下一题 →':'看得分 →'}</button>`;nxw.querySelector('#qn').onclick=()=>{Q.i++;run()}}
      if(cq.opts){view.querySelectorAll('.opts button').forEach(b=>b.onclick=()=>{const ok=b.textContent===cq.ans;b.classList.add(ok?'ok':'bad');view.querySelectorAll('.opts button').forEach(x=>{x.disabled=true;if(x.textContent===cq.ans)x.classList.add('ok')});finish(ok)})}
      else{const built=view.querySelector('#built');let picked=[];const paint=()=>{built.innerHTML=picked.map((p,k)=>`<span data-k="${k}">${esc(cq.words[p])}</span>`).join('');built.querySelectorAll('span').forEach(s=>s.onclick=()=>{const k=+s.dataset.k;const w=picked.splice(k,1)[0];const c=view.querySelector(`#chips [data-i="${w}"]`);c.disabled=false;c.style.opacity=1;paint()});
        if(picked.length===cq.words.length){const ok=picked.map(p=>cq.words[p]).join(' ')===cq.ans;built.classList.add(ok?'ok':'bad');finish(ok);built.querySelectorAll('span').forEach(s=>s.onclick=null)}};
        view.querySelectorAll('#chips button').forEach(b=>b.onclick=()=>{picked.push(+b.dataset.i);b.disabled=true;b.style.opacity=.3;paint()})}
    }
    intro();
  }
}else{renderStepbar();render();}
})();
