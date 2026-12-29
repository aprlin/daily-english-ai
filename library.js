import {digest,reviewDate} from './tracker.js'

const ranges = [
  "'Review Queue'!A:M", "'Review Log'!A:J", "'Advanced Conversation'!A:K",
  "'Free Talk Archive'!A:J", "'Personal Error Bank'!A:I"
]
const date=value=>{
  try{return reviewDate(value)}catch{return ''}
}
const ids=value=>String(value||'').match(/[A-Za-z]+[\d-]+/g)||[]
export async function readLibrary(api){
  const params=new URLSearchParams({valueRenderOption:'UNFORMATTED_VALUE',dateTimeRenderOption:'SERIAL_NUMBER'})
  for(const range of ranges)params.append('ranges',range)
  const {valueRanges}=await api('/values:batchGet?'+params)
  const [queue,log,lessons,archive,errors]=ranges.map((range,i)=>{
    const rows=valueRanges[i]?.values
    if(!rows?.length)throw Error('Missing library tab')
    return rows.slice(1).filter(r=>r.some(v=>v!==''&&v!=null))
  })
  const entries=[],counts=new Map()
  function add(kind,key,fields){
    const n=counts.get(key)||0
    counts.set(key,n+1)
    entries.push({kind,id:digest([key,n]),i:entries.length,...fields})
  }
  for(const [code,when,title,cue,answer,text,links,source,,next] of archive.reverse()){
    if(!text&&!answer)continue
    add(0,['archive',code].join(':'),{title:String(title||code).replace(/^[AB] /,''),cat:'自由表达',cue,answer,
      text:String(text||''),date:date(when),due:date(next),refs:ids(links),source:[code,source].filter(Boolean).join(' · ')})
  }
  const themes=new Map(lessons.map(r=>[r[2],r]))
  for(const [code,text,cue,category,,,next,,,,,notes,source] of queue){
    if(!text)continue
    const lesson=themes.get(code)
    const paragraph=Boolean(lesson)||String(code).endsWith('-PARA')
    add(paragraph?0:1,'queue:'+code,{code,text:String(text),cue,notes,due:date(next),
      title:paragraph?(lesson?.[1]||cue||code):text,cat:paragraph?'段落练习':category||'日常表达',
      source:[code,source,lesson?.[10]].filter(Boolean).join(' · '),refs:ids(lesson?.[3])})
  }
  for(const [code,topic,answer,text,cue,source,,next,method] of errors){
    if(text)add(1,digest(['error',code,topic]),{title:text,text,cue,cat:'易错表达',answer,
      notes:[topic,method].filter(Boolean).join(' · '),source:code+' · '+source,due:date(next)})
  }
  for(const [when,title,code,cue,answer,notes,recall,transfer,,extra] of log.reverse()){
    add(2,digest(['log',when,title,code,cue,answer]),{title:title||code||date(when),cat:answer?'有回答':'其他记录',
      date:date(when),cue,answer,notes,refs:ids(code),source:[code,recall,transfer,extra].filter(Boolean).join(' · ')})
  }
  return {entries}
}
