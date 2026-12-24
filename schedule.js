function advance(last, grade, now=Date.now()){
  const days=last?.days||0
  const interval=[0,Math.max(1,Math.ceil(days*1.2)),days?Math.round(days*2.5):1,days?Math.max(4,days*4):4][grade]
  const date=new Date(now)
  if(interval) date.setDate(date.getDate()+interval)
  else date.setMinutes(date.getMinutes()+10)
  return {grade,days:interval,due:+date,at:now}
}
if(typeof module!=='undefined') module.exports=advance
