export const tracks = {
  A: ['Speak More',25,['First response','Follow-up','Independent retelling']],
  B: ['Build & transfer',35,['First response','Restate','New situation']],
  C: ['Historical review',25,['Independent recall']],
  D: ['Conversation Flow',15,['Opening','Follow-up','Unexpected turn']]
}
export const scenes = {
  Social: ['What made you decide to try hiking?', 'We just met at a trailhead. Is this your first time on this trail?'],
  Workplace: ['What would you change about how your team plans projects?', 'The client needs a firm deadline today. Can you commit to Friday?'],
  Everyday: ['What makes a trip with family go well?', 'Hi! Your train was canceled. Where are you trying to get to today?']
}
export function nextStep(mode,count) {
  if (!Object.hasOwn(tracks,mode) || count<1 || count>tracks[mode][2].length) throw Error('Invalid turn')
  if(count===tracks[mode][2].length) return 'feedback'
  if(mode==='D') return count===1?'reply':'surprise'
  if(mode==='B') return count===1?'coach':'transfer'
  return count===1?'develop':'retell'
}
export function recommend(seconds,hasDue=true) {
  const total=Object.values(seconds).reduce((a,b)=>a+b,0)
  const gap=k=>tracks[k][1]*(total+1)/100-(seconds[k]||0)
  return Object.keys(tracks).filter(k=>hasDue||k!=='C').sort((a,b)=>gap(b)-gap(a))[0]
}

export const speakingKey='daily-speaking-v2'
export function readSpeaking(storage){
  return JSON.parse(storage.getItem(speakingKey)||'{"sessions":[],"time":{}}')
}
export function mergeSpeaking(local,incoming){
  if(incoming===undefined)return local
  if(!Array.isArray(incoming?.sessions)||!incoming.time||typeof incoming.time!=='object')
    throw Error('Invalid speaking backup')
  const merged=structuredClone(local)
  const ids=new Set(local.sessions.map(s=>s.key))
  for(const s of incoming.sessions){
    if(!s||!Object.hasOwn(tracks,s.mode)||!/^[a-f0-9-]{36}$/.test(s.key)||
      typeof s.draft!=='string'||typeof s.prompt!=='string'||!Array.isArray(s.turns)||
      s.turns.length>tracks[s.mode][2].length||s.turns.some(t=>typeof t?.answer!=='string'||
        typeof t.prompt!=='string'||typeof t.day!=='string'))throw Error('Invalid speaking session')
    if(!ids.has(s.key)){
      merged.sessions.push(structuredClone(s))
      ids.add(s.key)
    }
  }
  if(!merged.current&&ids.has(incoming.current))merged.current=incoming.current
  for(const [date,times] of Object.entries(incoming.time)){
    if(!/^\d{4}-\d\d-\d\d$/.test(date)||!times||typeof times!=='object')throw Error('Invalid practice date')
    const day=merged.time[date]??={}
    for(const [mode,seconds] of Object.entries(times)){
      if(!Object.hasOwn(tracks,mode)||!Number.isSafeInteger(seconds)||seconds<0)throw Error('Invalid practice time')
      day[mode]=Math.max(day[mode]||0,seconds)
    }
  }
  return merged
}
