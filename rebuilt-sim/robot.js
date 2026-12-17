
import * as T from './three.module.js';
import {GLTFLoader} from './GLTFLoader.js';
import {MeshoptDecoder} from './meshopt_decoder.module.js';
import {fabricHeight} from './hopper-net.js?v=4';
import {hopperNetRails,hopperNetPose,hopperNetSag} from './rails.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const sanitize = T.PropertyBinding.sanitizeNodeName;
const initial = new T.Quaternion();
const yaw = new T.Quaternion();
const up = new T.Vector3(0,1,0);
const shaftRotation = new T.Quaternion();
function spinAxis(sampler) {
    const a=new T.Quaternion(),b=new T.Quaternion();
    const end=sampler.parameterPositions.at(-1);
    for(let t=0;t+.032<end;t+=.032){
        a.fromArray(sampler.evaluate(t));
        b.fromArray(sampler.evaluate(t+.032));
        a.invert().multiply(b).normalize();
        if(a.w<0)a.set(-a.x,-a.y,-a.z,-a.w);
        const axis=new T.Vector3(a.x,a.y,a.z);
        if(axis.lengthSq()>.001)return axis.normalize();
    }
    return new T.Vector3(0,1,0);
}

function classify(name, row) {
    const lower=name.toLowerCase();
    const label=Object.entries(row.joints).find(([key])=>sanitize(key)===name)?.[1];
    if(label)return label;
    if (/hopper|net|blanket|slide/.test(lower) && !/roller/.test(lower)) return 'hopper';
    if (/carriage|intake|kicker swing|kicker bar/.test(lower)&&!/roller|wheel/.test(lower)) return 'deploy';
    if (/flywheel|dye.rotor|indexer|wheel.stackup|feeder|roller|transfer.kicker/.test(lower)) return 'spin';
    if (/turret/.test(lower) && !/hood/.test(lower)) return 'aim';
    if (/hood/.test(lower)) return 'hood';
    return 'demo';
}
function remove620LooseFasteners(wrapper) {
    const point=new T.Vector3();
    let removed=0;
    wrapper.updateMatrixWorld(true);

    wrapper.traverse(node=>{
        if(!node.isMesh||node.material.name!=='Custom | CAD finish (0.565, 0.565, 0.565)')return;
        const {geometry}=node;
        const {position}=geometry.attributes;
        if(!geometry.index)return;
        const loose=new Uint8Array(position.count);
        for(let i=0;i<position.count;i++){
            point.fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld);
            // Four disconnected hardware pairs on the static chassis, ahead of the bumper.
            const z=Math.abs(point.z);
            if(point.x>.404&&point.x<.434&&point.y>.041&&point.y<.070&&
                ((z>.315&&z<.325)||(z>.347&&z<.357)))loose[i]=1;
        }
        const kept=[];
        for(let i=0;i<geometry.index.count;i+=3){
            const a=geometry.index.getX(i),b=geometry.index.getX(i+1),c=geometry.index.getX(i+2);
            if(!(loose[a]&&loose[b]&&loose[c]))kept.push(a,b,c);
        }
        removed+=(geometry.index.count-kept.length)/3;
        if(kept.length!==geometry.index.count)geometry.setIndex(kept);
    });
    return removed;
}

let wovenFabric;
async function buildHopperNet(wrapper,id,tracks){
    const anchors=hopperNetRails[id];
    if(!anchors)return null;
    wovenFabric??=loader.loadAsync('./hopper-fabric.glb').then(({scene})=>{
        const mesh=scene.getObjectByProperty('isMesh',true);
        return mesh.geometry;
    });
    const geometry=(await wovenFabric).clone();
    wrapper.traverse(mesh=>{
        if(!mesh.isMesh)return;
        for(let node=mesh;node&&node!==wrapper;node=node.parent){
            if(/hopper[_ .-]*(?:net|blanket)|match[_ .-]*hopper[_ .-]*net/i.test(node.name)){
                mesh.visible=false;
                break;
            }
        }
    });
    const [back,,closedX,closedY,,,width]=anchors;
    // Follow the authored CAD rail directly, including rotation on Asura.
    const rail = tracks.find(t=>t.prop==='position' && !/vertical|rear|swing/i.test(t.node.name))?.node;
    const lift = id==='1678'?tracks.find(t=>/Vertical_hopper/i.test(t.node.name)).node:null;
    const rearPin=new T.Vector3(back,anchors[1],0);
    if(lift)lift.worldToLocal(wrapper.localToWorld(rearPin));
    const pin=new T.Vector3(closedX,closedY,0),current=pin.clone();
    if(rail)rail.worldToLocal(wrapper.localToWorld(pin));
    const positions=geometry.getAttribute('position').setUsage(T.DynamicDrawUsage);
    geometry.getAttribute('normal').setUsage(T.DynamicDrawUsage);
    const coordinates=geometry.getAttribute('uv');
    const source=positions.array.slice();
    const samples=new Map(),pointSamples=[];
    for(let i=0;i<positions.count;i++){
        const u=coordinates.getX(i),v=coordinates.getY(i);
        const key=u+':'+v;
        if(!samples.has(key))samples.set(key,{u,v});
        pointSamples.push(samples.get(key));
    }
    const material=new T.MeshStandardMaterial({
        color:id==='9072'?0x26282a:id==='1114'?0xa72e3b:id==='6800'?0x131719:0x313a47,
        roughness:.84,metalness:0
    });
    const net=new T.Mesh(geometry,material);
    net.name='Blender woven hopper fabric';
    net.frustumCulled=false;
    wrapper.add(net);
    let lastPose=-1,lastRevision=-1,lastFabric;
    return (pose,fabric)=>{
        const revision=fabric?.revision??0;
        if(Math.abs(pose-lastPose)<.001&&revision===lastRevision&&fabric===lastFabric)return;
        lastPose=pose;lastRevision=revision;lastFabric=fabric;
        let {front,frontY,backY}=hopperNetPose(id,pose);
        if(rail){
            wrapper.worldToLocal(rail.localToWorld(current.copy(pin)));
            front=current.x;
            frontY=current.y;
            if(lift)backY=wrapper.worldToLocal(lift.localToWorld(current.copy(rearPin))).y;
        }
        for(const sample of samples.values()){
            const {u,v}=sample;
            // Coordinates travel between the embedded rail loops. Retain the
            // authored strand diameter and crossing relief at every pose.
            sample.dx=T.MathUtils.lerp(back,front,u)-u*.60;
            sample.dy=T.MathUtils.lerp(backY,frontY,u)+fabricHeight(fabric,u,v)-hopperNetSag(u,v,pose,id);
            sample.dz=(v-.5)*(width*2-.66);
        }
        for(let i=0;i<pointSamples.length;i++){
            const {dx,dy,dz}=pointSamples[i];
            const k=i*3;
            positions.setXYZ(i,source[k]+dx,source[k+1]+dy,source[k+2]+dz);
        }
        positions.needsUpdate=true;
        geometry.computeVertexNormals();
    };
}

// Opaque CAD instances can share a draw call when they move with the same
// rigid ancestor. Keep moving pivots, transparent parts, and unique meshes.
function batchRepeatedHardware(wrapper,tracks) {
    const animated=new Set(tracks.map(t=>t.node));
    const batches=new Map(),inverse=new T.Matrix4(),matrix=new T.Matrix4();
    wrapper.updateMatrixWorld(true);
    wrapper.traverse(mesh=>{
        if(!mesh.isMesh||mesh.isSkinnedMesh||mesh.isInstancedMesh||mesh.children.length||animated.has(mesh)||
            !mesh.visible||mesh.morphTargetInfluences||Array.isArray(mesh.material)||mesh.material.transparent||
            mesh.material.alphaTest>0||mesh.renderOrder!==0)return;
        let anchor=wrapper;
        for(let p=mesh.parent;p&&p!==wrapper;p=p.parent){
            if(!p.visible)return;
            if(anchor===wrapper&&animated.has(p))anchor=p;
        }
        const key=[anchor.id,mesh.geometry.id,mesh.material.id,mesh.castShadow,mesh.receiveShadow].join('|');
        let group=batches.get(key);
        if(!group){group={anchor,meshes:[]};batches.set(key,group);}
        group.meshes.push(mesh);
    });
    let saved=0;
    for(const {anchor,meshes} of batches.values()){
        if(meshes.length<4)continue;
        inverse.copy(anchor.matrixWorld).invert();
        const usable=meshes.filter(m=>matrix.multiplyMatrices(inverse,m.matrixWorld).determinant()>0);
        if(usable.length<4)continue;
        const first=usable[0],batch=new T.InstancedMesh(first.geometry,first.material,usable.length);
        batch.name='Repeated CAD hardware';
        batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;
        usable.forEach((m,i)=>{
            batch.setMatrixAt(i,matrix.multiplyMatrices(inverse,m.matrixWorld));
            m.removeFromParent();
        });
        batch.computeBoundingSphere();anchor.add(batch);
        saved+=usable.length-1;
    }
    return saved;
}


// Separate complete CAD islands without cutting any triangles or copying 
// unrelated hardware into a moving group. Coordinates are in the stowed pose.
function splitParts(mesh,anchor,include){
    const g=mesh.geometry, pos=g.attributes.position, idx=g.index.array;
    const parent=Array.from({length:pos.count},(_,i)=>i);
    function find(i){while(parent[i]!==i)i=parent[i];return i}
    const merge=(a,b)=>parent[find(a)]=find(b);
    for(let i=0;i<idx.length;i+=3){
        merge(idx[i],idx[i+1]);merge(idx[i],idx[i+2]);
    }
    const boxes=new Map(),pt=new T.Vector3();
    for(let i=0;i<pos.count;i++){
        const key=find(i);
        if(!boxes.has(key))boxes.set(key,new T.Box3());
        boxes.get(key).expandByPoint(pt.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld));
    }
    const selected=new Set();
    for(const [k,b] of boxes)if(include(b.getCenter(new T.Vector3()),b.getSize(new T.Vector3())))selected.add(k);
    const keep=[],move=[];
    for(const i of idx)(selected.has(find(i))?move:keep).push(i);
    if(!move.length)return 0;
    function subset(indices){
        const ids=[...new Set(indices)],map=new Map(ids.map((v,i)=>[v,i]));
        const geometry=new T.BufferGeometry();
        for(const [key,a] of Object.entries(g.attributes)){
            const attr=new T.BufferAttribute(new a.array.constructor(ids.length*a.itemSize),a.itemSize,a.normalized);
            ids.forEach((v,i)=>{for(let k=0;k<a.itemSize;k++)attr.setComponent(i,k,a.getComponent(v,k));});
            geometry.setAttribute(key,attr);
        }
        geometry.setIndex(indices.map(i=>map.get(i)));
        return geometry;
    }
    // Bake the local conversion so non-uniform quantization scales do not shear.
    const part=new T.Mesh(subset(move),mesh.material);
    part.name=mesh.name+'_attached';
    part.castShadow=mesh.castShadow;part.receiveShadow=mesh.receiveShadow;
    part.matrix.multiplyMatrices(anchor.matrixWorld.clone().invert(),mesh.matrixWorld);
    part.matrixAutoUpdate=false;
    anchor.add(part);
    if(keep.length)mesh.geometry=subset(keep);
    else mesh.removeFromParent();
    return move.length/3;
}
function repairMechanisms(id,wrapper,tracks){
    wrapper.updateMatrixWorld(true);
    const track=re=>tracks.find(t=>re.test(t.node.name));
    function shaft(intake,x,y,label){
        const pivot=new T.Group();
        pivot.name=id+'_intake_'+label;
        wrapper.add(pivot);
        pivot.position.set(x,y,0);
        pivot.updateMatrixWorld(true);
        tracks.push({node:pivot,axis:new T.Vector3(0,0,1),mode:'spin',prop:'quaternion',atStart:pivot.quaternion.toArray()});
        return pivot;
    }
    if(id==='1425'){
        const intake=track(/Intake_linkage/).node;
        for(const [x,y,label,radius] of [[.1077,.5244,'front',.052],[.0981,.4002,'rear',.027]]){
            const pivot=shaft(intake,x,y,label);
            splitParts(intake.getObjectByName('mesh_1_2'),pivot,(c,s)=>
                Math.hypot(c.x-x,c.y-y)+.5*Math.max(s.x,s.y)<radius+.002);
            if(!pivot.children.length)throw Error('Missing Relic rollers');
            intake.attach(pivot);
        }
    }
    if(id==='4915'){
        const intake=track(/Intake$/).node;
        for(const [re,label,count] of [[/Thrifty_Squish_Wheel/,'lower',15],[/Flex_Wheel/,'upper',11]]){
            const wheels=[];
            intake.traverse(n=>{if(re.test(n.name))wheels.push(n)});
            if(wheels.length!==count)throw Error('Unexpected Artemis wheel count');
            const c=wheels[0].getWorldPosition(new T.Vector3());
            const pivot=shaft(intake,c.x,c.y,label);
            for(const wheel of wheels)pivot.attach(wheel);
            intake.attach(pivot);
        }
    }
    if(id==='1706'){
        const intake=track(/Intake/).node,slide=track(/Hopper_slide/).node;
        const plate=intake.getObjectByName('mesh_2_1');
        const moved=splitParts(plate,slide,(c,s)=>c.y>.517&&c.y<.520&&c.x>.24&&Math.abs(c.z)>.29&&s.y<.003);
        if(!moved)throw Error('Missing Mirage corner plates');
    }
    if(id==='7769'){
        const slide=track(/Sliding_intake/).node;
        const roller=new T.Group();
        roller.name='7769_intake_roller';
        wrapper.add(roller);
        roller.position.set(.2768,.2232,0);
        roller.updateMatrixWorld(true);
        // Match both roller skins and the through-shaft by concentric bounds.
        for(const name of ['mesh_2_3','mesh_2_6']){
            const part=slide.getObjectByName(name);
            splitParts(part,roller,(c,s)=>Math.hypot(c.x-.2768,c.y-.2232)<.003&&s.z>.5&&s.x<.082&&s.y<.082);
        }
        if(roller.children.length!==2)throw Error('Missing CHUNK roller');
        slide.attach(roller);
        tracks.push({node:roller,axis:new T.Vector3(0,0,1),mode:'spin',prop:'quaternion',atStart:roller.quaternion.toArray()});
    }
}

// Photo-based inspection option. The export has side glazing, but lacks
// the forward sheet visible in the deployed competition photos.
function artemisExtension(wrapper,tracks){
    const source=wrapper.getObjectByName('mesh_165_2');
    const mat=source.material.clone();
    mat.side=T.DoubleSide;
    mat.opacity=.45;
    mat.metalness=0;
    mat.roughness=.36;
    const g=new T.BufferGeometry();
    const points=new T.BufferAttribute(new Float32Array(24),3).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position',points);
    g.setIndex([0,1,2,2,1,3, 4,5,0,0,5,1, 2,3,6,6,3,7]);
    const mesh=new T.Mesh(g,mat);
    mesh.name='4915 estimated hopper extension';
    mesh.frustumCulled=false;
    wrapper.add(mesh);
    const upper=tracks.find(t=>t.node.name==='4915_intake_upper').node;
    const lower=tracks.find(t=>t.node.name==='4915_intake_lower').node;
    const a=new T.Vector3(),b=new T.Vector3();
    return {mesh,update(){
        wrapper.worldToLocal(upper.getWorldPosition(a));
        wrapper.worldToLocal(lower.getWorldPosition(b));
        const x=Math.max(.315,a.x+.035,b.x+.031);
        const low=Math.max(.205,a.y+.046,b.y+.033),high=Math.max(.516,low+.004);
        for(let i=0;i<2;i++){
            const z=i?.348:-.348;
            points.setXYZ(i*2,x,low,z);
            points.setXYZ(i*2+1,x,high,z);
            points.setXYZ(i*2+4,.295,.237,z);
            points.setXYZ(i*2+5,.295,.516,z);
        }
        points.needsUpdate=true;
        g.computeVertexNormals();
    }};
}

export async function loadRobot(row) {
    const {scene,animations}=await loader.loadAsync('./'+row.id+'.glb?v=3');
    const nodes=new Map(),bumperCloth=new Set(),bumperNumbers=new Set();
    scene.traverse(n=>{
        nodes.set(n.name,n);
        if(!n.isMesh)return;
        const mats=Array.isArray(n.material)?n.material:[n.material];
        if(row.id==='6800')for(const m of mats){
            if(m.name==='Bumper Cloth')bumperCloth.add(m);
            if(m.name==='Bumper Numbers')bumperNumbers.add(m);
            // Matte black structure, near-black rollers, and Valor gold trim.
            // Leave the CAD fasteners and electronics on their original finishes.
            if(m.name==='CAD Finish 01')m.color.set('#343638');
            if(m.name==='CAD Finish 02')m.color.set('#26282a');
            if(m.name==='CAD Finish 17')m.color.set('#444647');
            if(m.name==='CAD Finish 20')m.color.set('#373a3c');
            if(m.name==='CAD Finish 24')m.color.set('#202223');
            if(m.name==='CAD Finish 04')m.color.set('#dfad38');
        }
        n.castShadow=mats.some(m=>!m.transparent);n.receiveShadow=true;
        for(const m of mats)if(m.transparent){
            m.depthWrite=false;
            if(row.id==='1114'||row.id==='9072'){
                m.side=T.DoubleSide;
                m.opacity=Math.max(m.opacity,.36);
                m.metalness=0;
                m.roughness=.44;
            }
            m.polygonOffset=true;
            m.polygonOffsetFactor=-1;
            m.polygonOffsetUnits=-1;
        }
    });
    const wrapper=new T.Group();
    wrapper.add(scene);
    // Blender's Z-up is rotated into glTF Y-up. Remove the showroom placement.
    scene.position.set(-row.origin[0],-row.origin[2],row.origin[1]);
    const trimmedTriangles=row.id==='620'?remove620LooseFasteners(wrapper):0;
    const tracks=[];
    const used=new Set();
    for(const clip of animations)for(const track of clip.tracks) {
        const dot=track.name.lastIndexOf('.');
        const node=nodes.get(track.name.slice(0,dot));
        const prop=track.name.slice(dot+1);
        if(!node||used.has(track.name)||!['position','quaternion','scale','morphTargetInfluences'].includes(prop))continue;
        used.add(track.name);
        const mode=(row.id==='9072'&&/intake_ground_wheel/i.test(node.name))||
            (row.id==='581'&&/roller_floor/i.test(node.name))?'deploy':prop==='morphTargetInfluences'?'hopper':classify(node.name,row);
        if(mode==='demo')continue;
        const sampler=track.createInterpolant();
        const atStart=Array.from(sampler.evaluate(0));
        tracks.push({node,prop,sampler,mode,atStart,axis:mode==='spin'&&prop==='quaternion'?spinAxis(sampler):null});
    }
    if(row.id==='581'){
        // This CAD child is a full-width cylinder. The other long intake meshes
        // contain carriage hardware and must follow only the deployment track.
        const roller=nodes.get(sanitize('581 | Intake CAD.004'));
        if(roller)tracks.push({node:roller,axis:new T.Vector3(0,0,-1),prop:'quaternion',
            mode:'spin',atStart:roller.quaternion.toArray()});
    }
    if(row.id==='5000'){
        // The export places the complete feeder frame beneath the rotor.
        // Keep the feeder still and move only the central drive with its pin.
        const drive=tracks.find(t=>/Dye_rotor/i.test(t.node.name));
        const pivot=drive.node;
        const rotating=[];
        pivot.traverse(o=>{
            if(/^(Turning_stuff|84T_Plate_Bearing_Hole|WCP-0216|90337A443|Nylock)/.test(o.name))
                rotating.push(o);
        });
        if(rotating.length!==12)throw Error('Unexpected rotor hierarchy');
        wrapper.updateMatrixWorld(true);
        for(const child of [...pivot.children])wrapper.attach(child);
        pivot.position.x=0;
        pivot.position.z=0;
        pivot.updateMatrixWorld(true);
        for(const child of rotating)pivot.attach(child);
    }
    wrapper.updateMatrixWorld(true);
    // Restore the four flat cloth surfaces over broken numeral cutouts.
    // Use the CAD cover's measured straight section between the bevels.
    if(row.id==='9072'){
        wrapper.updateMatrixWorld(true);
        let cover;
        wrapper.traverse(m=>{if(m.isMesh&&m.material.name==='9072 | Competition red fabric')cover=m;});
        const bounds=new T.Box3().setFromObject(cover,true);
        const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
        const cloth=cover.material.clone();
        cloth.side=T.DoubleSide;
        const vertices=[],indices=[];
        for(const axis of ['x','z'])for(const sign of [-1,1]){
            const across=axis==='x'?'z':'x';
            const start=vertices.length/3;
            for(const u of [-1,1])for(const v of [-1,1]){
                const point=center.clone();
                point[axis]+=sign*(size[axis]/2+.0001);
                point[across]+=u*(size[across]/2-.0006);
                point.y+=v*(size.y/2-.01905);
                vertices.push(...point.toArray());
            }
            const outward=(axis==='x')===(sign>0);
            for(const i of outward?[0,1,2,2,1,3]:[2,1,0,3,1,2])indices.push(start+i);
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
        g.setIndex(indices);
        g.computeVertexNormals();
        const skin=new T.Mesh(g,cloth);
        skin.name='9072 bumper cloth repair';
        wrapper.add(skin);
    }
    repairMechanisms(row.id,wrapper,tracks);
    const extension=row.id==='4915'?artemisExtension(wrapper,tracks):null;
    const shield=row.id==='1425'?nodes.get(sanitize('1425 | Intake shield')):null;
    const fabric=await buildHopperNet(wrapper,row.id,tracks);
    const batchedDraws=batchRepeatedHardware(wrapper,tracks);
    const turretTracks=tracks.filter(t=>t.mode==='aim'&&t.prop==='quaternion')
        .map(track=>({track,pivot:wrapper.worldToLocal(track.node.getWorldPosition(new T.Vector3()))}))
        .sort((a,b)=>a.pivot.z-b.pivot.z);
    const turretPivots=turretTracks.map(({track,pivot},lane)=>{
        track.lane=lane;
        return pivot;
    });
    // Use the rig's adjustable hood as the moving reference for its
    // throat and outlet. The measured landmarks are in the full-spin pose.
    const hood=turretPivots.length>0&&row.id!=='1690'&&row.id!=='5000'?null:
        tracks.find(track=>track.mode==='hood'&&track.prop==='quaternion'&&
        /hood/i.test(track.node.name)&&!/pinion|left|right/i.test(track.node.name));
    const hoodOrigin=hood?wrapper.worldToLocal(hood.node.getWorldPosition(new T.Vector3())):null;
    const hoodParent=hood?.node.parent.getWorldQuaternion(new T.Quaternion());
    const hoodParentInverse=hoodParent?.clone().invert();
    const hoodDuration=row.id==='6800'?1.8:row.id==='1690'?71/30:74/30;
    const hoodReference=hood?new T.Quaternion().fromArray(hood.sampler.evaluate(hoodDuration)).invert():null;
    const hoodDelta=new T.Quaternion();
    // Complete the last 5 authored lift frames without rescaling earlier keys.
    const active=(row.id==='1678'?59:row.deploy-1)/30;
    let alliance=null;
    return {wrapper,tracks,row,extension,deploySeconds:active,trimmedTriangles,batchedDraws,turretPivots,hoodOrigin,
        setAlliance(next){
            if(!bumperCloth.size||alliance===next)return;
            alliance=next;
            for(const cloth of bumperCloth)cloth.color.set(next===0?'#18191b':next<0?'#3a4970':'#a62035');
            for(const numeral of bumperNumbers)numeral.color.set(next===0?'#e3b445':'#f1f1ee');
        },
        hoodRotation(spin){
            if(!hood)return null;
            return hoodDelta.fromArray(hood.sampler.evaluate(Math.min(hoodDuration,(row.id==='6800'?1.8:74/30)*spin)))
                .multiply(hoodReference).premultiply(hoodParent)
                .multiply(hoodParentInverse);
        },
        apply({deploy,secondaryDeploy,hopper,netFabric,aim,aims,spin,hoodSpin=spin,clock}) {
        for(const t of tracks){
            let sample=0;
            switch(t.mode){
                case 'deploy':
                    if(row.id==='5000'&&/small/i.test(t.node.name))sample=72/30*secondaryDeploy;
                    else sample=active*deploy;
                    break;
                case 'hopper': sample=active*(row.id==='6800'?deploy:Math.max(hopper,deploy));break;
                case 'spin': break;
                case 'hood': sample=Math.min(hoodDuration,(row.id==='6800'?1.8:74/30)*hoodSpin);break;
            }
            const values=t.sampler?.evaluate(sample);
            if(t.mode==='deploy'&&t.prop==='quaternion'&&(row.id==='1425'||row.id==='4915')){
                // Correct the endpoint of the existing hinge using the pickup height.
                // Unwrap the Z rotation across equivalent quaternion signs.
                const angle=2*Math.atan2(values[2],values[3]);
                const signed=Math.atan2(Math.sin(angle),Math.cos(angle));
                const gain=row.id==='1425'?139/95:141/91;
                // The shield shares the hinge but must stay above the pickup.
                if(shield){
                    const relative=signed*(100/95-gain);
                    shield.quaternion.set(0,0,Math.sin(relative/2),Math.cos(relative/2));
                }
                t.node.quaternion.set(0,0,Math.sin(signed*gain/2),Math.cos(signed*gain/2));
            }else if(t.prop==='morphTargetInfluences'){
                for(let i=0;i<values.length;i++)t.node.morphTargetInfluences[i]=values[i];
            }else if(t.axis){
                shaftRotation.setFromAxisAngle(t.axis,clock[t.node.name]||0);
                t.node.quaternion.fromArray(t.atStart).multiply(shaftRotation);
            }else if(t.prop==='quaternion'&&t.mode==='aim'){
                initial.fromArray(t.atStart);
                yaw.setFromAxisAngle(up,aims?.[t.lane]??aim);
                t.node.quaternion.copy(yaw).multiply(initial);
            }else t.node[t.prop].fromArray(values);
        }
        extension?.update();
        fabric?.(deploy,netFabric);
    }};
}

export function disposeRobot(robot) {
    const geometries=new Set(),materials=new Set(),textures=new Set();
    robot.wrapper.traverse(o=>{
        if(!o.isMesh)return;
        geometries.add(o.geometry);
        if(o.isInstancedMesh)o.dispose();
        for(const mat of Array.isArray(o.material)?o.material:[o.material]){
            materials.add(mat);
            for(const v of Object.values(mat))if(v?.isTexture)textures.add(v);
        }
    });
    for(const x of textures)x.dispose();
    for(const x of materials)x.dispose();
    for(const x of geometries)x.dispose();
}

