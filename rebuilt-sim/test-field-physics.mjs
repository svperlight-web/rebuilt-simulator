import assert from 'node:assert/strict';
import {createFieldPhysics} from './field-physics.js';
const world=createFieldPhysics(),ball=(x,y,z,vx=0,vy=0,vz=0)=>({x,y,z,vx,vy,vz});
const border=ball(3.8,.075,0,6),ramp=ball(1.3,.075,2.98,0,0,3),fall=ball(-2,1.5,0),hub=ball(0,2.2,3.645,0,-3);
const held={held:true},rack={...ball(3.1,.8,8.42),racked:true};
const s={x:0,z:-5,balls:[border,ramp,fall,hub,held,rack]};
let maxRamp=0, rimCross=false, bounced=false;
for(let i=0;i<175;i++){
 world.step(s);
 if(hub.physicsFromY>1.83&&hub.y<=1.83){rimCross=true;hub.transit={};}
 maxRamp=Math.max(maxRamp,ramp.y);bounced||=border.vx<0;
}
assert(bounced&&border.x<4.1);
assert(maxRamp>.19,'bump elevates the moving ball');
assert(Math.abs(fall.y-.075)<.004,'gravity and carpet settle');
assert(rimCross,'base allows descent through external hub scoring threshold');
assert.equal(rack.y,.8);assert.equal(held.x,undefined);
fall.held=true;world.step(s);Object.assign(fall,ball(-2,1,.1,1,2),{held:false});world.step(s);
assert(fall.x>-2&&fall.y>1,'reacquired ball honors externally supplied release');
const shove=ball(0,.075,-4.35);s.balls.push(shove);
for(let i=0;i<35;i++){s.z+=.02;world.step(s);}
assert(shove.z>-4.31,'kinematic chassis pushes a loose ball');
world.free();world.free();
console.log('Field gravity, carpet, wall, bump, hub crossing, held/rack/release and chassis contact passed.');
