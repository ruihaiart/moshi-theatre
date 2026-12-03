/* 默识 · shared helpers: state (real, local), layers, header, modals, catalogue lookups
   State key moshi.theatre.v1. v1.0 production: no seed data; first open is the empty state.
   Schema (old field names kept; new fields are additive):
     v          2                      schema version (absent = r0 prototype state → migrated, seed records dropped)
     progress   {lid:{step,done,read,score,doneAt}}
     settings   {sub:'both'|'en'|'cn'|'off', slow:0.5|0.75, lang:'zh'}
     last       {lid,step} | null
     words      [{w,cn,lid,addedAt:'YYYY-MM-DD',stage:0..3}]   due = addedAt + [1,3,7][stage] days; stage 3 = mastered
     wrong      [{q,a,lid,type,addedAt}]                        removed when answered right in 今日复习
     units      {'<series>~<unit>':{score,at}}                  unit review passed (≥70)
     days       ['YYYY-MM-DD',...]                              days with any study action; streak is computed from it
     streak     number (derived from days on every load)
     mastered   number (derived: words with stage >= 3)        */
(function(){
  const KEY='moshi.theatre.v1';
  const SCHEMA=2;
  const INTERVALS=[1,3,7];           /* days until the next sighting, by stage */
  const REVIEW_CAP={words:20,wrong:10};
  /* the r0 prototype's seed records, recognised by value and dropped on migration */
  const SEED={
    progress:{'lle1-01':{step:6,done:true,read:9,score:89},'lle1-02':{step:3,done:false,read:4}},
    last:{lid:'lle1-02',step:3},
    words:['Nice to meet you','apartment','spelling out a name','Welcome to','Hi there'],
    wrong:['“Let\'s try that again” 的意思是？','Are you 的自然连读形']
  };
  const pad=n=>String(n).padStart(2,'0');
  function dstr(d){d=d||new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
  function addDays(s,n){const [y,m,d]=s.split('-').map(Number);return dstr(new Date(y,m-1,d+n))}
  function today(){return dstr()}
  function empty(){return {v:SCHEMA,progress:{},settings:{sub:'both',slow:0.75,lang:'zh'},last:null,words:[],wrong:[],units:{},days:[],streak:0,mastered:0}}
  function migrate(s){
    const o=empty();
    if(!s||typeof s!=='object')return o;
    if(!s.v){ /* r0 prototype state: keep what the person did, drop the seed */
      Object.keys(s.progress||{}).forEach(lid=>{if(JSON.stringify(s.progress[lid])!==JSON.stringify(SEED.progress[lid]))o.progress[lid]=s.progress[lid]});
      o.words=(s.words||[]).filter(w=>!(SEED.words.includes(w.w)&&w.lid==='lle1-01'));
      o.wrong=(s.wrong||[]).filter(w=>!SEED.wrong.includes(w.q));
      o.last=s.last&&o.progress[s.last.lid]?s.last:null;
    }else{
      ['progress','words','wrong','units','days','last'].forEach(k=>{if(s[k]!=null)o[k]=s[k]});
    }
    if(s.settings)Object.assign(o.settings,s.settings);
    o.units=o.units||{};o.days=o.days||[];
    const t=today();
    o.words.forEach(w=>{if(!w.addedAt)w.addedAt=t;if(typeof w.stage!=='number')w.stage=0});
    o.wrong.forEach(w=>{if(!w.addedAt)w.addedAt=t});
    return o;
  }
  /* ?seed=empty | default | full : reproducible demo states held in memory only (nothing is written), for screenshots, QA and the spec.
     full = spec v2 §7 的满状态 JSON（3 课完成、8 词、3 题、单元 u1 点亮、14 天），补上 v1.0 的 addedAt / stage / kw；default = r0 原型的默认 seed */
  const FULL=()=>{const t=today(),d=n=>addDays(t,-n);return {v:SCHEMA,
    progress:{'lle1-01':{step:6,done:true,read:9,score:89,doneAt:d(13)},'lle1-02':{step:6,done:true,read:15,score:100,doneAt:d(6)},'ec-01':{step:6,done:true,read:15,score:78,doneAt:d(1)}},
    settings:{sub:'both',slow:0.75,lang:'zh'},last:{lid:'ec-01',step:6},
    words:[{w:'Nice to meet you',cn:'很高兴认识你',lid:'lle1-01',kw:0,addedAt:d(13),stage:3},{w:'apartment',cn:'公寓；一套住房',lid:'lle1-01',kw:3,addedAt:d(7),stage:2},{w:'Welcome to',cn:'欢迎来到……',lid:'lle1-01',kw:2,addedAt:d(3),stage:1},{w:"Let's try that again",cn:'让我们再试一次',lid:'lle1-01',kw:1,addedAt:d(1),stage:0},{w:'be new to',cn:'刚来某地、不熟悉',lid:'lle1-02',kw:0,addedAt:d(6),stage:1},{w:'roommate',cn:'室友',lid:'lle1-02',addedAt:d(1),stage:0},{w:'Would you mind',cn:'你介意……吗（礼貌请求）',lid:'ec-01',kw:1,addedAt:t,stage:0},{w:'stop by',cn:'顺路拜访',lid:'ec-01',kw:2,addedAt:t,stage:0}],
    wrong:[{q:'“Let\'s try that again” 的意思是？',a:'让我们再试一次',lid:'lle1-01',type:'词义选择',addedAt:d(13)},{q:'good morning 的自然连读形',a:"goo' morning",lid:'ec-01',type:'连读匹配',addedAt:d(1)},{q:'我是 Pete。',a:'I am Pete.',lid:'lle1-01',type:'句子重组',addedAt:d(13)}],
    units:{'lle1~u1':{score:92,at:1764600000000}},days:Array.from({length:14},(_,i)=>d(13-i)),streak:0,mastered:0}};
  const DEFAULT=()=>{const t=today(),d=n=>addDays(t,-n);return {v:SCHEMA,progress:{'lle1-01':{step:6,done:true,read:9,score:89,doneAt:d(1)},'lle1-02':{step:3,done:false,read:4}},settings:{sub:'both',slow:0.75,lang:'zh'},last:{lid:'lle1-02',step:3},
    words:[{w:'Nice to meet you',cn:'很高兴认识你',lid:'lle1-01',kw:0,addedAt:d(1),stage:0},{w:'apartment',cn:'公寓；一套住房',lid:'lle1-01',kw:3,addedAt:d(1),stage:0},{w:'spelling out a name',cn:'拼出名字',lid:'lle1-01',kw:5,addedAt:d(1),stage:0},{w:'Welcome to',cn:'欢迎来到……',lid:'lle1-01',kw:2,addedAt:d(1),stage:0},{w:'Hi there',cn:'你好呀；嗨，你好',lid:'lle1-01',kw:4,addedAt:d(1),stage:0}],
    wrong:[{q:'“Let\'s try that again” 的意思是？',a:'让我们再试一次',lid:'lle1-01',type:'词义选择',addedAt:d(1)},{q:'Are you 的自然连读形',a:'Are ya',lid:'lle1-01',type:'连读匹配',addedAt:d(1)}],
    units:{},days:Array.from({length:6},(_,i)=>d(5-i)),streak:0,mastered:0}};
  const seedMode=(()=>{try{return (window.__FORCE&&window.__FORCE.seed)||new URLSearchParams(location.search).get('seed')}catch(e){return null}})();
  function load(){if(seedMode==='full')return FULL();if(seedMode==='default')return DEFAULT();if(seedMode==='empty')return empty();let raw=null;try{raw=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){raw=null}return migrate(raw)}
  function streakOf(days){
    const set=new Set(days);let d=today();if(!set.has(d))d=addDays(d,-1);let n=0;while(set.has(d)){n++;d=addDays(d,-1)}return n;
  }
  function derive(s){s.streak=streakOf(s.days);s.mastered=s.words.filter(w=>w.stage>=3).length;return s}
  const S=derive(load());
  let saveFailed=false;
  function save(){derive(S);if(seedMode)return true;try{localStorage.setItem(KEY,JSON.stringify(S));saveFailed=false;return true}catch(e){if(!saveFailed){saveFailed=true;window.toast&&window.toast('进度没保存上：浏览器存储已满，清理后重试')}return false}}
  /* mark today as a study day (streak) */
  function touch(){const t=today();if(!S.days.includes(t)){S.days.push(t);if(S.days.length>400)S.days=S.days.slice(-400)}}
  function dueDate(w){return addDays(w.addedAt,INTERVALS[Math.min(w.stage,2)])}
  /* today's review set: due words (oldest due first, capped) + recent wrong answers (capped) */
  function dueWordsAll(){const t=today();return S.words.filter(w=>w.stage<3&&dueDate(w)<=t).sort((a,b)=>dueDate(a)<dueDate(b)?-1:1)}
  function dueWords(){return dueWordsAll().slice(0,REVIEW_CAP.words)}
  function dueWrong(){return S.wrong.slice(-REVIEW_CAP.wrong)}
  function nextDue(){const t=today();const ds=S.words.filter(w=>w.stage<3).map(dueDate).filter(d=>d>t).sort();return ds[0]||null}
  window.State={get:()=>S,save,touch,today,addDays,dueDate,dueWords,dueWordsAll,dueWrong,nextDue,INTERVALS,REVIEW_CAP,KEY,
    reset(){try{localStorage.removeItem(KEY);localStorage.removeItem('moshi.toc')}catch(e){}}};

  const C=window.COURSES;
  window.Cat={
    series:C.series,
    bySeries:id=>C.series.find(s=>s.id===id),
    lessonByLid(lid){for(const s of C.series){const l=s.lessons.find(l=>l.lid===lid);if(l)return{series:s,lesson:l}}return null},
    unitOf(s,n){return s.units.find(u=>n>=u.range[0]&&n<=u.range[1])},
    made:s=>s.lessons.filter(l=>l.lid),
    /* the subtitle track ends with an on-screen "Key words." list; dialogue is everything before it */
    dialogue(L){const i=L.subs.findIndex(x=>/^key\s*words\.?$/i.test(x.en.trim()));return i<0?L.subs:L.subs.slice(0,i)},
    tailWords(L){const i=L.subs.findIndex(x=>/^key\s*words\.?$/i.test(x.en.trim()));return i<0?[]:L.subs.slice(i+1)},
    meta(l){const L=window.LESSONS&&window.LESSONS[l.lid];if(!L)return l.meta||'';return `${this.dialogue(L).length} 句对白 · ${L.keywords.length} 个关键词`},
    soonRange(s){const soon=s.lessons.filter(l=>!l.lid);if(!soon.length)return null;return {n:soon.length,a:soon[0].n,b:soon[soon.length-1].n,units:s.units.filter(u=>!s.lessons.some(l=>l.lid&&l.n>=u.range[0]&&l.n<=u.range[1]))}},
    /* the next made lesson anywhere in the catalogue (null when this is the only one) */
    nextMade(lid){const all=[];C.series.forEach(s=>s.lessons.forEach(l=>{if(l.lid)all.push(l.lid)}));if(all.length<2)return null;const i=all.indexOf(lid);return all[(i+1)%all.length]},
    /* what a series calls its parts: courses.json may carry nouns:{lesson,unit,units}; default by id */
    noun(s){return s.nouns||(s.id==='ec'?{lesson:'段',unit:'章',units:'章节'}:{lesson:'课',unit:'单元',units:'单元'})},
    castOf(s){return s.cast||({lle1:'Anna · Pete · Jonathan',lle2:'Anna 与同事们',ec:'James · Austin 教授 · Emma'})[s.id]||''},
    /* a picture for a series with nothing made yet: its own cover if the data has one, else the latest still in the house */
    coverFor(s){if(s.cover)return s.cover;const last=x=>{let p=null;x.lessons.forEach(l=>{if(l.lid&&l.poster)p=l.poster});return p};const i=C.series.indexOf(s);
      for(let k=i-1;k>=0;k--){const p=last(C.series[k]);if(p)return p}   /* the story continues: the previous series' latest still */
      for(let k=i+1;k<C.series.length;k++){const p=last(C.series[k]);if(p)return p}return null},
    stepNames:['预习','看剧','逐句跟读','词汇与知识点','练习','结课'],
    stepTimes:['30 秒','1 分钟','4 分钟','3 分钟','2 分钟','1 分钟']
  };

  const icons={
    user:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>',
    gear:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    ear:'<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7"/></svg>',
    play:'<svg viewBox="0 0 24 24"><path d="M7 5v14l12-7z"/></svg>',
    down:'<svg viewBox="0 0 24 24"><path d="M12 4v12M6 10l6 6 6-6M4 20h16"/></svg>',
    dots:'<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/></svg>',
    x:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };
  window.Icons=icons;

  /* ---------- layers: z-order 页头 40 / 遮罩 60 / 浮层 61 / 吐司 70 / 点词 75 / 弹窗 80; layers may stack; Esc closes the topmost ---------- */
  const stack=[];
  window.Layers={
    open(name,z,close,trapIn){this.close(name,true);stack.push({name,z,close,release:trapIn?trapFocus(trapIn):null});stack.sort((a,b)=>a.z-b.z)},
    close(name,silent){const i=stack.findIndex(l=>l.name===name);if(i<0)return;const l=stack.splice(i,1)[0];if(l.release)l.release();if(!silent)l.close()},
    top(){return stack[stack.length-1]||null},
    isOpen(name){return stack.some(l=>l.name===name)}
  };
  document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const t=window.Layers.top();if(t){e.preventDefault();window.Layers.close(t.name)}});
  /* focus trap: Tab cycles inside the container while it is open */
  const FOCUSABLE='a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';
  function trapFocus(el){
    const h=e=>{if(e.key!=='Tab')return;const f=[...el.querySelectorAll(FOCUSABLE)].filter(x=>x.offsetParent!==null);if(!f.length){e.preventDefault();return}
      const first=f[0],last=f[f.length-1];
      if(e.shiftKey&&(document.activeElement===first||!el.contains(document.activeElement))){e.preventDefault();last.focus()}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}};
    document.addEventListener('keydown',h);return ()=>document.removeEventListener('keydown',h);
  }
  /* toast (z 70), created on first use so every page has one */
  window.toast=function(t){let el=document.getElementById('toast');if(!el){el=document.createElement('div');el.className='toast';el.id='toast';el.setAttribute('role','status');document.body.appendChild(el)}
    el.textContent=t;el.classList.add('show');clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove('show'),1800)};

  window.renderHeader=function(opts){
    opts=opts||{};
    const h=document.createElement('header');h.className='hdr'+(opts.solid?' solid':'');
    h.innerHTML=`<a class="brand" href="index.html"><span class="mark"></span>默识</a>
      ${opts.center?`<div class="hdr-center">${opts.center}</div>`:''}
      <nav class="hdr-nav">
        <a href="me.html" class="${opts.on==='me'?'on':''}">${icons.user}<span class="lbl">我的</span></a>
        <div class="menu" id="hdrMenu"><button aria-label="设置菜单" aria-haspopup="true" aria-expanded="false">${icons.gear}<span class="lbl">设置</span></button>
          <div class="menu-pop" role="menu"><a href="#" data-modal="settings" role="menuitem">设置</a><a href="#" data-modal="videos" role="menuitem">我的视频 · 片库</a><a href="#" data-modal="ai" role="menuitem">AI 助手</a><div class="sep"></div><a href="#" data-modal="reset" role="menuitem">重置本机进度</a></div>
        </div>
      </nav>`;
    document.body.prepend(h);
    const m=h.querySelector('#hdrMenu'),mb=m.querySelector('button');
    const closeMenu=()=>{m.classList.remove('open');mb.setAttribute('aria-expanded','false')};
    mb.addEventListener('click',e=>{e.stopPropagation();const open=!m.classList.contains('open');if(open){m.classList.add('open');mb.setAttribute('aria-expanded','true');window.Layers.open('menu',40,closeMenu);m.querySelector('a').focus()}else window.Layers.close('menu')});
    document.addEventListener('click',()=>{if(m.classList.contains('open'))window.Layers.close('menu')});
    m.querySelectorAll('[data-modal]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();window.Layers.close('menu');window.openModal(a.dataset.modal)}));
    return h;
  };

  /* ---------- modals (z 80) ---------- */
  const modals={
    settings:{t:'设置',b:()=>{const st=S.settings;const on=(k,v)=>st[k]===v?' class="on"':'';return `<div class="f"><label>字幕默认</label><div class="seg" data-k="sub" role="radiogroup"><span data-v="both"${on('sub','both')}>双语</span><span data-v="en"${on('sub','en')}>英文</span><span data-v="cn"${on('sub','cn')}>中文</span><span data-v="off"${on('sub','off')}>无字幕</span></div></div>
      <div class="f"><label>慢速倍率</label><div class="seg" data-k="slow" role="radiogroup"><span data-v="0.5"${on('slow',0.5)}>0.5x</span><span data-v="0.75"${on('slow',0.75)}>0.75x</span></div></div>
      <p class="note">字幕默认与慢速倍率即时生效（下一次打开看剧 / 跟读时用）。学习进度、生词本、错题本只存在这台设备的浏览器里，换设备不会同步。</p>`}},
    videos:{t:'我的视频 · 片库',b:`<p class="note">自己上传的视频、NAS / WebDAV 片源都在这里，用同一套播放与跟读工具学习。</p><div class="empty"><span>还没有自传视频</span><button class="btn btn-ghost btn-sm" disabled title="即将支持">上传视频 · 即将支持</button></div>`},
    ai:{t:'AI 助手',b:`<p class="note">围绕当前这一课答疑：解释句子、改写例句、出题。这一版还没有接入模型。</p><div class="empty"><span>即将支持</span></div>`},
    reset:{t:'重置本机进度',b:`<p class="note">清掉这台设备上保存的学习进度、生词本、错题本和学习天数，回到首次打开的状态。这一步不能撤销。</p><div class="acts"><button class="btn btn-ghost btn-sm" data-close>取消</button><button class="btn btn-amber btn-sm" id="doReset">重置</button></div>`}
  };
  window.openModal=function(k){const d=typeof k==='object'?k:modals[k];if(!d)return;let root=document.getElementById('modalRoot');
    if(!root){root=document.createElement('div');root.id='modalRoot';root.className='modal-root';root.innerHTML='<div class="modal-mask"></div><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><div class="mh"><b id="modalTitle"></b><button class="x" aria-label="关闭">'+icons.x+'</button></div><div class="mb"></div></div>';document.body.appendChild(root);
      root.querySelector('.modal-mask').onclick=window.closeModal;root.querySelector('.x').onclick=window.closeModal}
    root.querySelector('.mh b').textContent=d.t;root.querySelector('.mb').innerHTML=typeof d.b==='function'?d.b():d.b;root.classList.add('open');document.body.classList.add('modal-open');
    const ae=document.activeElement;window.__modalFocus=ae&&ae.closest&&ae.closest('.menu-pop')?document.querySelector('#hdrMenu button'):ae;
    window.Layers.open('modal',80,()=>{root.classList.remove('open');document.body.classList.remove('modal-open');if(window.__modalFocus&&window.__modalFocus.focus)window.__modalFocus.focus()},root.querySelector('.modal'));
    root.querySelector('.x').focus();
    root.querySelectorAll('[data-close]').forEach(b=>b.onclick=window.closeModal);
    const r=root.querySelector('#doReset');if(r)r.onclick=()=>{window.State.reset();location.href='index.html'};
    root.querySelectorAll('.seg:not(.mock) span').forEach(sp=>{sp.setAttribute('role','radio');sp.setAttribute('tabindex','0');sp.setAttribute('aria-checked',sp.classList.contains('on'));
      const pick=()=>{sp.parentNode.querySelectorAll('span').forEach(x=>{x.classList.remove('on');x.setAttribute('aria-checked','false')});sp.classList.add('on');sp.setAttribute('aria-checked','true');
        const k=sp.parentNode.dataset.k,v=sp.dataset.v;if(k){S.settings[k]=k==='slow'?parseFloat(v):v;save();if(window.onSettings)window.onSettings(S.settings)}};
      sp.onclick=pick;sp.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();pick()}}});
  };
  window.closeModal=function(){window.Layers.close('modal')};
  /* pronunciation through the system voice */
  /* pronunciation: a pre-generated clip when the repo has one (media/audio/<lid>/kw-<n>.m4a, built by tools/build_audio.py), else the system voice */
  function speakTTS(text){try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=.95;speechSynthesis.speak(u)}catch(e){window.toast('这台设备没有可用的英文语音')}}
  let sayEl=null;
  window.speak=function(text,file){if(!file){speakTTS(text);return}if(!sayEl){sayEl=document.createElement('audio');sayEl.preload='auto';document.body.appendChild(sayEl)}
    sayEl.onerror=()=>{sayEl.onerror=null;speakTTS(text)};sayEl.src=file;sayEl.play().catch(e=>{if(e&&e.name==='NotAllowedError')window.toast('点一下播放键开始');else speakTTS(text)})};
  window.audioFor=(lid,key)=>`media/audio/${lid}/${key}.m4a`;
  window.fmt=t=>{t=Math.max(0,t|0);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
  window.qs=k=>(window.__FORCE&&window.__FORCE[k]!=null)?String(window.__FORCE[k]):new URLSearchParams(location.search).get(k);
  window.escHtml=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  /* keep a horizontal scroller's current item fully in view (390 tabs, step bar) */
  window.revealIn=function(scroller,el){if(!scroller||!el)return;if(scroller.scrollWidth<=scroller.clientWidth+4)return;const r=el.getBoundingClientRect(),c=scroller.getBoundingClientRect();
    if(r.right>c.right-28)scroller.scrollLeft+=r.right-(c.right-28);else if(r.left<c.left+8)scroller.scrollLeft-=(c.left+8)-r.left};
})();
