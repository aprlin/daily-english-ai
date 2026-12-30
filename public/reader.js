
let data=[]
const main=document.querySelector('main'),nav=document.querySelector('nav')
const icons=['M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20','M4 5H20M4 12H16M4 19H12','M3 12A9 9 0 1 0 6 5L3 8M3 3V8H8M12 7V12L16 14','M6 3H18V21L12 16L6 21Z','M20 11A9 9 0 1 1 17 5L20 8M20 3V8H15M8 12L11 15L16 10','M16 10A6 6 0 1 1 4 10A6 6 0 1 1 16 10M15 15L21 21']
const icon=i=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[i]+'"/></svg>'
document.querySelector('#brand').innerHTML=icon(0)+' 拾句'
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const tabs=['文章','短语与句子','练习记录','收藏','复习'],key='reader-v1',day=()=>new Date().toLocaleDateString('sv-SE')
let tab=0,query='',filter='',limit=30,current=null,hidden=false,offset=0,progress={},matches=[]
const warn=s=>document.querySelector('#status').textContent=s
try{progress=JSON.parse(localStorage.getItem(key)||'{}');localStorage.setItem(key,JSON.stringify(progress))}catch{warn('当前浏览器无法保存进度，请保持页面打开。')}
function persist(){try{localStorage.setItem(key,JSON.stringify(progress))}catch{warn('进度仅在本次打开时有效。')}}
const state=x=>progress[x.id]||{},due=x=>(state(x).next||x.due||'9999')<=day()
const save=x=>'<button class="save '+(state(x).saved?'on':'')+'" data-save="'+x.i+'" aria-label="收藏" aria-pressed="'+!!state(x).saved+'">'+icon(3)+'</button>'
const label=x=>[x.cat,x.date,state(x).next?'下次 '+state(x).next:due(x)?'待复习':''].filter(Boolean).map(esc).join(' · ')
const item=x=>'<div class=line><button class=open data-open="'+x.i+'"><small>'+label(x)+'</small><span class=title>'+esc(x.title)+'</span><span class=clip>'+esc(x.kind===2?x.answer||x.cue:x.kind===1?x.cue:x.text)+'</span></button>'+save(x)+'</div>'
function source(){return data.filter(x=>tab===3?state(x).saved:tab===4?due(x):x.kind===tab)}
function list(){
 current=null
 nav.innerHTML=tabs.map((t,i)=>'<button data-tab="'+i+'" class="'+(tab===i?'active':'')+'">'+icon(i)+t+'</button>').join('')
 const all=source(),top=all[0]
 main.innerHTML='<h1>'+tabs[tab]+'</h1>'+(tab===0&&top?'<button class=hero data-open="'+top.i+'"><svg viewBox="0 0 340 190" preserveAspectRatio="xMaxYMax slice"><circle cx="276" cy="64" r="32" fill="#f8cf8d"/><path d="M50 190L212 93L230 106L295 56L350 110V190" fill="#629484"/><path d="M0 190Q130 178 236 123T350 98V190" fill="#377668"/><path d="M100 190Q203 129 285 135L340 113V190" fill="#0e3d35"/><path d="M248 190Q302 165 275 155T300 132Q262 146 285 156T282 190" fill="#e8bc7a"/><path d="M238 39l6 3 6-5m-28 14 5 2 5-4" stroke="#eee7be" fill="none"/></svg><small>精选朗读　·　'+Math.max(1,Math.ceil(top.text.split(/\s+/).length/120))+' 分钟</small><b>'+esc(top.title)+'</b>开始阅读　→</button>':'')+
 (tab===4?'<p class=note>先看提示，自己说，再核对。复习结果只保存在本机。</p>':'')+
 '<label class=search>'+icon(5)+'<input type=search aria-label="搜索" placeholder="搜索英文、中文或编号" value="'+esc(query)+'"></label><div class=row><small id=count></small><select aria-label="筛选"><option value="">全部分类</option>'+[...new Set(all.map(x=>x.cat))].sort().map(c=>'<option '+(filter===c?'selected':'')+'>'+esc(c)+'</option>').join('')+'</select></div><section></section>'
 main.querySelector('input').oninput=e=>{query=e.target.value;limit=30;rows()}
 main.querySelector('select').onchange=e=>{filter=e.target.value;limit=30;rows()}
 rows()
}
function rows(){
 matches=source().filter(x=>(!filter||x.cat===filter)&&(!query||Object.values(x).join(' ').toLowerCase().includes(query.trim().toLowerCase())))
 if(tab===4)matches.sort((a,b)=>(state(a).next||a.due).localeCompare(state(b).next||b.due))
 document.querySelector('#count').textContent=matches.length+' 条'
 main.querySelector('section').innerHTML=(matches.slice(0,limit).map(item).join('')||'<p class=sheet>'+(query||filter?'没有匹配的内容':tab===3?'点书签，就能把想背的内容放在这里。':'今天没有待复习的内容。')+'</p>')+(limit<matches.length?'<button class="tag wide" id=more>再看 30 条 ↓</button>':'')
}
function detail(){
 const x=current,idx=matches.indexOf(x)
 const section=(t,v)=>v?'<details><summary>'+t+'</summary><div class=quote>'+esc(v)+'</div></details>':''
 const linked=x.refs?.length?data.filter(y=>y.kind===1&&x.refs.includes(y.code)):[]
 main.innerHTML='<div class=row><button id=back>← 返回列表</button>'+save(x)+'</div><small>'+label(x)+'</small><h1>'+esc(x.kind===1?'看情境，想表达':x.title)+'</h1><p class=hint>'+esc(x.cue||x.cat)+'</p>'+
 (hidden?'<div class=sheet><p>合上答案，先用自己的话说一遍。</p><button class=primary id=show>核对表达</button></div>':
 '<div class=sheet><small>'+['参考范文','参考表达','练习原话 / 记录'][x.kind]+'</small><p class=prose lang=en>'+esc(x.text||x.answer||'这条记录没有原文')+'</p><div class=tools><button class=tag id=hide>遮住背诵</button>'+(x.text||x.answer?'<button class=tag id=speak>听朗读</button>':'')+'</div></div>'+
 section(x.kind===0?'我的原话 / 摘要':'原来容易说成',x.kind===2?'':x.answer)+section('点评与用法',x.notes)+section('来源与记录',x.source)+
 (x.kind===0?'<h2>逐句读</h2>'+x.text.split(/(?<=[.!?])\s+/).map(s=>'<p class=quote lang=en>'+esc(s)+'</p>').join(''):'')+
 '<h2>这次记住了吗？</h2><div class=tools><button class=tag data-rate="0">再练 · 明天</button><button class=primary data-rate="1">记住了 · '+interval(x)+' 天后</button></div>'+
 (linked.length?'<h2>相关表达</h2>'+linked.map(y=>'<p class=quote>'+esc(y.text)+'<br><small>'+esc(y.cue)+'</small></p>').join(''):''))
 + (idx>=0&&idx<matches.length-1?'<button id=next class="tag wide">下一条 →</button>':'')
}
const interval=x=>[1,3,7,14,30][Math.min(state(x).level||0,4)]
function back(){if(filter&&!source().some(x=>x.cat===filter))filter='';list();window.scrollTo(0,offset)}
document.onclick=e=>{
 const b=e.target.closest('button');if(!b)return
 const a=b.dataset,id=b.id
 if(id==='speak'){
  if(!window.speechSynthesis)return warn('当前浏览器不支持朗读。')
  if(speechSynthesis.speaking){speechSynthesis.cancel();b.textContent='听朗读';return}
  const u=new SpeechSynthesisUtterance(current.text||current.answer);u.lang='en-US';u.rate=.9
  u.onend=()=>b.textContent='听朗读';u.onerror=()=>{b.textContent='听朗读';warn('未能朗读，请检查设备的英语语音设置。')}
  b.textContent='停止';speechSynthesis.speak(u);return
 }
 window.speechSynthesis?.cancel()
 if(id==='refresh')return refresh()
 if(id==='about')return alert('拾句 · 实时阅读版\n来源：Unified Review Tracker，打开页面时自动读取。\n练习记录含摘要和管理记录。收藏和复习进度仅保存在当前浏览器，不写回表格。朗读使用设备或浏览器的英语语音。请勿公开分享此文件。')
 if('tab' in a){tab=+a.tab;query=filter='';limit=30;list();scrollTo(0,0)}
 if(id==='more'){limit+=30;rows()}
 if('save' in a){const x=data[a.save];progress[x.id]={...state(x),saved:!state(x).saved};persist();if(current)b.outerHTML=save(x);else rows()}
 if('open' in a){offset=scrollY;current=data[a.open];hidden=tab===4;detail();scrollTo(0,0)}
 if(id==='back')back()
 if(id==='show'||id==='hide'){hidden=id==='hide';detail();scrollTo(0,0)}
 if(id==='next'){current=matches[matches.indexOf(current)+1];hidden=tab===4;detail();scrollTo(0,0)}
 if('rate' in a){
  const x=current,d=new Date(),pass=+a.rate
  d.setDate(d.getDate()+(pass?interval(x):1))
  progress[x.id]={...state(x),next:d.toLocaleDateString('sv-SE'),level:pass?Math.min((state(x).level||0)+1,4):0}
  persist();back()
 }
}

let loading=false
async function refresh(){
 if(loading)return
 loading=true
 const previous=current?.id
 const wasHidden=hidden
 current=null
 data=[]
 main.innerHTML='<p class=sheet>正在读取 Tracker…</p>'
 nav.innerHTML=''
 warn('')
 try{
  const response=await fetch('/api/coach/library',{method:'POST',cache:'no-store',
    headers:{'Content-Type':'application/json'},body:'{}'})
  if(!response.ok)throw Error()
  const {entries}=await response.json()
  if(!Array.isArray(entries))throw Error()
  data=entries
  if(!source().some(x=>x.cat===filter))filter=''
  list()
  current=data.find(x=>x.id===previous)
  if(current){hidden=wasHidden;detail()}
  warn('已从 Tracker 更新 · '+new Date().toLocaleTimeString())
 }catch{
  main.innerHTML='<div class=sheet><h2>无法读取 Tracker</h2><p>请检查网络、Google 授权和表格设置，然后点击刷新。</p></div>'
 }finally{loading=false}
}
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
refresh()
