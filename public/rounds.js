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
export function recommend(seconds) {
  const total=Object.values(seconds).reduce((a,b)=>a+b,0)
  const gap=k=>tracks[k][1]*(total+1)/100-(seconds[k]||0)
  return Object.keys(tracks).sort((a,b)=>gap(b)-gap(a))[0]
}
