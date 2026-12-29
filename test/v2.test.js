import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {recommend,mergeSpeaking} from '../public/rounds.js'

// This file runs in its own Node test worker. No real credentials or external calls.
Object.assign(process.env,{GOOGLE_SPREADSHEET_ID:'fixture',GOOGLE_CLIENT_ID:'client',
  GOOGLE_CLIENT_SECRET:'secret',GOOGLE_REFRESH_TOKEN:'refresh',OPENAI_API_KEY:'test',COACH_SIGNING_KEY:randomUUID()})
const {coach,normalizeFeedback}=await import('../coach.js')
const {reviewDate,schedule,reviewPolicy,due,dateToday}=await import('../tracker.js')
const rules=[['Review cadence','After successful recall use 1/3/7/14-day reviews; after a miss retry next day'],
  ['Day 30 retention','After successful Day 14 review, schedule Day 30 retention'],
  ['Two-day same-sentence recall','Two days after initial practice, retest.']]
const day='2026-12-29'
const row=['X','take a break','休息','Work','Mastered','2020-01-01','12/29/2020','3 days']
const grade={rating:'Pass',evidence:'clear wording'}
const result={summary:'Good',Logic:grade,English:grade,Transfer:grade,progress:'More detail in the final turn',
  Recall:{rating:'Needs work',evidence:'natural alternative, target absent'}}

test('dates and stages handle Google serials, US literals, numbers and day labels',()=>{
  assert.equal(reviewDate(25569),'1970-01-01')
  assert.equal(reviewDate('12/29/2026'),day)
  assert.throws(()=>reviewDate('2/29/2026'))
  assert.equal(due({queue:[[],row]},day)[0].due,'2020-12-29')
  for(const [stage,next] of [['1-day','3-day'],['1 day','3 days'],['3 days','7 days'],[7,14],['Day 14','Day 30'],['30','30']]){
    const update=schedule([...row.slice(0,5),45000,45001,stage],true,day)
    assert.equal(update[2],next)
    assert.equal(reviewDate(update[0]),day)
    assert.equal(typeof update[1],'number')
  }
  assert.throws(()=>schedule([...row.slice(0,7),'3 weeks'],true,day))
})
test('unsupported cadence stops scheduling and day-two follows the protocol',()=>{
  assert.throws(()=>reviewPolicy([['Review cadence','weekly'],rules[1]]))
  assert.throws(()=>reviewPolicy([...rules,['C · Historical review 25%','1/3/7/14/60 cadence']]))
  const state={queue:[[],[...row.slice(0,6),'2027-01-01',1]],log:[[],['12/27/2026','','X']]}
  assert.equal(due({...state,policy:reviewPolicy(rules)},day)[0].extra,true)
  assert.deepEqual(due({...state,policy:reviewPolicy(rules.slice(0,2))},day),[])
})
test('recommendations omit unavailable review and preserve it when due',()=>{
  const time={A:25,B:35,D:15}
  assert.equal(recommend(time,true),'C')
  assert.notEqual(recommend(time,false),'C')
})
test('backup merge keeps active local drafts and restores missing pending sessions once',()=>{
  const draft={key:randomUUID(),prompt:'Start',turns:[],mode:'A',draft:'local'}
  const pending={...draft,key:randomUUID(),pending:true,turns:[{prompt:'Start',answer:'saved',day}]}
  const local={sessions:[draft],current:draft.key,time:{[day]:{A:20}}}
  const backup={sessions:[{...draft,draft:'old'},pending],current:pending.key,time:{[day]:{A:10,D:15}}}
  const merged=mergeSpeaking(local,backup)
  assert.deepEqual(merged.sessions,[draft,pending])
  assert.equal(merged.current,draft.key)
  assert.deepEqual(merged.time[day],{A:20,D:15})
  assert.deepEqual(mergeSpeaking(merged,backup),merged)
  assert.throws(()=>mergeSpeaking(local,{...backup,sessions:[{...draft,mode:'bad'}]}))
})
test('missing comparison or recall cannot silently substitute English quality',()=>{
  assert.throws(()=>normalizeFeedback({...result,progress:''},'A'))
  assert.throws(()=>normalizeFeedback({...result,Recall:null},'C'))
})
function mockServices(t){
  const queue=[['ID','Expression / Chunk','Chinese Context','Category','Status','Last Verified','Next Review','Review Stage'],[...row]]
  const log=[['Date','Session','Expression ID','Scenario','User Answer','Feedback','Recall Result','Transfer Result','Next Review','Notes']]
  const data={valueRanges:[queue,log,rules,[['style']]].map(values=>({values}))}
  const prompts=[]
  let writes=0
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(url==='https://oauth2.googleapis.com/token'){
      assert.equal(options.body.get('grant_type'),'refresh_token')
      return Response.json({access_token:'fixture'})
    }
    if(url.includes('api.openai.com')){
      const {messages}=JSON.parse(options.body)
      prompts.push(messages)
      const content=messages[0].content.includes('final feedback')?result:{prompt:'What happened next?'}
      return Response.json({choices:[{message:{content:JSON.stringify(content)}}]})
    }
    assert.ok(url.startsWith('https://sheets.googleapis.com/v4/spreadsheets/fixture'))
    assert.equal(options.headers.Authorization,'Bearer fixture')
    if(url.includes('batchGet')){
      assert.match(url,/UNFORMATTED_VALUE/)
      return Response.json(data)
    }
    if(url.includes('?fields='))return Response.json({sheets:['Review Queue','Review Log'].map((title,sheetId)=>({properties:{title,sheetId}}))})
    assert.ok(url.endsWith(':batchUpdate'))
    const {requests}=JSON.parse(options.body)
    const decode=r=>r.values.map(v=>v.userEnteredValue.stringValue??v.userEnteredValue.numberValue)
    writes++
    log.push(...requests[1].appendCells.rows.map(decode))
    if(requests.length===4){
      assert.match(requests[2].addNamedRange.namedRange.name,/^Review_/)
      queue[1].splice(5,3,...decode(requests[3].updateCells.rows[0]))
    }
    return Response.json({})
  })
  return {queue,log,prompts,writes:()=>writes}
}
for(const mode of ['A','B','C','D'])test(mode+' full cycle with signed sync, tamper rejection and retry',async t=>{
  const f=mockServices(t)
  const day=dateToday()
  const {revision,items}=await coach('/api/coach/tracker',{})
  const item=mode==='C'?items[0]:null
  const session={key:randomUUID(),mode,item,revision,turns:[]}
  let prompt=item?.prompt||'Opening',response
  for(let i=0;i<(item?1:3);i++){
    session.turns.push({prompt,answer:'Answer '+i,day})
    response=await coach('/api/coach/turn',session)
    if(i<2&&!item){
      assert.equal(response.report,undefined)
      prompt=response.prompt
      if(mode==='A'&&i===1)assert.match(prompt,/without looking back/)
    }
  }
  const {report,receipt}=response
  assert.deepEqual(JSON.parse(f.prompts.at(-1)[1].content).turns,session.turns)
  assert.equal(report.Fluency,'N/A')
  if(!item)assert.equal(report.progress,result.progress)
  const changed=structuredClone(receipt)
  changed.event.rows[0][4]='edited'
  await assert.rejects(coach('/api/coach/sync',changed),/Invalid receipt/)
  assert.equal(f.writes(),0)
  for(let i=0;i<2;i++)assert.ok((await coach('/api/coach/sync',receipt)).verified)
  assert.equal(f.writes(),1)
  if(item){
    assert.match(f.log[1][6],/^Needs work/)
    assert.match(f.log[1][9],/Retention miss/)
    assert.deepEqual(f.queue[1].slice(4),['Mastered',day,new Date(Date.parse(day)+86400000).toISOString().slice(0,10),'1 day'])
  }else{
    assert.ok(f.log.slice(1).every(r=>r[6]===''))
    assert.equal(Boolean(f.log.at(-1)[7]),mode==='B')
    assert.deepEqual(f.queue[1],row)
  }
})
