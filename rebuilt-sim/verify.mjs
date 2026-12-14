import fs from 'node:fs'
import assert from 'node:assert/strict'
import * as T from './three.module.js'
import {loadRobot,disposeRobot} from './robot.js'
globalThis.self=globalThis
globalThis.ProgressEvent=class{}
T.DefaultLoadingManager.setURLModifier(u=>'data:model/gltf-binary;base64,'+fs.readFileSync(u.split('?')[0]).toString('base64'))
console.log('Team,Triangles,Transparent triangles,Net,Tested poses,Active control tracks')
for(let row of JSON.parse(fs.readFileSync('fleet.json'))){
const r=await loadRobot(row),root=r.wrapper
let total=0,poly=0,net=0,clock={}
root.traverseVisible(m=>{if(m.isMesh){
const n=m.geometry.index.count*(m.isInstancedMesh?m.count:1)/3
total+=n;if(m.material.transparent)poly+=n;if(m.name==='Blender woven hopper fabric')net+=n
}})
assert.equal(total,row.trianglesWithNet+(row.id==='9072'?8:row.id==='4915'?6:0))
assert.equal(total-net,row.triangles+(row.id==='9072'?8:row.id==='4915'?6:0))
const mechanism=pattern=>r.tracks.find(t=>pattern.test(t.node.name))?.node
const fabric=root.getObjectByName('Blender woven hopper fabric')
const front=mechanism(/Front_hopper_and_intake|Intake_carriage|Hopper_slide|Moving_hopper_wall|Sliding_intake_and_hopper_front/i)
const lift=mechanism(/Vertical_hopper/)
const edge=(u)=>{
 const a=fabric.geometry.attributes, v=new T.Vector3(),p=new T.Vector3()
 let k=0
 for(let i=0;i<a.uv.count;i++)if(a.uv.getX(i)===u){v.add(p.fromBufferAttribute(a.position,i));k++}
 assert(k>0)
 return v.divideScalar(k)
}
const offset=(node,u)=>edge(u).sub(node.getWorldPosition(new T.Vector3()))
let start,back,oldAngle=0
assert(total<100000)
const orig=new Map()
for(let i=0;i<=60;i++){
 const p=i/60
 for(const t of r.tracks)clock[t.node.name]=6*p
 r.apply({deploy:p,secondaryDeploy:p,hopper:p,spin:p,aim:p*.6,clock});root.updateMatrixWorld(true)
 for(const t of r.tracks){
 const n=t.node
 if(!i)orig.set(n,n.matrix.clone())
 assert.ok(n.matrixWorld.elements.every(Number.isFinite))
 if(i===60)assert.ok(!n.matrix.equals(orig.get(n)),n.name)
 }
 if(front&&fabric){
   const d=offset(front,1)
   if(!i)start=d.clone()
   assert(d.distanceTo(start)<.00002,row.id+' front seam')
 }
 if(lift){
   const d=offset(lift,0)
   if(!i)back=d.clone()
   assert(d.distanceTo(back)<.00002)
   if(i===60)assert(Math.abs(lift.position.y-orig.get(lift).elements[13]-.172)<.0001)
 }
 if(row.id==='1706'){
   const part=root.getObjectByName('mesh_2_1_attached')
   assert.equal(part.parent,front)
   const b=new T.Box3().setFromObject(part,true)
   assert(b.min.y>.516&&b.max.y<.520)
 }
 if(row.id==='1690'){
   const angle=mechanism(/Shooter_hood/).quaternion.clone().normalize().angleTo(new T.Quaternion())
   assert(angle>=oldAngle-.00015)
   oldAngle=angle
 }
 if(row.id==='6800'){
   const hood=r.tracks.find(t=>t.mode==='hood')
   assert(hood.node.quaternion.equals(new T.Quaternion().fromArray(hood.sampler.evaluate(1.8*p))))
 }
 if(row.id==='4915'){
   const a=r.extension.mesh.geometry.attributes.position
   assert([...a.array].every(Number.isFinite))
 }
 if(i===60&&['1425','4915'].includes(row.id)){
   const center=mechanism(/intake_(front|upper)$/).getWorldPosition(new T.Vector3())
   assert(center.y>.14&&center.y<.17)
 }
 if(row.id==='7769'){
   const roller=mechanism(/intake_roller/)
   assert.equal(roller.parent,front)
   assert.equal(roller.children.length,2)
   assert(roller.position.distanceTo(new T.Vector3().setFromMatrixPosition(orig.get(roller)))<1e-7)
 }
 if(row.id==='5000'){
 let sprocket=root.getObjectByName('84T_Plate_Bearing_Hole_#25_Chain_Sprocket_TTB-0278_v21')
 if(sprocket){let center=new T.Box3().setFromObject(sprocket,true).getCenter(new T.Vector3());assert(Math.hypot(center.x,center.z)<.002)}
 }
}
console.log([row.id,total,poly,net,61,r.tracks.length].join(','))
disposeRobot(r)
}
