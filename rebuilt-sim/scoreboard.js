export function scoreboard(canvas){
 const el=id=>document.getElementById(id)
 const rec=el('record')
 let recorder
 if(!canvas.captureStream||!window.MediaRecorder)rec.hidden=true
 rec.onclick=()=>{
  if(recorder){finish();return}
  let stream
  try{
   stream=canvas.captureStream(30)
   const data=[],writer=new MediaRecorder(stream)
   writer.ondataavailable=e=>{if(e.data.size)data.push(e.data)}
   writer.onstop=()=>{
    stream.getTracks().forEach(t=>t.stop())
    if(!data.length)return
    const url=URL.createObjectURL(new Blob(data,{type:writer.mimeType}))
    const link=document.createElement('a')
    link.href=url;link.download='Rebuilt-Sim-'+Date.now()+(writer.mimeType.includes('mp4')?'.mp4':'.webm')
    link.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
   }
   writer.start(1000);recorder=writer
   rec.setAttribute('aria-pressed','true');rec.title='Stop and save field recording'
  }catch{
   stream?.getTracks().forEach(t=>t.stop())
   rec.hidden=true;el('note').textContent='Recording unavailable in this browser'
   setTimeout(()=>el('note').textContent='',3000)
  }
 }
 function finish(){
  if(recorder?.state==='recording')recorder.stop()
  recorder=null;rec.setAttribute('aria-pressed','false');rec.title='Record field video'
 }
 function set(id,value){
  if(el(id).textContent!==String(value))el(id).textContent=value
 }
 function roster(id,side,timed){
  el("blueTeams").dataset.label=side===1?id:"BLUE";el("redTeams").dataset.label=side===-1?id:"RED"
  for(const [key,sign] of [['blueTeams',1],['redTeams',-1]]){
   el(key).children[1].textContent=side===sign?id:'—'
  }
  el('allianceArrow').textContent=side===1?'←':'→'
  el('allianceArrow').classList.toggle('right',side<0)
  set('session',timed?'Timed Practice':'Free Practice')
  el('split').hidden=!timed
 }
 function update(s,timed){
  const seconds=timed?Math.max(0,Math.ceil(160-s.time)):Math.floor(s.time)
  set('timer',Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'))
  el('timer').classList.toggle('urgent',timed&&seconds<=10)
  if(timed){
   // The six driver-period intervals follow the opening 20 seconds.
   const ends=[20,30,55,80,105,130,160]
   const interval=ends.findIndex(t=>s.time<t)
   set('segment',interval<0?'END':interval===0?'AUTO':interval+' / 6')
   set('remaining',':'+String(interval<0?0:Math.ceil(ends[interval]-s.time)).padStart(2,'0'))
  }
  set('score',s.score);set('redScore',s.redScore)
  set('blueGoal',s.score+' / 360');set('redGoal',s.redScore+' / 360')
  set('load',s.hopper?String(s.loaded):s.loaded+'/12')
 }
 return {update,finish,roster}
}
