// One continuous constrained coordinate per fuel piece in a feeder tunnel.
// The hopper and field use Rapier; this lightweight local solver constrains
// the piece to its actual CAD-derived lane while rollers do work along it.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const len=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
export function createFeedGuide(b,lane,points,crowded,skin){
 const lengths=[0]
 for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+Math.max(.00001,len(points[i],points[i-1])))
 const end=lengths.at(-1)
 const throat=Math.min(.17,Math.max(.08,(end-lengths[1])*.37))
 return {b,lane,points,lengths,skin,end,gate:end-throat,i:0,q:0,speed:0,crowded,driven:false}
}
export function feedPoint(g,q){
 let i=0
 while(i<g.points.length-2&&q>=g.lengths[i+1])i++
 const a=g.points[i],b=g.points[i+1],span=g.lengths[i+1]-g.lengths[i]
 const u=clamp((q-g.lengths[i])/span,0,1)
 return {i,pose:{x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,z:a.z+(b.z-a.z)*u},grade:(b.y-a.y)/span}
}
export function advanceFeed(g,dt,{drive,rollerSpeed,traction,reaction=0}){
 if(!drive)return {q:g.q,speed:Math.max(0,g.speed-52*dt)}
 const {grade}=feedPoint(g,g.q)
 // Contact with other foam pieces pushes back on the roller until the
 // piece clears the hopper. The tunnel walls constrain sideways movement.
 const load=(g.i===0?Math.min(22,reaction*.21):0)+(g.compression??0)*13
 const accel=clamp((rollerSpeed-g.speed)*34,-175,traction)-9.81*grade-load
 const speed=clamp(g.speed+accel*dt,0,rollerSpeed*1.045)
 const q=Math.min(g.driven?g.end:g.gate,g.q+(g.speed+speed)*dt*.5)
 return {q,speed:q>=g.gate&&!g.driven?0:speed}
}

// Sample the local contact envelope and feed its compression back into the
// roller load. The Rapier hopper proxy uses the compressed infeed radius,
// while the display keeps the long axes of the compliant ball.
export function contactShape(guide){
 const skin=guide.skin,n=skin.length/3
 const start=guide.lengths[1],part=Math.max(0,(guide.q-start)/Math.max(.001,guide.end-start))
 const i=Math.min(n-1,Math.floor(part*(n-1))),j=Math.min(n-1,i+1)
 const t=Math.max(0,part*(n-1)-i)
 const blend=guide.q<start?Math.max(0,1-(start-guide.q)/.037):1
 const scale=[0,1,2].map(k=>1+((skin[i*3+k]*(1-t)+skin[j*3+k]*t)*.01-1)*blend)
 guide.compression=1-Math.min(...scale)
 return scale
}
