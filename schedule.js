function reviewDay(timestamp,offset=0){
  const date=new Date(timestamp)
  date.setDate(date.getDate()+offset)
  date.setHours(0,0,0,0)
  return +date
}

function advance(last, grade, now=Date.now()){
  const days=last?.days||0
  const interval=[1,Math.max(1,Math.ceil(days*1.2)),days?Math.round(days*2.5):1,days?Math.max(4,days*4):4][grade]
  return {grade,days:interval,due:reviewDay(now,interval),at:now}
}

// Normalize older local records and imported backups without changing notes or study times.
function normalizeSchedule(data){
  for(const item of Object.values(data.items)){
    if(item.due===null)continue
    if(item.grade===0 && item.days===0){
      item.days=1
      item.due=reviewDay(item.at,1)
    }else{
      item.due=reviewDay(item.due)
    }
  }
  return data
}
if(typeof module!=='undefined') module.exports=advance
