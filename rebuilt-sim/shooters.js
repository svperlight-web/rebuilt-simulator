import {cadFeederContacts} from './cad-feeder-contacts.js?v=cad1'
// Muzzle coordinates are in robot-local glTF axes. Rates are aggregate
// release targets across the whole mechanism.
const profiles={
    '581':  ['Drum',           14, .42, -.260,.559,-.010,    [-.16,0,.16]],
    '1114': ['Wide drum',      21, .44, -.194,.746,-.0059,   [-.154,0,.154]],
    '1425': ['Drum',           12, .45, -.204,.559,-.010,    [-.14,.14]],
    '1678': ['Wide dumper',    26, .44, -.361,.613,.00672,   [-.2016,0,.2016]],
    '1690': ['Single turret',  13, .79, -.008,.632,-.130, [0]],
    '1706': ['Twin turrets',   12, .75, -.235,.519,-.040,    [-.224,.220]],
    '4915': ['Single turret',   6, .78, -.135,.579,.041, [0]],
    '5000': ['Single turret',   6, .79,  .064,.577,-.008,   [0]],
    '6328': ['Wide drum',      24, .47, -.235,.572,.00078,   [-.1794,0,.1794]],
    '6800': ['Wide roller',           14, .56, -.342,.595,0, [-.225,-.075,.075,.225]],
    '7769': ['Wide dumper',    20, .43, -.194,.553,0,       [-.1155,.1155]],
    '9072': ['Twin turrets',   10, .78, -.211,.48, 0,   [-.19,.19]],
};
// Positive angles rotate the hood down around the CAD flywheel axis.
export const downpourLaunchReference=20*Math.PI/180;
export function downpourHoodAngle(spin){
    const u=Math.max(0,Math.min(1,spin));
    return (34-42*(u*u*(3-2*u)))*Math.PI/180;
}
export function downpourShotVariation(index,lane){
    // Repeatable, bounded variation. The feeder sometimes has to pick
    // up a gap in the stream instead of ejecting on a metronome.
    let n=(Math.imul(index+1,0x45d9f3b)^Math.imul(lane+1,0x119de1f3))>>>0;
    const random=()=>{
        n^=n<<13;n^=n>>>17;n^=n<<5;
        return (n>>>0)/4294967296;
    };
    return {
        timing:.78+.44*random()+(index%7===5?.30:0),
        lateral:(random()-.5)*.12,
        height:(random()-.5)*.09,
        flight:(random()-.5)*.071,
    };
}
const exitForward={'1114':[1,0,0],'1690':[.91,0,.415],'1706':[-.89,0,-.46],'4915':[0,0,-1],'5000':[1,0,0]};
const references={
    '581': ['Tuning estimate','https://www.chiefdelphi.com/t/team-581-blazing-bulldogs-2026-robot-reveal/516104/35'],
    '1114': ['Tuning estimate','https://www.youtube.com/watch?v=rNwCYy1jqj4'],
    '1425': ['Tuning estimate','https://www.youtube.com/watch?v=K3Ftdmvmw1E'],
    '1678': ['Tuning estimate','https://www.youtube.com/watch?v=QzzE6LV6Vsk'],
    '1690': ['Community reveal count, not independently verified','https://www.chiefdelphi.com/t/orbit-1690-2026-robot-reveal-kepler/515277/19'],
    '1706': ['Tuning estimate','https://www.youtube.com/watch?v=O2KMy1tlU9M'],
    '4915': ['Tuning estimate','https://www.youtube.com/watch?v=c2czZJM7ifA'],
    '5000': ['6 BPS tuning within the team’s early 4–8 BPS tests','https://www.chiefdelphi.com/t/frc-5000-hammerheads-2026-build-thread-open-alliance/507502/296'],
    '6328': ['Full-width tuning estimate; earlier double-wide rate not comparable','https://www.chiefdelphi.com/t/frc-6328-mechanical-advantage-2026-build-thread/509595/926'],
    '6800': ['14 BPS indexer design target, not a measured match rate','https://www.chiefdelphi.com/uploads/short-url/aiIYU0Pv6kleLK5yW5mDDAaE2n9.pdf#page=13'],
    '7769': ['Tuning estimate','https://www.chiefdelphi.com/t/frc-7769-cad-tech-slides-chunk/521008'],
    '9072': ['Team-reported 10 BPS combined across both turrets','https://www.chiefdelphi.com/t/team-9072-tigerbots-2026-cad-and-code-release/521421'],
};
export function shooterProfile(id){
    const [type,bps,flight,x,y,z,lanes]=profiles[id];
    const [bpsSource,bpsReference]=references[id];
    return {type,bps,flight,forward:exitForward[id]??[-1,0,0],bpsSource,bpsReference,
        muzzles:cadFeederContacts[id].map(([path])=>path.at(-1)),contacts:cadFeederContacts[id]};
}

// The route and throat clearances are baked from the rendered CAD, not the
// previous nominal landmarks. Each entry is in robot local model coordinates.
export function fuelChannel(id,muzzle){
    return cadFeederContacts[id].reduce((best,c)=>{
        const delta=v=>v[0].at(-1).reduce((sum,k,i)=>sum+(k-muzzle[i])**2,0)
        return delta(c)<delta(best)?c:best
    })[0];
}

// Keep aiming attached to the actual CAD exit. Fixed launchers point with
// the chassis; turret yaw is measured about each individual CAD pivot.
const fallbackPivots={
    '1690':[[-.134425,0,-.187200]],
    '1706':[[-.160045,.317506,-.224114],[-.163282,.317506,.220263]],
    '4915':[[-.134718,.404161,.146974]],
    '5000':[[-.002455,.406564,0]],
    '9072':[[-.107950,.318150,-.190500],[-.107950,.318150,.190500]],
};
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const bounded=(a,limit)=>Math.max(-limit,Math.min(limit,a))
function point({x=0,z=0,yaw=0},[px,py,pz]){
    const sin=Math.sin(yaw),cos=Math.cos(yaw)
    return {x:x+px*sin+pz*cos,y:py,z:z-px*cos+pz*sin}
}
function rotate([x,y,z],[px,,pz],angle){
    const sin=Math.sin(angle),cos=Math.cos(angle)
    return [px+(x-px)*cos-(z-pz)*sin,y,pz+(x-px)*sin+(z-pz)*cos]
}
function heading([fx,,fz]){return Math.atan2(fz,fx)}
function headingFor(s,origin,muzzle,forward,targetZ){
    const pivot=point(s,origin),dx=-pivot.x,dz=targetZ-pivot.z
    const [x,,z]=muzzle, [px,,pz]=origin
    const a=heading(forward),offset=(z-pz)*Math.cos(a)-(x-px)*Math.sin(a)
    return Math.atan2(dx,-dz)-a-Math.asin(bounded(offset/Math.max(.001,Math.hypot(dx,dz)),.99))
}
export function createShooterAim(id,pivots){
    const profile=shooterProfile(id)
    const actual=fallbackPivots[id]??[]
    const mount=pivots?.length===actual.length?pivots:actual
    const center=profile.muzzles[0].map((_,axis)=>profile.muzzles.reduce((sum,m)=>sum+m[axis],0)/profile.muzzles.length)
    return {profile,mount,center,angles:mount.map(()=>0),error:0}
}
export function updateShooterAim(s,input,dt,hub){
    const aim=s.shooterAim
    if(!aim)return input.turn
    const goalZ=(input.alliance??1)*hub
    if(aim.mount.length){
        aim.error=0
        aim.mount.forEach((pivot,lane)=>{
            const target=input.aim?headingFor(s,pivot,aim.profile.muzzles[lane],aim.profile.forward,goalZ)-s.yaw:0
            const error=wrap(target-aim.angles[lane])
            aim.angles[lane]=wrap(aim.angles[lane]+bounded(error,dt*7.2))
            aim.error=Math.max(aim.error,Math.max(0,Math.abs(error)-dt*7.2))
        })
        return input.turn
    }
    const goalYaw=headingFor(s,[0,0,0],aim.center,aim.profile.forward,goalZ)
    aim.error=Math.abs(wrap(goalYaw-s.yaw))
    if(!input.aim||!input.fire||Math.abs(input.turn)>.12)return input.turn
    return bounded(wrap(goalYaw-s.yaw)*3.25-s.w*.15,1)
}
export function aimedMuzzle(aim,lane,pose){
    if(!aim?.mount[lane])return pose
    const [x,y,z]=rotate([pose.x,pose.y,pose.z],aim.mount[lane],aim.angles[lane])
    return {x,y,z}
}
export function launchVector(s,input,lane,muzzle,profile,goal,hub,ratio=1,variation=0,arc=0){
    const x=-muzzle.x,z=(input.alliance??1)*hub-muzzle.z
    const [fx,,fz]=profile.forward
    const yaw=s.yaw+(s.shooterAim?.angles[lane]??0)+heading([fx,0,fz])
    const dx=Math.sin(yaw),dz=-Math.cos(yaw)
    // Set range along the mechanism's axis, never steer the ball sideways.
    const distance=Math.max(.6,input.aim?x*dx+z*dz:Math.hypot(x,z))
    const t=.72+distance*.045+arc
    return {vx:(distance*dx/t-dz*variation)*ratio,vz:(distance*dz/t+dx*variation)*ratio,
        vy:((goal-muzzle.y)/t+4.905*t)*ratio}
}
export function alignedForShot(s,input,lane,hub,muzzle){
    if(!s.shooterAim||!input.aim)return true
    const {profile,mount}=s.shooterAim
    const goalZ=(input.alliance??1)*hub
    const desired=headingFor(s,mount[lane]??[0,0,0],mount.length?profile.muzzles[lane]:s.shooterAim.center,profile.forward,goalZ)
    const error=Math.abs(wrap(desired-s.yaw-(s.shooterAim.angles[lane]??0)))
    const dist=Math.hypot(muzzle.x,goalZ-muzzle.z)
    // Preserve lane spacing for wide dumps by reserving room in the opening.
    return error<Math.min(.09,.125/Math.max(.75,dist))
}

// A physically wide exit can pass several balls at once, but a single
// turret still only passes one. Vary packet size and spacing independently.
export const isWideShooter=profile=>profile.muzzles.length>1&&!profile.type.includes("turret")
export function clusterSize(profile,index){
    const n=profile.muzzles.length
    if(isWideShooter(profile))return index%4===1?Math.max(2,n-1):n
    return n===1?1:[2,2,1,2,2,1,2][index%7]
}
export function shotTexture(index,lane,profile){
    let n=(Math.imul(index+1,0x45d9f3b)^Math.imul(lane+1,0x119de1f3))>>>0
    const random=()=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)/4294967296}
    const wide=profile.muzzles.length>1
    return {speed:1+(random()-.5)*(wide?.027:.019),
        side:(random()-.5)*(wide?.17:.13),
        arc:(random()-.5)*(wide?.056:.034)}
}
