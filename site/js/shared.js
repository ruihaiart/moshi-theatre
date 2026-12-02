/* 默识 · shared helpers: state, header, catalogue lookups */
(function(){
  const KEY='moshi.theatre.v1';
  const seed={
    progress:{'lle1-01':{step:6,done:true,read:9,score:89},'lle1-02':{step:3,done:false,read:4}},
    settings:{sub:'both',slow:0.75,lang:'zh'},
    last:{lid:'lle1-02',step:3},
    words:[{w:'Nice to meet you',cn:'很高兴认识你',lid:'lle1-01'},{w:'apartment',cn:'公寓；一套住房',lid:'lle1-01'},{w:'spelling out a name',cn:'拼出名字',lid:'lle1-01'},{w:'Welcome to',cn:'欢迎来到……',lid:'lle1-01'},{w:'Hi there',cn:'你好呀；嗨，你好',lid:'lle1-01'}],
    wrong:[{q:'“Let\'s try that again” 的意思是？',a:'让我们再试一次',lid:'lle1-01',type:'词义选择'},{q:'Are you 的自然连读形',a:'Are ya',lid:'lle1-01',type:'连读匹配'}],
    streak:6,mastered:14
  };
  function load(){try{return Object.assign({},seed,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){return seed}}
  function save(s){localStorage.setItem(KEY,JSON.stringify(s))}
  const S=load();
  window.State={get:()=>S,save:()=>save(S)};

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
    nextMade(lid){const all=[];C.series.forEach(s=>s.lessons.forEach(l=>{if(l.lid)all.push(l.lid)}));const i=all.indexOf(lid);return all[(i+1)%all.length]},
    cast:{lle1:'Anna · Pete · Jonathan',lle2:'Anna 与同事们',ec:'James · Austin 教授 · Emma'},
    stepNames:['预习','看剧','逐句跟读','词汇与知识点','练习','结课'],
    stepTimes:['30 秒','1 分钟','4 分钟','3 分钟','2 分钟','1 分钟']
  };

  const icons={
    user:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>',
    gear:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    ear:'<svg viewBox="0 0 24 24"><path d="M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7"/></svg>',
    play:'<svg viewBox="0 0 24 24"><path d="M7 5v14l12-7z"/></svg>',
    down:'<svg viewBox="0 0 24 24"><path d="M12 4v12M6 10l6 6 6-6M4 20h16"/></svg>',
    dots:'<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/></svg>'
  };
  window.Icons=icons;
  window.renderHeader=function(opts){
    opts=opts||{};
    const h=document.createElement('header');h.className='hdr'+(opts.solid?' solid':'');
    h.innerHTML=`<a class="brand" href="index.html"><span class="mark"></span>默识</a>
      ${opts.center?`<div class="hdr-center">${opts.center}</div>`:''}
      <nav class="hdr-nav">
        <a href="me.html" class="${opts.on==='me'?'on':''}">${icons.user}<span class="lbl">我的</span></a>
        <div class="menu" id="hdrMenu"><button aria-label="菜单">${icons.gear}<span class="lbl">设置</span></button>
          <div class="menu-pop"><a href="#" data-modal="settings">设置 · 模型与 Key</a><a href="#" data-modal="videos">我的视频 · 片库</a><a href="#" data-modal="ai">AI 助手</a><div class="sep"></div><a href="#" data-modal="reset">重置示意进度</a></div>
        </div>
      </nav>`;
    document.body.prepend(h);
    const m=h.querySelector('#hdrMenu');
    m.querySelector('button').addEventListener('click',e=>{e.stopPropagation();m.classList.toggle('open')});
    document.addEventListener('click',()=>m.classList.remove('open'));
    m.querySelectorAll('[data-modal]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();window.openModal(a.dataset.modal)}));
    return h;
  };
  /* modals for the secondary entries */
  const modals={
    settings:{t:'设置',b:()=>{const st=S.settings||(S.settings={sub:'both',slow:0.75,lang:'zh'});const on=(k,v)=>st[k]===v?' class="on"':'';return `<div class="f"><label>界面语言</label><div><div class="seg mock" data-k="lang"><span class="on">中文</span><span>EN</span></div><span class="hint">示意 · 原型暂未接入</span></div></div>
      <div class="f"><label>字幕默认</label><div class="seg" data-k="sub"><span data-v="both"${on('sub','both')}>双语</span><span data-v="en"${on('sub','en')}>英文</span><span data-v="cn"${on('sub','cn')}>中文</span><span data-v="off"${on('sub','off')}>无字幕</span></div></div>
      <div class="f"><label>慢速倍率</label><div class="seg" data-k="slow"><span data-v="0.5"${on('slow',0.5)}>0.5x</span><span data-v="0.75"${on('slow',0.75)}>0.75x</span></div></div>
      <div class="f"><label>模型与 Key</label><input placeholder="API Key，只存在这台电脑上"></div>
      <p class="note">字幕默认与慢速倍率即时生效（下一次打开看剧 / 跟读时用）；AI 助手需要填 Key。</p>`}},
    videos:{t:'我的视频 · 片库',b:`<p class="note">自己上传的视频、NAS / WebDAV 片源都在这里，用同一套播放与跟读工具学习。</p><div class="empty"><span>还没有自传视频</span><button class="btn btn-ghost btn-sm">上传视频</button></div>`},
    ai:{t:'AI 助手',b:`<p class="note">围绕当前这一课答疑：解释句子、改写例句、出题。需要在「设置」里填自己的 Key。</p><div class="chat"><div class="q">这句里的 "Let's try that again" 为什么用 that？</div><div class="a">that 指刚才那一轮没对上的打招呼；用 that 而不是 it，是因为说话人在指"刚发生的那件事"……</div></div><input placeholder="问这一课的任何问题">`},
    reset:{t:'重置示意进度',b:`<p class="note">清掉本机保存的学习进度、生词本、错题本，回到首次打开的状态（首页不再显示「继续学习」）。</p><div class="acts"><button class="btn btn-ghost btn-sm" data-close>取消</button><button class="btn btn-amber btn-sm" id="doReset">重置</button></div>`}
  };
  window.openModal=function(k){const d=modals[k];if(!d)return;let root=document.getElementById('modalRoot');
    if(!root){root=document.createElement('div');root.id='modalRoot';root.className='modal-root';root.innerHTML='<div class="modal-mask"></div><div class="modal" role="dialog"><div class="mh"><b></b><button class="x" aria-label="关闭">'+'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>'+'</button></div><div class="mb"></div></div>';document.body.appendChild(root);
      root.querySelector('.modal-mask').onclick=window.closeModal;root.querySelector('.x').onclick=window.closeModal;document.addEventListener('keydown',e=>{if(e.key==='Escape')window.closeModal()})}
    root.querySelector('.mh b').textContent=d.t;root.querySelector('.mb').innerHTML=typeof d.b==='function'?d.b():d.b;root.classList.add('open');document.body.classList.add('modal-open');
    window.__modalFocus=document.activeElement;root.querySelector('.x').focus();
    root.querySelectorAll('[data-close]').forEach(b=>b.onclick=window.closeModal);
    const r=root.querySelector('#doReset');if(r)r.onclick=()=>{localStorage.removeItem(KEY);localStorage.removeItem('moshi.toc');location.href='index.html'};
    root.querySelectorAll('.seg:not(.mock) span').forEach(sp=>sp.onclick=()=>{sp.parentNode.querySelectorAll('span').forEach(x=>x.classList.remove('on'));sp.classList.add('on');
      const k=sp.parentNode.dataset.k,v=sp.dataset.v;if(k){S.settings=S.settings||{};S.settings[k]=k==='slow'?parseFloat(v):v;save(S);if(window.onSettings)window.onSettings(S.settings)}});
  };
  window.closeModal=function(){const r=document.getElementById('modalRoot');if(r&&r.classList.contains('open')){r.classList.remove('open');document.body.classList.remove('modal-open');if(window.__modalFocus&&window.__modalFocus.focus)window.__modalFocus.focus()}};
  /* pronunciation through the system voice */
  window.speak=function(text){try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=.95;speechSynthesis.speak(u)}catch(e){}};
  window.fmt=t=>{t=Math.max(0,t|0);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
  window.qs=k=>(window.__FORCE&&window.__FORCE[k]!=null)?String(window.__FORCE[k]):new URLSearchParams(location.search).get(k);
})();
