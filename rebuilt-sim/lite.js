import {hub,width,length,radius} from './drive.js?v=physics5'
import {aimedMuzzle} from './shooters.js?v=physics5'

// Draw the same simulation without requiring GPU acceleration.
export function overhead(canvas,s,id,clean){
 const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height
 const scale=Math.min(w/8.8,h/6.4)
 const touch=matchMedia('(any-pointer: coarse)').matches||w<=830
 const top=h<560?90:w<=700?175:140, bottom=touch?145:60
 const mid=(h+top-bottom)/2
 const range=Math.max(0,9.25-Math.max(0,h-top-bottom)/(2*scale))
 const focus=clean?Math.max(-range,Math.min(range,s.z)):s.z
 c.fillStyle=clean?'#06090e':'#101923';c.fillRect(0,0,w,h)
 c.save();c.translate(w/2,mid);c.scale(scale,scale);c.translate(0,-focus)
 const box=(x,z,a,b,color)=>{c.fillStyle=color;c.fillRect(x-a/2,z-b/2,a,b)}
 const disc=(x,z,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(x,z,r,0,Math.PI*2);c.fill()}
 box(0,0,width*2+.12,length*2+.12,'#8994a0')
 box(0,0,width*2,length*2,'#464c56')
 box(0,0,width*2,.052,'#e5eaed')
 for(let i=-2;i<=2;i++)box(i*1.55,0,.012,16.5,'#3e454e')
 for(const sign of [-1,1]){
  const z=sign*hub,color=sign>0?'#3696ff':'#e24a57'
  box(0,sign*length,8.2,.12,color)
  box(0,sign*4.266,8.2,.045,color)
  box(sign*.289,sign*7.68,.99,1.14,'#252d37')
  box(sign*.289,sign*7.21,.95,.09,color)
  for(const side of [-1,1]){
   box(sign*.289+side*.43,sign*7.21,.09,.15,'#d6dce3')
   box(side*3.96,sign*5.79,.06,4.34,color)
   box(side*2.604,z,.306,1.17,'#19202a')
   box(side*1.53,z,1.84,1.128,color)
   for(let j=-3;j<=3;j++)box(side*1.53,z+.16*j,1.84,.025,'#394553')
   box(side*3.36,z,1.50,.15,color)
  }
  box(0,z,1.24,1.24,'#162432');disc(0,z,.603,color);disc(0,z,.42,'#12202e')
 }
 c.save();c.translate(s.x,s.z);c.rotate(s.yaw)
 if(s.deploy){
  if(id==='5000')for(const d of [-1,1])box(d*(.4+s.deploy*.15),0,.3*s.deploy,.76,'#ffcb39')
  else box(0,-.42-s.deploy*.15,.78,.30*s.deploy,'#ffcb39')
 }
 box(0,0,.88,.88,'#dfeaf3');box(0,0,.79,.79,'#152638')
 c.fillStyle='#fff';c.beginPath();c.moveTo(0,-.39);c.lineTo(.18,-.17);c.lineTo(-.18,-.17);c.fill()
 c.font='bold .21px Arial';c.textAlign='center';c.fillText(id,0,.12)
 // The white arrow is the drivetrain front; amber marks actual shot axes.
 const aim=s.shooterAim
 if(aim){
  const [fx,,fz]=aim.profile.forward
  c.strokeStyle='#ffb84b';c.lineWidth=.032;c.lineCap='round'
  aim.profile.muzzles.forEach(([x,y,z],lane)=>{
   const m=aimedMuzzle(aim,lane,{x,y,z})
   const a=Math.atan2(fz,fx)+(aim.angles[lane]??0)
   const dx=Math.sin(a),dy=-Math.cos(a),xx=m.z+dx*.24,yy=-m.x+dy*.24
   c.beginPath();c.moveTo(m.z,-m.x);c.lineTo(xx,yy)
   c.moveTo(xx-dx*.065-dy*.036,yy-dy*.065+dx*.036);c.lineTo(xx,yy)
   c.lineTo(xx-dx*.065+dy*.036,yy-dy*.065-dx*.036);c.stroke()
  })
 }
 c.restore()
 for(const b of s.balls)if(!b.held){
  disc(b.x,b.z,radius+.02,'#121a22')
  disc(b.x,b.z,Math.max(2/scale,radius)+(b.shot?.035:0),b.shot?'#ff9039':'#ffdc36')
 }
 c.restore()
}
