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
  const params=new URLSearchParams()
  for(const t of tabs) params.append('ranges',"'"+t+"'!A:Z")
  const {valueRanges}=await api('/values:batchGet?'+params)
  const [queue,log,rules,style]=valueRanges.map(r=>r.values)
  if(queue[0].slice(0,8).join('|')!=='ID|Expression / Chunk|Chinese Context|Category|Status|Last Verified|Next Review|Review Stage'
    ||log[0].join('|')!=='Date|Session|Expression ID|Scenario|User Answer|Feedback|Recall Result|Transfer Result|Next Review|Notes'
    ||!rules.length||!style.length) throw Error('Unexpected layout')
  return {queue,log,checkpoint:rules.find(r=>r[0]?.startsWith('当前进度'))?.[1]||'',revision:digest([id,rules,style])}
}
export function due({queue,log=[]},date) {
  // A day-two original recall can fall before the next scheduled review.
  const history=new Map()
  for(const [day,,id] of log.slice(1)){
    if(!id||!/^\d{4}-\d\d-\d\d$/.test(day)) continue
    const dates=history.get(id)||[]
    dates.push(day)
    history.set(id,dates)
  }
  const extra=new Map()
  for(const [id,dates] of history){
    const first=dates.sort()[0]
    const second=new Date(Date.parse(first)+2*86400000).toISOString().slice(0,10)
    if(second<=date&&dates.at(-1)<second) extra.set(id,second)
  }
  return queue.slice(1).filter(r=>r[0]&&r[2]&&/^\d{4}-\d\d-\d\d$/.test(r[6])&&(r[6]<=date||extra.has(r[0])))
    .map(r=>({id:r[0],prompt:r[2],due:r[6]>date?extra.get(r[0]):r[6],revision:digest(r),
      extra:r[6]>date,mastered:r[4]==='Mastered'}))
    .sort((a,b)=>a.due.localeCompare(b.due)||Number(a.mastered)-Number(b.mastered))

}
export function schedule(row,passed,date,extra=false) {
  if(extra&&passed) return [date,row[6],row[7]]
  const stage=parseInt(row[7],10)
  if(!INTERVALS.includes(stage)) throw Error('Unknown stage')
  const days=passed?INTERVALS[Math.min(INTERVALS.indexOf(stage)+1,4)]:1
  const next=new Date(date+'T12:00:00Z')
  next.setUTCDate(next.getUTCDate()+days)
  return [date,next.toISOString().slice(0,10),String(days)]
}
const values=row=>({values:row.map(stringValue=>({userEnteredValue:{stringValue}}))})
export async function sync(api,event) {
  const {key,rows,item,passed,date,revision}=event
  const marker='Coach_'+key.replaceAll('-','')
  const snapshot=await read(api)
  const matches=s=>s.log.filter(r=>r[9]?.endsWith(marker))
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
    update=schedule(row,passed,date,item.extra)
    if(digest(update)!==digest(event.update)) throw Error('Inconsistent schedule')
    requests.push({updateCells:{start:{sheetId:sheetId(tabs[0]),rowIndex:index,columnIndex:5},rows:[values(update)],fields:'userEnteredValue'}})
  }
  try { await api(':batchUpdate',requests) } catch { /* A lost acknowledgement may still have committed. */ }
  const after=await read(api)
  if(!verified(after)||item&&!after.queue.some(r=>r[0]===item.id&&digest(r.slice(5,8))===digest(update))) throw Error('Unverified')
}
