// Positions around the front, sides and rear of the selector.
export function carousel(list,rows,teams,select){
 const cards=[],size=rows.length
 const asset=file=>window.assets?.[file]||file
 const motion=matchMedia('(prefers-reduced-motion: reduce)')
 let rotating=!motion.matches
 motion.addEventListener('change',()=>rotating=!motion.matches)
 let selected=0,position=0,goal=0,drag,raf,previous=0,blockClick=false
 const wrap=n=>((n%size)+size)%size
 const offset=n=>wrap(n+size/2)-size/2
 for(const [i,row] of rows.entries()){
  const card=document.createElement('button')
  card.title=teams[i]+' · '+row.name
  card.setAttribute('aria-label','Team '+row.id+', '+teams[i])
  card.innerHTML='<i></i><b>'+row.id+'</b><span>'+teams[i]+'</span>'
  const badge=card.querySelector('i')
  badge.style.backgroundImage='url("'+asset('team-badges.webp')+'")'
  badge.style.backgroundPosition=(i%4)*100/3+'% '+Math.floor(i/4)*50+'%'
  card.onclick=e=>{if(!blockClick||!e.detail)select(i)}
  list.append(card)
  cards.push({card})
 }
 // Horizontal distance, elevation, scale, yaw and brightness at each stop.
 const stops=[
  [0,0,1,0,1],[.985,.09,.83,39,.94],[1.52,.30,.61,57,.73],
  [1.04,.50,.48,-28,.52],[.53,.56,.43,-16,.42],[0,.56,.40,0,.32]
 ]
 function layout(){
  const width=list.clientWidth,height=list.clientHeight
  if(!width||!height)return
  const cardWidth=Math.min(width*(innerHeight>width?.44:.265),height*(innerHeight>width?.92:1.12))
  list.style.setProperty('--card',cardWidth+'px')
  for(const [i,{card}] of cards.entries()){
   const d=offset(i-position),r=Math.abs(d),side=Math.sign(d)
   card.style.visibility=r>=5?'hidden':'visible'
   if(r>=5)continue
   const j=Math.floor(r)
   const [x,y,k,yaw,light]=stops[j].map((v,n)=>v+(stops[j+1][n]-v)*(r-j))
   card.style.zIndex=String(100-Math.round(r*16))
   card.style.filter='brightness('+light+')'
   card.style.transform='translate(-50%, -50%) translate('+side*x*cardWidth+'px,'+(-y*cardWidth*.67)+'px) perspective('+cardWidth*2.5+'px) rotateY('+side*yaw+'deg) scale('+k+')'
  }
 }
 function animate(now){
  const delta=goal-position
  position+=delta*(1-Math.exp(-Math.min(50,now-previous)/88))
  previous=now
  if(Math.abs(delta)<.002||motion.matches)position=goal
  layout()
  raf=position===goal?0:requestAnimationFrame(animate)
 }
 function center(index){
  if(list.contains(document.activeElement))cards[index].card.focus({preventScroll:true})
  if(!list.dataset.ready)position=index
  list.dataset.ready='true'
  selected=index;goal=position+offset(index-position)
  for(const [n,{card}] of cards.entries()){
   card.classList.toggle('active',n===index)
   card.setAttribute('aria-pressed',n===index);card.tabIndex=n===index?0:-1
  }
  if(!raf){previous=performance.now();animate(previous)}
 }
 list.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  blockClick=false
  drag={x:e.clientX,start:position,id:e.pointerId}
 }
 list.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  const dx=e.clientX-drag.x
  if(!blockClick&&Math.abs(dx)<7)return
  list.setPointerCapture(e.pointerId)
  blockClick=true;cancelAnimationFrame(raf);raf=0
  position=drag.start-dx/parseFloat(list.style.getPropertyValue('--card'))
  layout()
 }
 function release(e){
  if(drag?.id!==e.pointerId)return
  drag=null
  if(blockClick){
   const next=wrap(Math.round(position))
   if(next===selected)center(next)
   else select(next)
  }
 }
 window.addEventListener('pointerup',release)
 window.addEventListener('pointercancel',release)
 new ResizeObserver(layout).observe(list)
 // Read the untransformed center slot even while the ring is turning.
 function slot(){
  layout()
  const card=cards[selected].card
  return {top:list.getBoundingClientRect().top+card.offsetTop-card.offsetHeight/2,width:card.offsetWidth}
 }
 return {center,slot,get rotating(){return rotating},set rotating(value){rotating=value}}
}
