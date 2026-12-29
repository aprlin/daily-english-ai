import {tracks,scenes,recommend,readSpeaking,speakingKey as key} from './rounds.js'
const $=id=>document.getElementById(id)
const state=readSpeaking(localStorage)
const save=()=>localStorage.setItem(key,JSON.stringify(state))
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(new Date())
const escape=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const active=()=>state.sessions.find(s=>s.key===state.current)
let tracker,busy=false,message='',mode='A',scene='Social'
async function request(action,data={}){
  const response=await fetch('/api/coach/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  if(!response.ok) throw Error('Request failed')
  return response.json()
}
async function run(task,failure){
  if(busy)return
  busy=true
  message='Working…'
  render()
  try{await task();message=''}
  catch{message=failure}
  finally{busy=false;render()}
}
function refresh(){
  tracker=null
  return run(async()=>{tracker=await request('tracker')},'Tracker unavailable. New practice is local only. Check Google OAuth configuration and reconnect.')
}
function start(){
  const item=mode==='C'?tracker.items[Number($('review').value)]:null
  const session={mode,item,key:crypto.randomUUID(),revision:tracker?.revision,turns:[],draft:'',
    prompt:item?.prompt||scenes[scene][mode==='D'?1:0]}
  state.sessions.unshift(session)
  state.current=session.key
  save()
  render()
}
function submit(){
  const s=active()
  if(!s.pending){
    if(!s.draft.trim())return
    s.turns.push({prompt:s.prompt,answer:s.draft,day:today()})
    s.pending=true
    save()
  }
  run(async()=>{
    const result=await request('turn',s)
    Object.assign(s,result,{draft:'',pending:false})
    save()
  },'Turn not confirmed. Your answer is saved. Check the AI configuration or Tracker and retry.')
}
function sync(){
  const s=active()
  run(async()=>{
    if(!(await request('sync',s.receipt)).verified)throw Error()
    s.synced=true
    save()
    tracker=null
    tracker=await request('tracker')
  },'Check the session status. Unverified records remain here for retry. Reconnect to refresh the queue.')
}
function home(){
  const seconds=state.time[today()]||{}
  const suggestion=recommend(seconds,Boolean(tracker?.items.length))
  const cards=Object.entries(tracks).map(([k,[label,percent]])=>
    `<button data-mode="${k}" aria-pressed="${k===mode}"><small>${k} · ${percent}%</small><strong>${label}</strong>${Math.floor((seconds[k]||0)/60)} min today</button>`).join('')
  const setup=mode==='C'? `<label>Due first <select id="review">${(tracker?.items||[]).map((r,i)=>`<option value="${i}">${escape(r.due)} · ${escape(r.id)}</option>`).join('')}</select></label>
    ${tracker?.items.length?'': 'No verified due items available.'}`:
    `<label>Setting <select id="scene">${Object.keys(scenes).map(k=>`<option ${scene===k?'selected':''}>${k}</option>`).join('')}</select></label>`
  return `<h1>Speaking practice</h1>
    <p>${tracker?escape(tracker.checkpoint)+'<br>Latest log · '+escape(tracker.last.join(' · ')):'Tracker disconnected'}</p>
    <button id="refresh">Reconnect Tracker</button>
    <h2>Today’s balance</h2><p>Flexible time targets · Suggested next · ${tracks[suggestion][0]}</p>
    <div class="modes">${cards}</div>
    <section class="panel"><h2>${tracks[mode][0]}</h2><p>${tracks[mode][2].join(' → ')}</p>
    ${setup}<p>${tracker?.writable?'Saved here first. Sync after feedback.':'Local practice only. Sync unavailable.'}</p>
    <button class="primary" id="start" ${mode==='C'&&!tracker?.items.length?'disabled':''}>Start practice →</button></section>
    <h2>Saved sessions</h2>${state.sessions.map((s,i)=>`<button class="record" data-session="${i}">${tracks[s.mode][0]} · ${escape(s.turns[0]?.day)} · ${!s.report?'Resume':s.synced?'Verified':s.receipt?'Awaiting sync':'Local feedback'}</button>`).join('')||'Your first response will be saved on this device.'}`
}
function exercise(s){
  const [name,,steps]=tracks[s.mode]
  const index=s.turns.length-Number(s.pending)
  const header=`<button id="back">← All sessions</button><p class="eyebrow">${name}</p>`
  if(s.report)return header+`<h1>Debrief</h1><p>${escape(s.report.summary)}</p>
    ${s.report.progress?`<h2>Across turns</h2><p>${escape(s.report.progress)}</p>`:''}
    ${s.report.Recall?`<h2>Independent recall</h2><p>${escape(s.report.Recall)}</p>`:''}
    <dl>${['Logic','English','Fluency','Transfer'].map(k=>`<dt>${k}</dt><dd>${escape(s.report[k])}</dd>`).join('')}</dl>
    <p>Text only · Spoken fluency and pronunciation unassessed.</p>
    <details><summary>Read your responses</summary>${s.turns.map(t=>`<strong>${escape(t.prompt)}</strong><p>${escape(t.answer)}</p>`).join('')}</details>
    <p>${s.synced?'Verified in Tracker':s.receipt?'<button class="primary" id="sync">Sync responses to Tracker</button>':'Local only'}</p>`
  return header+`<p>${index+1} / ${steps.length} · ${steps[index]}</p>
    <section class="panel"><h2>${escape(s.prompt)}</h2>
    <label for="answer">Speak first, then type or dictate your response.</label>
    <textarea id="answer" maxlength="3000" rows="7" ${s.pending?'readonly':''}>${escape(s.draft)}</textarea>
    <button id="submit" class="primary">${s.pending?'Retry saved answer':index===steps.length-1?'Get feedback':'Continue →'}</button></section>`
}
function render(){
  $('practice').innerHTML=active()?exercise(active()):home()
  $('status').textContent=message
  const on=(id,fn)=>{if($(id))$(id).onclick=fn}
  document.querySelectorAll('#practice button').forEach(b=>{
    if(busy)b.disabled=true
    if(b.dataset.mode)b.onclick=()=>{mode=b.dataset.mode;render()}
    if(b.dataset.session)b.onclick=()=>{state.current=state.sessions[b.dataset.session].key;save();render()}
  })
  if($('scene'))$('scene').onchange=e=>scene=e.target.value
  if($('answer')){
    $('answer').disabled=busy
    $('answer').oninput=e=>{active().draft=e.target.value;save()}
  }
  on('back',()=>{state.current=null;save();refresh()})
  on('start',start);on('refresh',refresh);on('submit',submit);on('sync',sync)
}
setInterval(()=>{
  const s=active()
  if(!s||s.report||busy||s.pending||document.hidden)return
  const time=state.time[today()]??={}
  time[s.mode]=(time[s.mode]||0)+1
  if(time[s.mode]%10===0)save()
},1000)
refresh()
