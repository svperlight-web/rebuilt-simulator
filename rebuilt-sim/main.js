import {scoreboard} from './scoreboard.js?v=physics1'
import {carousel} from './carousel.js'
import {shooterProfile,createShooterAim} from './shooters.js?v=physics9'
import {overhead} from './lite.js?v=physics9'
import * as T from './three.module.js'
import {RoomEnvironment} from './RoomEnvironment.js'
import {loadRobot,disposeRobot} from './robot.js?v=physics9'
import {arena} from './arena.js'
import {drawBay} from './bay.js'
import {height,step,reset,hub,radius} from './drive.js?v=physics9'
import R from './rapier.js'
import {createFieldPhysics} from './field-physics.js'
import {createDetailedHopper,intakePath} from './detailed-hopper.js?v=physics9'
import {createPhysicsControls,fieldPoint} from './physics-controls.js?v=physics9'
import {createHopperFabric,stepHopperFabric} from './hopper-net.js?v=4'
import {hopperNetRails,hopperNetPose} from './rails.js'
const $=id=>document.getElementById(id),note=t=>$('note').textContent=t
const rows=window.fleet||await (await fetch('fleet.json')).json()
const teams=['Blazing Bulldogs','Simbotics','Error Code Xero','Citrus Circuits','Orbit','Ratchet Rockers','Spartronics','Hammerheads','Mechanical Advantage','Valor','The CREW','TigerBots']
if(window.assets)T.DefaultLoadingManager.setURLModifier(u=>'data:model/gltf-binary;base64,'+assets[u.split('?')[0].split('/').pop()])
let canvas=$('stage')
const scene=new T.Scene(),cam=new T.PerspectiveCamera(40,1,.035,60)
let renderer
const params=new URLSearchParams(location.search)
if(!params.has('lite')){
 try{renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})}catch{}
}
const lite=!renderer
const physicsModes=['gameplay','detailed','classic']
let physicsMode='detailed'
try{const saved=localStorage.getItem('rebuilt.physics');if(physicsModes.includes(saved))physicsMode=saved}catch{}
if(physicsModes.includes(params.get('physics')))physicsMode=params.get('physics')
if(lite){
 const replacement=canvas.cloneNode()
 canvas.replaceWith(replacement);canvas=replacement
 $('inspect').innerHTML='<span>2D overhead mode</span><button id="extend" hidden></button>'
 $('cam').hidden=true
}else{
 canvas.addEventListener('webglcontextlost',()=>location.replace('?lite'))
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05
const pm=new T.PMREMGenerator(renderer),room=new RoomEnvironment()
scene.environment=pm.fromScene(room,.04).texture;pm.dispose();room.dispose();scene.environmentIntensity=.78
scene.add(new T.HemisphereLight(0xffffff,0xa9b9d6,1.45))
for(const [x,y,z,k] of [[2,6,3,2.1],[-4,3,-3,1.7],[-1,2,4,.68]]){
 const sun=new T.DirectionalLight(0xffffff,k);sun.position.set(x,y,z);scene.add(sun)
}
}
const world=lite?new T.Group():await arena().catch(error=>{console.error(error);location.replace("?lite");return new T.Group()});scene.add(world);world.visible=false
const capacity=reset().balls.length+1
const fuel=new T.InstancedMesh(new T.SphereGeometry(radius,10,8),new T.MeshStandardMaterial({color:0xffd513,roughness:.86}),capacity)
fuel.frustumCulled=false;world.add(fuel)
const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128
const ctx=shadowCanvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,18,64,64,64)
gradient.addColorStop(0,'#000a');gradient.addColorStop(1,'#0000');ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128)
const shadows=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}),capacity)
shadows.frustumCulled=false;world.add(shadows)
let index=9,bot,serial=0,playing=false,rotate=.83,tilt=.33,deploy=0,open=false,dirty=true,renderScale=matchMedia("(any-pointer:coarse)").matches?.8:1
let state=reset(),camera=0,speed=4.6,assist=true,fabric,clock={},stick=[0,0],pointer=null,last=0,acc=0,wasPad=false
const keys=new Set(),panel=$('panel'),target=new T.Vector3(),matrix=new T.Matrix4()
const hopperTransform=new T.Object3D()
// Compact display stacks, in chassis coordinates. No rigid-body packing.
const stacks=[[.05,.32],[.046,.39],[.07,.23],[.04,.30],[.12,.29],[.14,.28],[.09,.24],[0,.23],[.06,.23],[.13,.32],[.07,.28],[.18,.25]]
const viewNames=['Chase','Driver','Overhead','Broadcast','Close chase']
const CLOSE_CHASE=4
const scores=scoreboard(canvas)
let autoToss=true,clean=true
try{clean=localStorage.getItem('rebuilt.presentation')!=='event'}catch{}
let timed=false,alliance=1,finished=false
if(!lite&&innerWidth>=900)camera=3
function cameraLabel(){
 $('cam').title=viewNames[camera]+' · Switch camera'
 $('cam').setAttribute('aria-label',$('cam').title)
}
cameraLabel()
// Sample the swept outline once per robot pose. Keeping the same pivot
// throughout a revolution prevents the chassis bobbing as corners pass.
function sweptOutline(root){
 const radii=new Map(),v=new T.Vector3(),transform=new T.Matrix4()
 root.updateMatrixWorld(true)
 root.traverseVisible(mesh=>{
  if(!mesh.isMesh)return
  const points=mesh.geometry.attributes.position
  for(let j=0;j<(mesh.isInstancedMesh?mesh.count:1);j++){
   if(mesh.isInstancedMesh){mesh.getMatrixAt(j,transform);transform.premultiply(mesh.matrixWorld)}
   else transform.copy(mesh.matrixWorld)
   for(let i=0;i<points.count;i++){
    v.fromBufferAttribute(points,i).applyMatrix4(transform)
    const y=Math.floor(v.y*200)/200,r2=(v.x-.03)**2+v.z**2
    if(r2>(radii.get(y)||0))radii.set(y,r2)
   }
  }
 })
 return Array.from(radii,([y,r2])=>[.32-y,Math.sqrt(r2)])
}
const endCam=new T.PerspectiveCamera(29,3,.06,45)
let nextFeed=0,feedSide=1,feeds=false,feedSize,previousSide=0
function fit(){
 const w=innerWidth,h=innerHeight,portrait=w<=700&&h>w
 if(lite){canvas.width=w;canvas.height=h}else{renderer.setPixelRatio(Math.min(devicePixelRatio,1.6)*renderScale*(playing?Math.min(1,1180/w):1));renderer.setSize(w,h,false)}cam.aspect=w/h;cam.clearViewOffset()
 document.body.classList.toggle('clean',playing&&clean)
 world.userData.presentation?.(clean)
 feeds=!clean&&playing&&camera===3&&renderScale>=.8&&w>=960&&h>=540&&!matchMedia('(any-pointer:coarse)').matches
 $('feeds').hidden=!feeds
 document.body.classList.toggle('broadcast',playing&&camera===3)
 if(feeds){
  const aspect=$('blueFeed').clientWidth/$('blueFeed').clientHeight
  endCam.aspect=aspect;endCam.updateProjectionMatrix()
  for(const id of ['blueFeed','redFeed']){
   $(id).width=Math.min(600,Math.ceil(w*.49));$(id).height=Math.round($(id).width/aspect)
  }
  feedSize=Math.round(h*.27);nextFeed=0;previousSide=0
 }
 const head=document.querySelector('header').offsetHeight,foot=document.querySelector('.lineup').offsetHeight
 if(!playing){
  const narrow=h>w
  const top=head+(narrow?62:0)
  const space=h-foot-top
  const span=Math.min(w*(narrow?.96:.48),space*1.13)
  const slot=ring.slot(),base=slot.top-Math.max(6,slot.width*.055)
  const x=w*.5,y=base-span*.32
  cam.fov=32;cam.setViewOffset(w,h,w*.5-x,h*.5-y,w,h)
  cam.userData.distance=1.54*h/(span*2*Math.tan(Math.PI*cam.fov/360))
  cam.userData.bay={x,y,span,base,w,h}
  drawBay($('bay'),x,y+span*.215,span,rows[index].id)
  const name=$('name');name.style.transform='skew(-9deg) scaleX('+Math.min(.92,w*(narrow?.54:.24)/Math.max(1,name.offsetWidth))+')'
 }else if(camera===3){
  // Fit both near corners while keeping a sideline perspective.
  if(feeds)cam.aspect=w/(h-feedSize)
  cam.fov=2*Math.atan(clean?Math.max(.254,.706/cam.aspect):Math.max(.157,.399/cam.aspect))*180/Math.PI
 }else if(camera===CLOSE_CHASE)cam.fov=portrait?76:65
 else cam.fov=portrait?75:63
 cam.updateProjectionMatrix();dirty=true
}
window.addEventListener('resize',fit);document.fonts.ready.then(fit)
const ring=carousel($('list'),rows,teams,select)
let resumeAt=0
async function select(i){
 if(playing)return
 const request=++serial
 index=(i+rows.length)%rows.length;const row=rows[index]
 $('start').disabled=true;$('extend').disabled=true
 if(lite)bot=null
 if(bot&&!lite){scene.remove(bot.wrapper);disposeRobot(bot);bot=null}
 renderer?.clear();note('Loading '+row.id+'…')
 $('name').textContent=row.name
 const shooter=shooterProfile(row.id)
 $('spec').innerHTML='<div><small>Drive</small>Swerve</div><div><small>Shooter</small>'+shooter.type+'</div><div><small>Burst target</small>≈'+shooter.bps+' BPS</div>'
 $('spec').lastElementChild.title=shooter.bpsSource
 $('count').textContent=String(index+1).padStart(2,'0')+' / 12'
 ring.center(index)
 rotate=.83;tilt=.33;open=false;deploy=0;clock={};$('extend').textContent='Deploy intake';fit()
 try{
  if(lite){
   const image=new Image()
   image.src=window.assets?.[row.id+'.webp']||row.id+'.webp'
   await image.decode().catch(()=>{})
   if(request!==serial)return
   bot={row,image,deploySeconds:row.id==='1678'?59/30:(row.deploy-1)/30}
   $('start').disabled=false;dirty=true;note('');return
  }
  const model=await loadRobot(row)
  if(request!==serial){disposeRobot(model);return}
  bot=model;scene.add(bot.wrapper);fabric=createHopperFabric(row.id)
  $('start').disabled=false;$('extend').disabled=false;dirty=true;note('')
 }catch(e){note('Could not load '+row.id+'. Select a robot to retry.');console.error(e)}
}
$('prev').onclick=()=>select(index-1);$('next').onclick=()=>select(index+1)
$('extend').onclick=()=>{open=!open;$('extend').textContent=open?'Retract intake':'Deploy intake'}
canvas.onpointerdown=e=>{if(!playing){canvas.setPointerCapture(e.pointerId);pointer=[e.clientX,e.clientY]}}
canvas.onpointermove=e=>{if(pointer){rotate-=(e.clientX-pointer[0])*.009;tilt=T.MathUtils.clamp(tilt+(e.clientY-pointer[1])*.007,.03,1.43);pointer=[e.clientX,e.clientY];dirty=true}}
canvas.onlostpointercapture=()=>{pointer=null;resumeAt=performance.now()+2500}
const intakeButton=document.querySelector('[data-code="ShiftLeft"]')
let intakeOn=false,wasIntakePad=false
function setIntake(on){
 intakeOn=on
 intakeButton.setAttribute('aria-pressed',String(on))
 intakeButton.textContent=on?'Stow':'Intake'
}
setIntake(false)
function toggleIntake(){if(playing&&!finished&&!panel.open)setIntake(!intakeOn)}
function clear(){keys.clear();stick=[0,0];$('stick').firstChild.style.transform=''}
function restart(){
 state.physics?.free();state.hopper?.free()
 finished=false;setIntake(false);note('');state=reset()
 if(alliance<0){state.z*=-1;state.yaw=Math.PI}
 const id=rows[index].id
 state.shooterAim=createShooterAim(id,bot?.turretPivots?.map(p=>[p.x,p.y,p.z]))
 if(playing&&physicsMode!=='classic'){
  state.physics=createFieldPhysics()
  state.hopper=createDetailedHopper(R,id,{foam:physicsMode==='detailed',solverIterations:physicsMode==='detailed'?12:8})
  state.hopper.intakePath=intakePath(id)
  state.power=createPhysicsControls(id,physicsMode)
  state.hopper.step(state,0)
 }
 scores.roster(rows[index].id,alliance,timed)
 scores.update(state,timed)
 clock={};fabric=createHopperFabric(rows[index].id);acc=0;clear()}
function mode(run){
 if(run&&!bot)return
 playing=world.visible=run;if(renderer)renderer.toneMappingExposure=run?.79:1.05;scene.background=run?new T.Color(0x141f31):null
 document.querySelector('header').hidden=run
 if(!run)scores.finish()
 $('bay').hidden=run;$('garage').hidden=run;$('hud').hidden=!run
 $('mode').textContent=run?'PRACTICE  /  '+rows[index].id:'ROBOT GARAGE'
 restart();fit()
}
$('start').onclick=()=>mode(true);$('exit').onclick=()=>mode(false);$('reset').onclick=restart
$('cam').onclick=()=>{if(lite)return;camera=(camera+1)%viewNames.length;cameraLabel();fit()}
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{note('Fullscreen unavailable');setTimeout(()=>note(''),2200)}}
function modal(settings){
 clear()
 $('content').innerHTML=settings?'<h2>Settings</h2><label>Match style<select id="presentation"><option value="clean">Clean</option><option value="event">Event</option></select></label><label>Practice clock<select id="duration"><option value="free">Free practice</option><option value="timed">2:40 countdown</option></select></label><label>Alliance<select id="side"><option value="1">Blue</option><option value="-1">Red</option></select></label><label>Simulation physics<select id="physics"><option value="gameplay">Gameplay</option><option value="detailed">Detailed contacts</option><option value="classic">Classic (lighter)</option></select></label><small id="restartNotice">Changing physics, clock or alliance restarts practice.</small><label>Camera<select id="view"><option>Chase</option><option>Driver</option><option>Overhead</option><option>Broadcast</option><option>Close chase</option></select></label><label>Rotate garage robots<input id="spin" type="checkbox"></label><label>Graphics<select id="quality"><option value=".6">Low</option><option value=".8">Balanced</option><option value="1">High</option></select></label><label>Top speed<input type="range" min="2" max="6" step=".1" id="speed"><output id="units"></output></label><label>Automatic human player tosses<input id="feeder" type="checkbox"></label><label>Auto aim at alliance hub<input id="assist" type="checkbox"></label>':
 '<h2>Driver controls</h2><p>Collect yellow fuel with the front intake and shoot into your alliance hub. Each hub counts its own fuel. Options lets you switch sides, choose a camera or start a timed run. REC saves field video without the controls.</p><p><b>WASD / left stick</b> · Drive<br><b>Q and E / right stick</b> · Rotate<br><b>Shift / left trigger</b> · Toggle intake<br><b>Space / right trigger</b> · Hold to shoot<br><b>C / Y</b> · Cycle camera<br><b>R</b> · Reset run &nbsp; <b>Esc</b> · Pause</p><p>Chase and Close chase use robot-relative steering. Other cameras use screen-relative steering. With Auto aim on, turrets track the hub and fixed shooters turn the robot while you hold Shoot. With it off, point the shooter itself at the hub before firing.</p><p>The human player aims at your alliance hub automatically until the rack empties. You can disable this in Options. On touchscreens, use the left pad to drive and tap Intake to deploy or stow it, and hold the other buttons to turn or shoot.</p>'
 if(settings){
  $('presentation').value=clean?'clean':'event'
  $('presentation').onchange=e=>{
   clean=e.target.value==='clean'
   try{localStorage.setItem('rebuilt.presentation',e.target.value)}catch{}
   fit()
  }
  $('restartNotice').hidden=!playing
  $('physics').value=physicsMode
  $('physics').onchange=e=>{
   physicsMode=e.target.value
   try{localStorage.setItem('rebuilt.physics',physicsMode)}catch{}
   if(params.has('physics')){
    const url=new URL(location.href);url.searchParams.set('physics',physicsMode)
    if(url.protocol==='http:'||url.protocol==='https:')history.replaceState(null,'',url)
   }
   restart()
  }
  $('duration').value=timed?'timed':'free'
  $('duration').onchange=e=>{timed=e.target.value==='timed';restart()}
  $('side').value=String(alliance)
  $('side').onchange=e=>{alliance=Number(e.target.value);restart()}
  $('view').parentElement.hidden=lite
  $('view').selectedIndex=camera
  $('view').onchange=e=>{camera=e.target.selectedIndex;cameraLabel();fit()}
  const toggle=document.createElement('button')
  toggle.textContent=lite?'Try 3D mode':'Use lightweight 2D mode'
  toggle.onclick=()=>{const url=new URL(location.href);if(lite)url.searchParams.delete('lite');else url.searchParams.set('lite','');location.href=url.href}
  $('content').append(toggle)
  if(lite)$('quality').parentNode.style.display='none'
  $('quality').value=renderScale===1?'1':String(renderScale).slice(1)
  $('quality').onchange=e=>{renderScale=+e.target.value;fit()}
  $('speed').value=speed;$('speed').oninput=e=>{speed=+$('speed').value;$('units').value=speed.toFixed(1)+' m/s'};$('speed').oninput()
  $('spin').checked=ring.rotating;$('spin').onchange=e=>ring.rotating=e.target.checked
  $('feeder').checked=autoToss;$('feeder').onchange=e=>{autoToss=e.target.checked;state.autoAt=state.time+1}
  $('assist').checked=assist;$('assist').onchange=e=>assist=e.target.checked
 }
 panel.querySelector('.go').textContent=playing?'Resume':'Done';panel.showModal()
}
$('options').onclick=()=>modal(true);$('help').onclick=()=>modal(false)
$('guide').onclick=()=>modal(false);$('settings').onclick=()=>modal(true)
window.onkeydown=e=>{
 if(panel.open)return
 if(e.code==='Escape'&&playing){modal(false);return}
 if(!playing){if(e.code==='ArrowLeft')select(index-1);if(e.code==='ArrowRight')select(index+1);return}
 if(['Space','ShiftLeft','ShiftRight','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault()
 if(e.code==='ShiftLeft'||e.code==='ShiftRight'){if(!e.repeat)toggleIntake();return}
 if(!e.repeat&&e.code==='KeyC')$('cam').click()
 if(!e.repeat&&e.code==='KeyR')restart()
 keys.add(e.code)
}
window.onkeyup=e=>keys.delete(e.code)
if(!document.fullscreenEnabled)$('full').hidden=true
window.onblur=()=>{clear();if(playing&&!panel.open)modal(false)}
intakeButton.onclick=toggleIntake
for(const b of document.querySelectorAll('[data-code]')){
 if(b===intakeButton)continue
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(b.dataset.code)}
 b.onlostpointercapture=()=>keys.delete(b.dataset.code)
}
const pad=$('stick')
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);pad.onpointermove(e)}
pad.onpointermove=e=>{
 if(!pad.hasPointerCapture(e.pointerId))return
 const b=pad.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2,k=Math.max(42,Math.hypot(x,y))
 stick=[x/k,y/k];pad.firstChild.style.transform='translate('+stick[0]*39+'px,'+stick[1]*39+'px)'
}
pad.onlostpointercapture=()=>{stick=[0,0];pad.firstChild.style.transform=''}
const key=(...codes)=>Number(codes.some(c=>keys.has(c)))
function inputs(){
 let g;try{g=Array.from(navigator.getGamepads?.()||[]).find(Boolean)}catch{}
 const axis=i=>Math.abs(g?.axes[i])>.13?g.axes[i]:0,pressed=i=>g?.buttons[i]?.pressed
 const intakePad=Boolean(pressed(6))
 if(intakePad&&!wasIntakePad)toggleIntake();wasIntakePad=intakePad
 if(pressed(3)&&!wasPad)$('cam').click();wasPad=pressed(3)
 return {forward:key('KeyW','ArrowUp')-key('KeyS','ArrowDown')-axis(1)-stick[1],right:key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+axis(0)+stick[0],turn:T.MathUtils.clamp(key('KeyE')-key('KeyQ')+axis(2),-1,1),intake:intakeOn,fire:key('Space')||pressed(7),side:bot.row.id==="5000",relative:!lite&&(camera===0||camera===CLOSE_CHASE),speed,reach:bot.deploySeconds,aim:assist}
}
function practice(dt){
 const s=state,input=inputs()
 input.alliance=alliance
 if(camera===3)[input.forward,input.right]=[input.right,-input.forward]
 if(camera===1&&alliance<0){input.forward*=-1;input.right*=-1}
 if(finished)dt=0
 acc+=dt
 while(acc>=1/120){
  input.autoToss=autoToss
  step(s,input,1/120);acc-=1/120
  if(timed&&s.time>=160-1e-7){
   finished=true;s.time=160;acc=0;scores.finish()
   note('Time up · Blue '+s.score+' / Red '+s.redScore+' · ↺ to restart')
   break
  }
 }
 const rack=$('rack'),remaining=String(s.stock[alliance])
 rack.hidden=!autoToss
 if(rack.textContent!==remaining)rack.textContent=remaining
 if(lite)overhead(canvas,s,bot.row.id,clean)
 else{
 const y=height(s.x,s.z),sin=Math.sin(s.yaw),cos=Math.cos(s.yaw)
 bot.wrapper.position.set(s.x,y,s.z);bot.wrapper.rotation.y=Math.PI/2-s.yaw
 for(const t of bot.tracks)if(t.mode==='spin'){
  const n=t.node.name
  const motion=/indexer|serializer|feed|roller floor|transfer kicker/i.test(n)?25*(s.power?.speeds.feed??s.spin):
   /intake|kicker/i.test(n)?26*(s.power?.speeds.intake??Number(input.intake)):30*s.spin
  clock[n]=(clock[n]||0)+dt*motion
 }
 const aims=s.shooterAim?.angles.map(angle=>-angle)
 const id=rows[index].id
 if(!s.hopper&&hopperNetRails[id])stepHopperFabric(fabric,hopperNetPose(id,s.deploy),s.loaded>=7?[{x:.31,z:0,pressure:(s.loaded-6)*.08}]:[],dt)
 bot.apply({deploy:s.deploy,secondaryDeploy:s.deploy,hopper:s.deploy,spin:s.spin,hoodSpin:s.power?.hood??s.spin,aim:0,aims,clock,netFabric:s.hopper?.fabric??fabric})
 let j=0,k=1
 shadows.setMatrixAt(0,matrix.makeScale(1.6,1,1.6).setPosition(s.x,y+.012,s.z))
 for(const b of s.balls){
  if(b.held)continue
  if(b.releaseSkin&&s.time-b.releaseAt<.060){
   const t=Math.max(0,1-(s.time-b.releaseAt)/.060)
   hopperTransform.position.set(b.x,b.y,b.z)
   hopperTransform.rotation.set(0,b.releaseYaw??0,0)
   hopperTransform.scale.set(...b.releaseSkin.map(r=>1+(r-1)*t))
   hopperTransform.updateMatrix();fuel.setMatrixAt(j++,hopperTransform.matrix)
  }else fuel.setMatrixAt(j++,matrix.makeTranslation(b.x,b.y,b.z))
  if(!b.racked&&!b.transit)shadows.setMatrixAt(k++,matrix.makeScale(.2,1,.2).setPosition(b.x,height(b.x,b.z)+.012,b.z))
 }
 if(s.hopper){
  const poses=s.hopper.poses()
  for(const {b} of s.power.feeds)if(b.feedPose)poses.push(b.feedPose)
  for(const pose of poses){
   const p=fieldPoint(s,pose,y),c=Math.min(.065,pose.foamCompression??0)
   hopperTransform.position.set(p.x,p.y,p.z)
   hopperTransform.rotation.set(0,pose.skin?Math.PI/2-s.yaw-(pose.yaw??0):0,0)
   if(pose.skin)hopperTransform.scale.set(...pose.skin)
   else hopperTransform.scale.set(1+c*.35,1-c,1+c*.35)
   hopperTransform.updateMatrix();fuel.setMatrixAt(j++,hopperTransform.matrix)
  }
 }else{
 const [center,floor]=stacks[index]
 for(let i=0;i<s.loaded;i++){
  const forward=center+(.5-Math.floor(i/4)%2)*.1524+s.deploy*.082
  const sideways=(i%4-1.5)*.1524
  fuel.setMatrixAt(j++,matrix.makeTranslation(s.x+forward*sin+sideways*cos,y+floor+Math.floor(i/8)*.1524,s.z-forward*cos+sideways*sin))
 }
 }
 fuel.count=j;shadows.count=k;fuel.instanceMatrix.needsUpdate=shadows.instanceMatrix.needsUpdate=true
 const zoom=Math.max(1,1/cam.aspect)
 if(camera===0){
  cam.position.set(s.x-sin*2.82*zoom,y+1.95*zoom,s.z+cos*2.82*zoom)
  target.set(s.x+sin*1.6,y+.77,s.z-cos*1.6)
 }else if(camera===CLOSE_CHASE){
  // Slightly off-centre and elevated to show both the hopper opening and
  // shooter while keeping the field ahead readable. Back out on phones.
  const pull=Math.max(1,Math.min(1.55,.84/cam.aspect));
  const back=1.55*pull,shoulder=.30;
  cam.position.set(s.x-sin*back+cos*shoulder,y+1.48+.32*(pull-1),s.z+cos*back+sin*shoulder)
  target.set(s.x+sin*.42,y+.50,s.z-cos*.42)
 }else if(camera===1){
  cam.position.set(0,3.95,11.1*alliance);target.set(0,.12,3.85*alliance)
 }else if(camera===3){
  if(clean){cam.position.set(14,10,0);target.set(0,.27,0)}
  else{cam.position.set(22,13.25,0);target.set(0,.53,0)}
 }else{
  cam.position.set(0,Math.min(10,6.3*zoom),s.z+1.55);target.set(0,0,s.z-.8)
 }
 scene.background.setHex(clean?0x06090e:0x111721)
 cam.lookAt(target);world.userData.follow(cam.position,bot.wrapper.position,camera===3)
 }
 scores.update(s,timed)
 const recent=s.power?.shotTimes.filter(t=>s.time-t<=1.25)??[]
 const pace=recent.length>=3&&recent.at(-1)-recent[0]>.15?'  ·  '+((recent.length-1)/(recent.at(-1)-recent[0])).toFixed(1)+' BPS':''
 $('readout').textContent=(lite?'2D':viewNames[camera])+'  ·  '+(alliance>0?'Blue':'Red')+' '+bot.row.id+'  ·  '+Math.hypot(s.vx,s.vz).toFixed(1)+' m/s   ·   '+(input.fire?(assist&&s.shooterAim?.error>.065?'Lining up':'Shooting'):input.intake?'Intake':assist?'Auto aim':'Manual aim')+pace
}
if(params.has('verify'))window.rebuiltTest={
 snapshot:()=>({shotTimes:state.power?.shotTimes.slice()??[],team:bot?.row.id,playing,profile:physicsMode,ready:!$('start').disabled,time:state.time,loaded:state.loaded,score:state.score,
   active:Boolean(state.physics),yaw:state.yaw,aimAngles:state.shooterAim?.angles,aimPivots:state.shooterAim?.mount,redScore:state.redScore,intakeOn,deploy:state.deploy,poses:state.hopper?.poses().length??0}),
 tick:(input,n)=>{for(let i=0;i<n;i++)step(state,{forward:0,right:0,turn:0,speed,reach:1,aim:true,alliance,side:bot.row.id==='5000',...input},1/120);return window.rebuiltTest.snapshot()}
}
function tick(now){
 requestAnimationFrame(tick)
 const dt=Math.min(.065,(now-last)*.001);last=now
 if(!bot||panel.open)return
 if(playing)practice(dt)
 else if(lite){
  if(!dirty)return
  const {x,base,span}=cam.userData.bay,c=canvas.getContext('2d')
  c.clearRect(0,0,canvas.width,canvas.height)
  const image=bot.image,k=span*.73/Math.max(1,image.naturalWidth,image.naturalHeight*1.23)
  if(image.naturalWidth)c.drawImage(image,x-image.naturalWidth*k/2,base-image.naturalHeight*k,image.naturalWidth*k,image.naturalHeight*k)
 }
 else{
  if(!pointer&&ring.rotating&&now>resumeAt){rotate+=dt*.225;dirty=true}
  if(!dirty&&deploy===Number(open))return
  deploy=T.MathUtils.clamp(deploy+(open?1:-1)*dt/bot.deploySeconds,0,1)
  bot.wrapper.position.set(0,0,0);bot.wrapper.rotation.set(0,0,0)
  bot.apply({deploy,secondaryDeploy:deploy,hopper:deploy,spin:0,aim:0,clock:{}})
  const d=cam.userData.distance*(1+.1*deploy)
  if(!bot.outlines)bot.outlines=new Map()
  const pose=Math.round(deploy*10)
  if(!bot.outlines.has(pose))bot.outlines.set(pose,sweptOutline(bot.wrapper))
  const {h,w,base}=cam.userData.bay
  const c=Math.cos(tilt),s=Math.sin(tilt)
  let bottom=0
  for(const [down,r] of bot.outlines.get(pose)){
   bottom=Math.max(bottom,(down*c+r*s)/(d+down*s-r*c))
  }
  const center=base-bottom*h/(2*Math.tan(cam.fov*Math.PI/360))
  cam.setViewOffset(w,h,0,h*.5-center,w,h)
  target.set(.03,.32,0);cam.position.set(Math.sin(rotate)*Math.cos(tilt)*d,.32+d*Math.sin(tilt),Math.cos(rotate)*Math.cos(tilt)*d).add(new T.Vector3(.03,0,0));cam.lookAt(target)
 }
 if(feeds){
  // Stagger small end views and cache the frames independently of the main camera.
  if(now>=nextFeed){
   const screen=$(feedSide>0?'blueFeed':'redFeed'),ratio=renderer.getPixelRatio()
   const w=screen.width/ratio,h=screen.height/ratio
   renderer.setScissorTest(true);renderer.setScissor(0,0,w,h);renderer.setViewport(0,0,w,h)
   endCam.position.set(4.75,1.35,feedSide*5.82)
   endCam.lookAt(0,.86,feedSide*5.82)
   world.userData.follow(endCam.position,bot.wrapper.position,true)
   renderer.render(scene,endCam)
   screen.getContext('2d').drawImage(canvas,0,canvas.height-screen.height,screen.width,screen.height,0,0,screen.width,screen.height)
   renderer.setScissorTest(false)
   world.userData.follow(cam.position,bot.wrapper.position,true)
   // Only the robot and airborne fuel move in an alliance end during practice.
   // Refresh the far end less often while the driver is cycling locally.
   const local=Math.sign(state.z)
   if(previousSide===0||feedSide!==local||Math.abs(state.z)<2.7||now-previousSide>=600){
    if(feedSide!==local)previousSide=now
    feedSide*=-1
   }
   nextFeed=now+90
  }
  renderer.setViewport(0,feedSize,innerWidth,innerHeight-feedSize)
 }
 renderer?.render(scene,cam);dirty=false
}
select(index);requestAnimationFrame(tick)
