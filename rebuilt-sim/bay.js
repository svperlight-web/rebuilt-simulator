export function drawBay(canvas,x,y,span,id){
 const w=canvas.width=innerWidth,h=canvas.height=innerHeight,c=canvas.getContext('2d')
 const horizon=y-span*.19
 c.fillStyle='#0c1016';c.fillRect(0,0,w,h)
 function glow(r,t,col){const g=c.createRadialGradient(x,t,0,x,t,r);g.addColorStop(0,col);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(0,0,w,h)}
 glow(span*1.25,horizon-span*.25,'#556470')
 for(let i=-18;i<20;i++){
  const u=x+i*span*.14
  c.fillStyle='#05080b24';c.fillRect(u,0,3,horizon)
  c.fillStyle='#fafcff09';c.fillRect(u+3,0,1,horizon)
 }
 c.save();c.translate(x,horizon);c.transform(.82,0,-.18,1,0,0)
 c.font=span*.64+'px Race,Arial';c.textAlign='center';c.fillStyle='#afc1d317'
 c.fillText(id,0,0)
 c.restore()
 const g=c.createLinearGradient(0,horizon,0,y+span*.4)
 g.addColorStop(0,'#282f38');g.addColorStop(.35,'#363e47');g.addColorStop(1,'#090e14')
 c.fillStyle=g;c.fillRect(0,horizon,w,h)
 function line(x1,y1,x2,y2,color,size=1){c.strokeStyle=color;c.lineWidth=size;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()}
 for(let j=-30;j<=30;j++)line(x+j*span*.071,horizon,x+j*span*.37,h,'#090f183d')
 for(let j=1;j<14;j++)line(0,horizon+span*j*j*.009,w,horizon+span*j*j*.009,'#080e1633')
 line(0,horizon,w,horizon,'#0a0f16',10)
 c.shadowColor='#d6e6ff';c.shadowBlur=16
 for(let j=-4;j<=4;j++)line(x+(j-.42)*span*.49,horizon,x+(j+.42)*span*.49,horizon,'#d2e2ff95',2)
 c.shadowBlur=0
 c.save();c.translate(x,y);c.scale(1,.305)
 function ring(r,fill,stroke,b){c.beginPath();c.arc(0,0,span*r,0,Math.PI*2);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.lineWidth=b;c.strokeStyle=stroke;c.stroke()}}
 ring(.567,'#161b20','#606973',2);ring(.548,'#272e35','#0d131b',6)
 c.setLineDash([span*.11,span*.029]);ring(.526,null,'#ebbb46',4);c.setLineDash([])
 ring(.503,'#363e46','#78818b',2)
 const shade=c.createRadialGradient(0,0,0,0,0,span*.49);shade.addColorStop(0,'#020508');shade.addColorStop(.6,'#05080be6');shade.addColorStop(1,'#03091300')
 ring(.49,shade)
 c.restore()
 const grad=c.createLinearGradient(0,0,w*.72,0);grad.addColorStop(0,'#090d13');grad.addColorStop(.36,'#090d13ec');grad.addColorStop(.72,'#090d1355');grad.addColorStop(1,'#090d1300')
 if(x>w*.6){c.fillStyle=grad;c.fillRect(0,0,w,h)}
 const fade=c.createLinearGradient(0,y,0,y+span*.28);fade.addColorStop(0,'#080d1400');fade.addColorStop(1,'#090e14')
 c.fillStyle=fade;c.fillRect(0,y,w,h-y)
}
