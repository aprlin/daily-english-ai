import test from 'node:test'
import assert from 'node:assert/strict'
import {tracks,nextStep,recommend} from '../public/rounds.js'
import {coach,normalizeFeedback,makeEvent} from '../coach.js'
import {schedule,read,due,sync} from '../tracker.js'
import {randomUUID} from 'node:crypto'

test('targets and turn boundaries',()=>{
  assert.deepEqual(Object.values(tracks).map(t=>t[1]),[25,35,25,15])
  assert.equal(recommend({A:25,B:35,C:25}), 'D')
  for(const [k,expected] of Object.entries({A:['develop','retell'],B:['coach','transfer'],C:[],D:['reply','surprise']})){
    const steps=[...expected,'feedback']
    assert.deepEqual(steps.map((_,i)=>nextStep(k,i+1)),steps)
    assert.throws(()=>nextStep(k,steps.length+1))
  }
})
const grade={rating:'Pass',evidence:'clear'}
const feedback={progress:'More detail',Recall:grade,summary:'Useful detail',English:grade,Logic:grade,Fluency:grade,Transfer:grade}
test('typed text never receives a spoken rating or untested transfer',()=>{
  const report=normalizeFeedback(feedback,'A')
  assert.equal(report.Fluency,'N/A')
  assert.equal(report.Transfer,'N/A')
  assert.equal(normalizeFeedback(feedback,'B').Transfer,'Pass — clear')
})
const day='2026-12-29'
const row=['X','Example','情境','Work','Mastered','2026-12-10','2026-12-24','14']
test('retention and misses leave mastery intact',()=>{
  assert.deepEqual(schedule(row,true,day),[day,'2027-01-28','30'])
  assert.deepEqual(schedule(row,false,day),[day,'2026-12-30','1'])
  assert.equal(row[4],'Mastered')
})
test('additional original recall preserves the existing date on success',()=>{
  const future=[...row];future[6]='2027-01-02'
  const state={queue:[[],future],log:[[],['2026-12-27','','X']]}
  assert.equal(due(state,day)[0].extra,true)
  assert.equal(schedule(future,true,day,true)[1],future[6])
  state.log.push([day,'','X'])
  assert.deepEqual(due(state,day),[])
})
async function fixture(){
  const queue=[['ID','Expression / Chunk','Chinese Context','Category','Status','Last Verified','Next Review','Review Stage'],[...row]]
  const log=[['Date','Session','Expression ID','Scenario','User Answer','Feedback','Recall Result','Transfer Result','Next Review','Notes']]
  let writes=0
  const decode=r=>r.values.map(v=>v.userEnteredValue.stringValue)
  const api=async(path,requests)=>{
    if(path.startsWith('/values'))return {valueRanges:[queue,log,[['Review cadence','1/3/7/14-day reviews; after a miss retry next day'],['Day 30 retention','After successful Day 14 review, schedule Day 30']],[['style']]].map(values=>({values:structuredClone(values)}))}
    if(path.startsWith('?'))return {sheets:['Review Queue','Review Log'].map((title,sheetId)=>({properties:{title,sheetId}}))}
    writes++
    const [guard,append,,patch]=requests
    assert.ok(guard.addNamedRange.namedRange.namedRangeId)
    log.push(...append.appendCells.rows.map(decode))
    queue[1].splice(5,3,...decode(patch.updateCells.rows[0]))
    throw Error('lost response')
  }
  const snapshot=await read(api)
  const session={item:due(snapshot,day)[0],key:randomUUID(),revision:snapshot.revision,mode:'C',
    turns:[{day,prompt:'情境',answer:'=literal'}]}
  const event=makeEvent(session,normalizeFeedback(feedback,'C'),day,'2027-01-28')
  event.update=schedule(row,true,day)
  return {api,event,queue,log,count:()=>writes}
}
test('readback after lost response, literal input, duplicate retry',async()=>{
  const f=await fixture()
  await sync(f.api,f.event)
  await sync(f.api,f.event)
  assert.equal(f.count(),1)
  assert.equal(f.log[1][4],'=literal')
  assert.equal(f.queue[1][4],'Mastered')
  f.log[1][3]='changed'
  await assert.rejects(sync(f.api,f.event))
})
test('reject stale queue, unsigned writes and unverified updates',async()=>{
  const f=await fixture()
  await assert.rejects(coach('/api/coach/sync',{event:f.event}))
  await assert.rejects(sync((path,batch)=>batch?{}:f.api(path),f.event))
  f.queue[1][1]='updated'
  await assert.rejects(sync(f.api,f.event))
  assert.equal(f.count(),0)
})

test('a row changed between metadata lookup and write is never patched',async()=>{
  const f=await fixture()
  await assert.rejects(sync(async(path,batch)=>{
    if(path.startsWith('?'))f.queue[1][6]='2027-03-01'
    return f.api(path,batch)
  },f.event),/changed during sync/)
  assert.equal(f.count(),0)
})
