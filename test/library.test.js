import test from 'node:test'
import assert from 'node:assert/strict'
import {readLibrary} from '../library.js'

const tabs=[
  [['ID'],['P-PARA','Full passage','中文'],['X','Take a break','休息','Everyday','','','12/29/2026']],
  [['Date'],['2026-12-29','Round 1','X','At work','My answer','My feedback']],
  [['Lesson'],['01','At work','P-PARA','X']],
  [['ID'],['R1','2026-12-29','Travel','旅行','Actual response','Model response']],
  [['ID'],['C1','Word choice','Original','Better phrase','提示']]
]
test('each opening reads all five source tabs again; additions appear without shifting bookmarks',async()=>{
  const rows=structuredClone(tabs)
  let calls=0
  const api=async path=>{
    calls++
    assert.equal(new URLSearchParams(path.split('?')[1]).getAll('ranges').length,5)
    return {valueRanges:rows.map(values=>({values}))}
  }
  const {entries}=await readLibrary(api)
  assert.equal(entries.length,5)
  assert.equal(entries[0].text,'Model response')
  assert.equal(entries[0].answer,'Actual response')
  assert.equal(entries[1].title,'At work')
  assert.equal(entries[2].due,'2026-12-29')
  assert.equal(entries[3].text,'Better phrase')
  assert.equal(entries[4].notes,'My feedback')
  rows[3].push(['R2','2026-12-30','New article','情境','Answer','Fresh'])
  rows[1].push(['2026-12-30','Round 2','X','Scenario','New practice'])
  const fresh=await readLibrary(api)
  assert.equal(calls,2)
  assert.equal(fresh.entries[0].title,'New article')
  assert.equal(fresh.entries[1].id,entries[0].id)
  assert.equal(fresh.entries.at(-1).id,entries[4].id)
})
test('read failures cannot fall back to stale or partial library data',async()=>{
  await assert.rejects(readLibrary(async()=>({valueRanges:[]})),/Missing library/)
  await assert.rejects(readLibrary(async()=>{throw Error('Offline')}),/Offline/)
})
