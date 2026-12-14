import {GLTFLoader} from './GLTFLoader.js'
import {MeshoptDecoder} from './meshopt_decoder.module.js'
import * as T from './three.module.js'
import {width,length,hub,goal} from './drive.js'

const sides=[-1,1],steel=0x8e9aa8,light=0xc3cbd2,dark=0x151b24,trim=0x333e4c
const blue=0x075ae6,red=0xde162d,white=0xf6faff,amber=0xffb312
function paint(w,h,draw){
 const el=document.createElement('canvas');el.width=w;el.height=h
 draw(el.getContext('2d'),w,h)
 const map=new T.CanvasTexture(el);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return map
}
function carpet(){
 return paint(1024,2048,(c,w,h)=>{
  const pixels=c.createImageData(w,h),data=pixels.data
  let seed=26
  for(let i=0;i<data.length;i+=4){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0
   const n=(seed>>>24)*.048+57+1.5*Math.sin(i*.75)
   data[i]=n;data[i+1]=n+4;data[i+2]=n+10;data[i+3]=255
  }
  c.putImageData(pixels,0,0)
  c.translate(w/2,h/2);c.scale(w/(width*2),h/(length*2))
  function rect(x,z,a,b,color){c.fillStyle=color;c.fillRect(x-a/2,z-b/2,a,b)}
  function shade(x,z,a,b,opacity){
   c.save();c.translate(x,z);c.scale(a,b)
   const g=c.createRadialGradient(0,0,.15,0,0,1)
   g.addColorStop(0,'rgba(4,9,16,'+opacity+')');g.addColorStop(1,'#04091000')
   rect(0,0,2,2,g);c.restore()
  }
  for(let j=-2;j<=2;j++)rect(j*1.55,0,.009,16.5,'#080a1338')
  rect(0,0,8.2,.052,'#e5eaed')
  for(const side of sides){
   c.save();if(side<0)c.rotate(Math.PI)
   const color=side>0?'#0567ff':'#ed1b34'
   const glow=c.createLinearGradient(0,8.25,0,6)
   glow.addColorStop(0,color+'55');glow.addColorStop(1,color+'00')
   rect(0,7.125,8.2,2.25,glow)
   for(const q of sides){
    shade(q*2.61,hub,.38,.84,.76)
    shade(q*1.5,hub,1.6,.89,.63)
   }
   rect(0,hub,1.45,1.45,'#0b0e1880');shade(0,hub,1.47,1.42,.94)
   for(let i=-4;i<=4;i++)shade(i,8.24,1.32,.52,.73)
   rect(4.04,0,.12,16.5,'#131a2240')
   for(let i=-8;i<=8;i++)shade(4.1,i,.34,1.2,.62)
   c.restore()
  }
 })
}
// One vertex-coloured buffer per finish, including the small mechanical details.
export async function arena(){
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
 const {scene:cad}=await loader.loadAsync('FE-2026.glb')
 const group=new T.Group(),field=new Map(),stands=new Map(),venue=new T.Group(),eye=new T.Vector3(),player=new T.Vector3()
 group.add(venue)
 // A low graphite apron supports the stations in the uncluttered field view.
 const apron=new T.Group()
 group.add(apron)
 group.userData.presentation=clean=>{
  venue.visible=!clean
  apron.visible=clean
 }
 let batches=field
 const solid=new T.MeshStandardMaterial({vertexColors:true,roughness:.76,metalness:.09})
 const alloy=new T.MeshStandardMaterial({vertexColors:true,roughness:.39,metalness:.62})
 const led=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 const glass=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.135,depthWrite:false,side:T.DoubleSide})
 const unit=new T.BoxGeometry(),v=new T.Vector3(),rgb=new T.Color(),up=new T.Vector3(0,1,0)
 function geometry(g,m,color,pos,scale,rotation){
  if(!batches.has(m))batches.set(m,{p:[],n:[],c:[],uv:[],idx:[]})
  const b=batches.get(m),base=b.p.length/3
  rgb.setHex(color)
  for(let i=0;i<g.attributes.position.count;i++){
   v.fromBufferAttribute(g.attributes.position,i).multiply(scale).applyQuaternion(rotation).add(pos)
   b.p.push(v.x,v.y,v.z)
   v.fromBufferAttribute(g.attributes.normal,i).divide(scale).normalize().applyQuaternion(rotation)
   b.n.push(v.x,v.y,v.z);b.c.push(rgb.r,rgb.g,rgb.b)
   b.uv.push(g.attributes.uv.getX(i),g.attributes.uv.getY(i))
  }
  for(const i of g.index.array)b.idx.push(i+base)
 }
 function box(x,y,z,w,h,d,color,m=solid,rx=0,ry=0,rz=0){
  geometry(unit,m,color,new T.Vector3(x,y,z),new T.Vector3(w,h,d),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)))
 }
 function rail(a,b,size,color=steel,m=alloy){
  const start=new T.Vector3(...a),end=new T.Vector3(...b),dir=end.clone().sub(start)
  geometry(unit,m,color,start.lerp(end,.5),new T.Vector3(size,dir.length(),size),new T.Quaternion().setFromUnitVectors(up,dir.normalize()))
 }
 function panel(map,options={}){
  return new T.MeshBasicMaterial({map,toneMapped:false,side:T.DoubleSide,...options})
 }
 const plane=new T.PlaneGeometry()
 function face(mat,x,y,z,w,h,ry=0,rx=0){
  geometry(plane,mat,white,new T.Vector3(x,y,z),new T.Vector3(w,h,1),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,0)))
 }
 face(new T.MeshStandardMaterial({map:carpet(),roughness:1}),0,-.002,0,8.24,16.56,0,-Math.PI/2)
 const mesh=panel(paint(64,64,c=>{
  c.strokeStyle='#1c2027';c.lineWidth=4;c.beginPath()
  c.moveTo(0,0);c.lineTo(64,64);c.moveTo(64,0);c.lineTo(0,64);c.stroke()
 }),{transparent:true,opacity:.84,depthWrite:false})
 mesh.map.wrapS=mesh.map.wrapT=T.RepeatWrapping;mesh.map.repeat.set(18,17)
 const marker=panel(paint(180,180,c=>{
  c.fillStyle='white';c.fillRect(0,0,180,180);c.fillStyle='black';c.fillRect(14,14,152,152)
  c.fillStyle='white'
  for(const [j,row] of ['100110','011001','011111','101001','100100','001011'].entries())
   for(let i=0;i<6;i++)if(row[i]==='1')c.fillRect(33+i*19,33+j*19,19,19)
 }))
 // Marker centres from the FE-2026 vinyl parts. Graphics are illustrative.
 const tags=[[3.3687,0.5524,8.2629,-2],[2.9368,0.5524,8.2691,-2],[-0.2889,0.5524,-8.2625,2],[0.1429,0.5524,-8.2625,2],[-3.3687,0.5524,-8.2629,2],[-2.9368,0.5524,-8.2691,2],[-0.597,1.124,3.6449,-1],[0.6032,1.124,4.0005,1],[0.0,1.124,4.2423,2],[0.3556,1.124,3.0477,-2],[-0.3556,1.124,4.2423,2],[0.0,1.124,3.0414,-2],[0.597,1.124,3.6449,1],[-0.597,1.124,4.0005,-1],[-0.3556,1.124,-3.0477,2],[0.3556,1.124,-4.2423,-2],[-0.597,1.124,-4.0005,-1],[0.6032,1.124,-3.6449,1],[0.0,1.124,-4.2485,-2],[0.0,1.124,-3.0414,2],[-0.597,1.124,-3.6449,-1],[0.597,1.124,-4.0005,1],[-3.3902,0.889,3.6822,2],[-3.3902,0.889,3.6138,-2],[3.3902,0.889,3.6138,-2],[3.3902,0.889,3.6822,2],[0.289,0.5524,8.2688,-2],[-0.1429,0.5524,8.2688,-2],[3.3902,0.889,-3.6076,2],[3.3902,0.889,-3.676,-2],[-3.3902,0.889,-3.676,-2],[-3.3902,0.889,-3.6076,2]]
 for(const [x,y,z,dir] of tags){
  const a=dir*Math.PI/2
  const yaw=Math.abs(dir)===1?a:dir>0?0:Math.PI
  face(marker,x+.007*Math.sin(yaw),y,z+.007*Math.cos(yaw),.238,.238,yaw)
 }
 // A single reusable crowd texture keeps distant rows inexpensive.
 const fans=panel(paint(2048,112,c=>{
  const shirts=['#2f5799','#353945','#872430','#c4c3bf','#161821','#e6bc47','#397865']
  const skin=['#9f6549','#e7ae88','#754732','#d5946e']
  for(let i=0;i<42;i++){
   const x=i*49+22,y=26+Math.round(6*Math.sin(i*42))
   c.fillStyle=shirts[(i*13+Math.floor(i*i/3))%shirts.length]
   c.beginPath();c.roundRect(x-17,y+14,34,70,13);c.fill()
   c.fillStyle=skin[(i*13+Math.floor(i/6))%4]
   c.beginPath();c.arc(x,y,13,0,Math.PI*2);c.fill()
   c.fillStyle='#18141a';c.beginPath();c.arc(x,y-3,13,Math.PI,2*Math.PI);c.fill()
   const g=c.createLinearGradient(x-18,0,x+18,0)
   g.addColorStop(0,'#04081690');g.addColorStop(.38,'#ffffff10');g.addColorStop(1,'#000b')
   c.globalCompositeOperation='source-atop';c.fillStyle=g;c.fillRect(x-18,0,36,112);c.globalCompositeOperation='source-over'
  }
 }),{alphaTest:.5,color:0xb4b9c3})
 for(const s of sides){
  const color=s>0?blue:red,glow=s>0?0x459eff:0xff4554,Z=s*hub
  // Wrap the bottom seam around the outside of the two rear hex faces.
  // The straight CAD placeholder cuts through the clear funnel at its apex.
  const net=new T.PlaneGeometry(1,1,40,16)
  const pos=net.attributes.position
  for(let i=0;i<pos.count;i++){
   const t=pos.getY(i)+.5,x=pos.getX(i)*1.44
   const edge=Math.min(1,Math.abs(x)/.53)
   const pole=3.39-.596*t
   const inset=(.38-.306*edge)*Math.min(1,(.72-Math.abs(x))/.19)*(1-t)**2
   pos.setXYZ(i,x,1.83+1.2*t,s*(pole-inset))
  }
  geometry(net,mesh,white,new T.Vector3(),new T.Vector3(1,1,1),new T.Quaternion())
  net.dispose()
  batches=stands
  // A banked grandstand, aisle lights and suspended event graphics.
  box(s*9.9,3,0,.2,9,26,0x091020)
  box(0,3,s*12.6,20,9,.12,0x111823)
  for(let row=0;row<7;row++){
   const x=s*(5.2+row*.66),y=.68+row*.41
   box(x,y*.5,0,.68,y,23.8,0x171e29)
   box(x,y,0,.68,.033,23.8,0x404b5b)
   face(fans,x-s*.14,y+.475,row%2?.26:0,22.45,1.05,-s*Math.PI/2)
   for(let j=-21;j<=21;j++){
    if(j%10===0){box(x,y+.018,j*.54,.66,.02,.36,0x8595a5);continue}
    const seat=[0x23303e,0x1d2836,0x304056,0x26374f,0x1b2431][(j*11+row*7+250)%5]
    box(x+s*.09,y+.29,j*.54,.084,.51,.47,seat,solid,0,0,-s*.14)
    box(x-s*.08,y+.12,j*.54,.35,.08,.46,seat)
   }
  }
  box(s*4.86,.36,0,.09,.72,23,0x090e15)
  box(s*4.8,.6,0,.04,.035,22.9,white,led)
  for(let j=-4;j<=4;j++){
   box(s*4.8,.51,j*2.55,.04,.062,2.44,j<0?red:j>0?blue:white,led)
   box(s*9.6,3.63,j*2.55,.15,.095,2.39,j<0?red:blue,led)
   box(s*9.6,5,j*2.55,.22,3,.16,trim)
  }
  const banner=panel(paint(1024,192,(c,w,h)=>{
   c.fillStyle='#0b101b';c.fillRect(0,0,w,h)
   c.fillStyle=s>0?'#146dff':'#f52a41'
   for(let j=0;j<4;j++)for(const x of [0,838]){
    c.save();c.translate(x+j*63,0);c.transform(1,0,-.48,1,0,0);c.fillRect(0,0,38,h);c.restore()
   }
   c.textAlign='center';c.font='italic 900 84px Arial';c.fillStyle='#f6f8fc'
   c.fillText('REBUILT',446,125);c.fillStyle='#ffcb39';c.fillText('SIM',709,125)
  }))
  face(banner,0,3.43,s*12.4,9,1.69,s>0?Math.PI:0)
  for(const q of sides){
   face(banner,q*9.33,4.7,s*5.7,8.6,1.61,-q*Math.PI/2)
   for(let j=0;j<6;j++){
    box(q*(5.2+j*.75),2.6,s*12.4,.12,5.2,.3,trim)
    box(q*(5.2+j*.75),2.6,s*12.22,.035,4.94,.05,glow,led)
   }
   box(q*3.8,2.32,s*11.8,.08,4.64,.08,steel,alloy)
  }
  for(const y of [4.33,4.65])box(0,y,s*11.8,11,.052,.052,steel,alloy)
  for(let j=-12;j<=12;j++){
   rail([j*.44,4.33,s*11.8],[(j+1)*.44,4.65,s*11.8],.025)
   if(j%2===0)box(j*.44,4.21,s*11.8,.52,.105,.18,white,led)
  }
  batches=field
 }
 batches=stands
 box(0,-.16,0,21,.26,26,0x10151e)
 solid.side=T.DoubleSide;alloy.side=T.DoubleSide
 // In world space, fade anything between the camera and the player.
 // Near-side walls clear completely when the chase camera backs through them.
 group.userData.follow=(camera,position,wide)=>{eye.copy(camera);player.copy(wide?camera:position)}
 for(const [pool,parent] of [[field,group],[stands,venue]])for(const [mat,b] of pool){
  const g=new T.BufferGeometry()
  for(const [name,data,n] of [['position',b.p,3],['uv',b.uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(data,n))
  g.setIndex(b.idx)
  // Colours and normals stay in normalized integer form on the GPU.
  g.setAttribute('color',new T.Uint8BufferAttribute(b.c.map(c=>Math.round(c*255)),3,true))
  if(!mat.isMeshBasicMaterial)g.setAttribute('normal',new T.Int8BufferAttribute(b.n.map(n=>Math.round(n*127)),3,true))
  if(!mat.map)g.deleteAttribute('uv')
  parent.add(new T.Mesh(g,mat))
 }
 const base=new T.Mesh(new T.BoxGeometry(9.28,.15,18.58),new T.MeshBasicMaterial({color:0x171c24,toneMapped:false}))
 base.position.y=-.083
 apron.add(base)
 const edge=new T.Mesh(new T.BoxGeometry(9.24,.024,18.54),new T.MeshBasicMaterial({color:0x37404e,toneMapped:false}))
 edge.position.y=-.157
 apron.add(edge)
 group.add(cad)
 cad.traverse(o=>{
  if(!o.isMesh)return
  const mat=o.material
  if(mat.transparent){mat.depthWrite=false;mat.forceSinglePass=true}
  if(mat.name==='red'||mat.name==='blue'){mat.emissive.copy(mat.color);mat.emissiveIntensity=.16}
 })
 group.traverse(o=>{
  if(!o.isMesh)return
  const mat=o.material
  mat.onBeforeCompile=shader=>{
   shader.uniforms.eye={value:eye};shader.uniforms.player={value:player}
   shader.vertexShader='varying vec3 point;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n point=(modelMatrix*vec4(position,1.)).xyz;')
   shader.fragmentShader='varying vec3 point;uniform vec3 eye,player;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
    #include <clipping_planes_fragment>
    if(abs(point.z)>9.275 && abs(point.y)<.006)discard;
    vec3 seg=eye-player-vec3(0.,.32,0.);
    float u=dot(eye-point,seg)/max(.001,dot(seg,seg));
    if(eye.x>10. && point.x>4.3 && point.y>=0.) discard;
    if(point.y>.005 && u>0. && u<1.){
     if((abs(point.z)>7.11 && eye.z*sign(point.z)>7.14) ||
        (abs(point.x)>4.03 && eye.x*sign(point.x)>4.04)) discard;
     float d=length(eye-u*seg-point);
     float alpha=mix(.14,1.,smoothstep(.58,.94,d));
     if(point.y>.17 && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))>alpha) discard;
    }
   `)
  }
 })
 return group
}
