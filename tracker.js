import {createHash} from 'node:crypto'
import {INTERVALS} from './public/learning-core.js'

export const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const tabs=['Review Queue','Review Log','Sync Protocol','Teaching Style & Session Format',
 'Advanced Conversation','Free Talk Archive','Personal Error Bank','Progress Dashboard']
const id=process.env.GOOGLE_SPREADSHEET_ID
export const dateToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Los_Angeles'}).format(new Date())
export async function sheets() {
  const {GOOGLE_CLIENT_ID:client_id,GOOGLE_CLIENT_SECRET:client_secret,GOOGLE_REFRESH_TOKEN:refresh_token}=process.env
  if(!id||!/^[a-zA-Z0-9_-]+$/.test(id)||!client_id||!client_secret||!refresh_token) throw Error('OAuth unavailable')
  const token=await fetch('https://oauth2.googleapis.com/token',{method:'POST',signal:AbortSignal.timeout(15000),
    body:new URLSearchParams({client_id,client_secret,refresh_token,grant_type:'refresh_token'})})
  const {access_token}=await token.json()
  if(!token.ok||!access_token) throw Error('Authorization failed')
  return async (path,requests)=>{
    const r=await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+id+path,{
      headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},
      signal:AbortSignal.timeout(25000),method:requests?'POST':'GET',body:requests?JSON.stringify({requests}):undefined})
    if(!r.ok) throw Error('Sheets unavailable')
    return r.json()
  }
}
export async function read(api) {
  const params=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'SERIAL_NUMBER'})
  for(const t of tabs) params.append('ranges',"'"+t+"'!A:Z")
  const {valueRanges}=await api('/values:batchGet?'+params)
  const [queue,log,rules,style]=valueRanges.map(r=>r.values)
  if(queue[0].slice(0,8).join('|')!=='ID|Expression / Chunk|Chinese Context|Category|Status|Last Verified|Next Review|Review Stage'
    ||log[0].join('|')!=='Date|Session|Expression ID|Scenario|User Answer|Feedback|Recall Result|Transfer Result|Next Review|Notes'
    ||!rules.length||!style.length) throw Error('Unexpected layout')
  return {queue,log,policy:reviewPolicy(rules),checkpoint:rules.find(r=>r[0]?.startsWith('当前进度'))?.[1]||'',revision:digest([id,rules,style])}
}
// Google dates are serial days. Also accept literal ISO and US dates.
export function reviewDate(value) {
  if(value==null||value==='') return ''
  if(typeof value==='number'&&value>0&&value<2958466)
    return new Date((Math.floor(value)-25569)*86400000).toISOString().slice(0,10)
  const raw=String(value).trim()
  const us=raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  const iso=us?[us[3],us[1].padStart(2,'0'),us[2].padStart(2,'0')].join('-'):raw
  if(!/^\d{4}-\d\d-\d\d$/.test(iso)||!Number.isFinite(Date.parse(iso))||
    new Date(iso).toISOString().slice(0,10)!==iso) throw Error('Unsupported Tracker date')
  return iso
}
export function reviewPolicy(rules){
  const get=name=>rules.find(r=>r[0]===name)?.[1]||''
  const cadence=get('Review cadence')
  const retention=get('Day 30 retention')
  const scoring=get('Review and scoring')
  const historical=get('C · Historical review 25%')
  const cadenceText=historical||scoring
  const days=cadenceText.match(/\b\d+(?:\/\d+){3,}\b/)?.[0].split('/').map(Number)
  if(cadenceText&&JSON.stringify(days)!==JSON.stringify(INTERVALS))throw Error('Conflicting review intervals')
  if(!/\b1\/3\/7\/14(?:\/30)?-day\b/i.test(cadence)||!/miss retry next day/i.test(cadence)||
    !/successful Day 14 review, schedule Day 30/i.test(retention)||
    (scoring&&!/\b1\/3\/7\/14\/30 days/i.test(scoring))) throw Error('Unsupported review policy')
  return {intervals:days||INTERVALS,dayTwo:/day-2 original recall/i.test(historical)||/Two days after initial practice/i.test(get('Two-day same-sentence recall'))}
}
export function due({queue,log=[],policy={dayTwo:true}},date) {
  // A day-two original recall can fall before the next scheduled review.
  const history=new Map()
  for(const [raw,,id] of log.slice(1)){
    if(!id) continue
    const day=reviewDate(raw)
    if(!id||!/^\d{4}-\d\d-\d\d$/.test(day)) continue
    const dates=history.get(id)||[]
    dates.push(day)
    history.set(id,dates)
  }
  const extra=new Map()
  for(const [id,dates] of history){
    const first=dates.sort()[0]
    const second=new Date(Date.parse(first)+2*86400000).toISOString().slice(0,10)
    if(policy.dayTwo&&second<=date&&dates.at(-1)<second) extra.set(id,second)
  }
  return queue.slice(1).filter(r=>r[0]&&r[2]).flatMap(r=>{
    const scheduled=reviewDate(r[6])
    if(!scheduled||(scheduled>date&&!extra.has(r[0])))return []
    stageDays(r[7])
    return [{id:r[0],prompt:r[2],due:scheduled>date?extra.get(r[0]):scheduled,revision:digest(r),
      extra:scheduled>date,mastered:r[4]==='Mastered'}]
  })
    .sort((a,b)=>a.due.localeCompare(b.due)||Number(a.mastered)-Number(b.mastered))

}
function stageDays(stage){
  const match=String(stage).trim().match(/^(?:day\s*)?(\d+)(?:[- ]?days?)?$/i)
  if(!match||!INTERVALS.includes(Number(match[1])))throw Error('Unsupported review stage')
  return Number(match[1])
}
export function schedule(row,passed,date,extra=false,policy={intervals:INTERVALS}) {
  const stage=stageDays(row[7])
  const {intervals}=policy
  const asCell=(original,iso)=>typeof original==='number'?Date.parse(iso)/86400000+25569:iso
  const verified=asCell(row[5],date)
  if(extra&&passed) return [verified,row[6],row[7]]
  const days=passed?intervals[Math.min(intervals.indexOf(stage)+1,intervals.length-1)]:1
  const next=new Date(date+'T12:00:00Z')
  next.setUTCDate(next.getUTCDate()+days)
  const label=String(row[7]).replace(/\d+/,String(days)).replace(/ days?$/i,days===1?' day':' days')
  return [verified,asCell(row[6],next.toISOString().slice(0,10)),typeof row[7]==='number'?days:label]
}
const values=row=>({values:row.map(v=>({userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:String(v)}}))})
export async function sync(api,event) {
  const {key,rows,item,passed,date,revision}=event
  const marker='Coach_'+key.replaceAll('-','')
  const snapshot=await read(api)
  const matches=s=>s.log.filter(r=>String(r[9]??'').endsWith(marker))
  const verified=s=>digest(matches(s))===digest(rows)
  if(matches(snapshot).length) {
    if(!verified(snapshot)) throw Error('Conflicting submission')
    if(item && !snapshot.queue.some(r=>r[0]===item.id&&digest(r.slice(5,8))===digest(event.update))) throw Error('Queue changed')
    return
  }
  if(snapshot.revision!==revision) throw Error('Protocol changed')
  const meta=await api('?fields=sheets(properties(sheetId,title))')
  const sheetId=name=>meta.sheets.find(s=>s.properties.title===name).properties.sheetId
  const logId=sheetId(tabs[1])
  // Sheets enforces unique named ranges inside the same atomic batch as the append.
  const requests=[
    {addNamedRange:{namedRange:{namedRangeId:marker,name:marker,range:{sheetId:logId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:1}}}},
    {appendCells:{sheetId:logId,rows:rows.map(values),fields:'userEnteredValue'}}
  ]
  let update
  if(item){
    const index=snapshot.queue.findIndex(r=>r[0]===item.id)
    const row=snapshot.queue[index]
    if(index<1||digest(row)!==item.revision||snapshot.queue.filter(r=>r[0]===item.id).length!==1) throw Error('Stale queue')
    update=schedule(row,passed,date,item.extra,snapshot.policy)
    // Competing sessions based on the same queue version cannot both commit.
    const guard='Review_'+digest([item.id,item.revision])
    requests.push({addNamedRange:{namedRange:{name:guard,range:{sheetId:logId,startRowIndex:0,endRowIndex:1,startColumnIndex:0,endColumnIndex:1}}}})
    if(digest(update)!==digest(event.update)) throw Error('Inconsistent schedule')
    requests.push({updateCells:{start:{sheetId:sheetId(tabs[0]),rowIndex:index,columnIndex:5},rows:[values(update)],fields:'userEnteredValue'}})
  }
  if(item){
    const fresh=await read(api)
    const index=requests.at(-1).updateCells.start.rowIndex
    if(fresh.revision!==revision||digest(fresh.queue[index]||[])!==item.revision||
      digest(fresh.log)!==digest(snapshot.log))throw Error('Tracker changed during sync')
  }
  try { await api(':batchUpdate',requests) } catch { /* A lost acknowledgement may still have committed. */ }
  const after=await read(api)
  if(!verified(after)||item&&!after.queue.some(r=>r[0]===item.id&&digest(r.slice(5,8))===digest(update))) throw Error('Unverified')
}
