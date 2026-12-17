// Static collision proxies matched to the FE-2026 drive geometry, in metres.
import R from './rapier.js';
await R.init();
const WIDTH=4.1,LENGTH=8.2693,HUB=3.645,GOAL=1.83,RADIUS=.075;
const ROUND=(a)=>Math.round(a*1e9)/1e9;
export function createFieldPhysics(dt=1/120){
 const world=new R.World({x:0,y:-9.81,z:0}),states=new Map();
 let chassis=null,holder=null,freed=false;
 world.timestep=dt;
 const box=(x,y,z,sx,sy,sz,friction=.43)=>world.createCollider(
  R.ColliderDesc.cuboid(sx,sy,sz).setTranslation(x,y,z).setFriction(friction).setRestitution(.42));
 box(0,-.10,0,WIDTH+.2,.10,LENGTH+.2,.48);
 for(const sign of [-1,1]){
  box(sign*(WIDTH+.10),1.1,0,.10,1.1,LENGTH+.2);
  box(0,1.1,sign*(LENGTH+.10),WIDTH+.2,1.1,.10);
  box(sign*.289,1.1,sign*(7.126+LENGTH)/2,.495,1.1,(LENGTH-7.126)/2);
  // Leave a shallow gap under the rim crossing so scoring owns its trigger.
  const baseHeight=GOAL-2*RADIUS;
  box(0,baseHeight/2,sign*HUB,.62,baseHeight/2,.62);
  for(const xSign of [-1,1]){
   box(xSign*2.604,.425,sign*HUB,.153,.425,.585);
   // Closed triangular-prism bump; collision is not built from the render mesh.
   const x0=Math.min(xSign*.62,xSign*2.45),x1=Math.max(xSign*.62,xSign*2.45);
   const z=sign*HUB,v=new Float32Array([x0,0,z-.564,x0,.165,z,x0,0,z+.564,x1,0,z-.564,x1,.165,z,x1,0,z+.564]);
   const hull=R.ColliderDesc.convexHull(v);
   if(hull) world.createCollider(hull.setFriction(.47).setRestitution(.30));
  }
 }
 const usable=b=>!b.held&&!b.racked&&!b.transit&&[b.x,b.y,b.z].every(Number.isFinite);
 const collider=()=>R.ColliderDesc.ball(RADIUS).setMass(.215).setFriction(.44).setRestitution(.39);
 function discard(ball,record){world.removeRigidBody(record.body);states.delete(ball);}
 return {
  step(s,delta=dt){
   if(freed||!Number.isFinite(delta)||delta<=0)return;
   world.timestep=delta;
   if(!chassis||holder!==s){
    if(chassis)world.removeRigidBody(chassis);
    holder=s;
    chassis=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(s.x,.26,s.z));
    world.createCollider(R.ColliderDesc.cylinder(.225,.46).setFriction(.55).setRestitution(.24),chassis);
   }
   // Same floor profile as the drive surface under the kinematic chassis.
   const ax=Math.abs(s.x),floor=ax<.62||ax>2.45?0:.165*Math.max(0,1-Math.abs(Math.abs(s.z)-HUB)/.564);
   chassis.setNextKinematicTranslation({x:s.x,y:.26+floor,z:s.z});
   const keep=new Set();
   for(const b of s.balls){
    if(!usable(b))continue;
    keep.add(b);b.physicsFromY=b.y;
    const vx=b.vx||0,vy=b.vy||0,vz=b.vz||0;
    let record=states.get(b);
    if(!record){
     const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(b.x,b.y,b.z)
       .setLinvel(vx,vy,vz).setLinearDamping(.115).setAngularDamping(1.4)
       .setSleeping(!b.shot&&b.y<=RADIUS&&!vx&&!vy&&!vz));
     world.createCollider(collider(),body);
     record={body,last:[],ccd:false};states.set(b,record);
    }else{
     const p=record.last;
     if(b.x!==p[0]||b.y!==p[1]||b.z!==p[2])record.body.setTranslation({x:b.x,y:b.y,z:b.z},true);
     if(vx!==p[3]||vy!==p[4]||vz!==p[5])record.body.setLinvel({x:vx,y:vy,z:vz},true);
    }
    const fast=Math.abs(vx)+Math.abs(vy)+Math.abs(vz)>4;
    if(record.ccd!==fast){record.body.enableCcd(fast);record.ccd=fast;}
   }
   for(const [ball,record] of states)if(!keep.has(ball))discard(ball,record);
   world.step();
   for(const [b,record] of states){
    const p=record.body.translation(),v=record.body.linvel();
    b.x=ROUND(p.x);b.y=ROUND(p.y);b.z=ROUND(p.z);
    b.vx=ROUND(v.x);b.vy=ROUND(v.y);b.vz=ROUND(v.z);
    record.last=[b.x,b.y,b.z,b.vx,b.vy,b.vz];
   }
  },
  free(){if(!freed){states.clear();world.free();freed=true;}}
 };
}
