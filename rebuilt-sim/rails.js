const lerp=(a,b,t)=>a+(b-a)*t;
export const hopperNetRails={
    '581':  [.320,.558,.338,.549,.643,.528,.339,.576],
    '1114': [-.027,.707,.155,.752,.449,.707,.370],
    '1678': [.227,.559,.235,.558,.538,.554,.335,.698],
    '1690': [.297,.548,.309,.548,.621,.482,.352,.552],
    '1706': [-.009,.519,.321,.517,.625,.517,.371],
    '6328': [.015,.555,.352,.510,.660,.510,.333],
    '6800': [-.070,.533,.3975,.518,.6325,.518,.337],
    '7769': [-.020,.552,.322,.543,.624,.494,.349],
    '9072': [.103,.471,.249,.637,.546,.517,.366]
};
// Front rail x/height and back rail height from the original animated CAD
// at quarter, half and three-quarter deployment.
const intermediateRails={
    '581':  [[.338,.549,.558],[.384,.553,.569],[.643,.528,.576]],
    '1114': [[.155,.752,.707],[.226,.741,.707],[.449,.707,.707]],
    '1678': [[.235,.558,.559],[.312,.554,.579],[.536,.554,.580]],
    '1690': [[.309,.548,.548],[.421,.526,.552],[.618,.482,.552]],
    '1706': [[.321,.517,.519],[.358,.517,.519],[.625,.517,.519]],
    '6328': [[.352,.510,.555],[.476,.510,.555],[.660,.510,.555]],
    '7769': [[.322,.543,.552],[.407,.529,.552],[.624,.494,.552]],
    '9072': [[.260,.633,.471],[.300,.619,.471],[.457,.557,.471]]
};
const railFrames=Object.fromEntries(Object.entries(hopperNetRails).map(([id,rails])=>{
    const [,backY,closed,closedY,open,openY,,backOpenY=backY]=rails;
    return [id,[[closed,closedY,backY],...(intermediateRails[id]??[]),[open,openY,backOpenY]]];
}));
export function hopperNetPose(id,pose){
    const [back,,closed,closedY,open,,width]=hopperNetRails[id];
    if(id==='6800'){
        // Linear interpolation of the same 19 samples used in the GLB.
        const phase=Math.min(18,Math.max(0,pose*18));
        const index=Math.min(17,Math.floor(phase));
        const at=i=>{const u=Math.min(1,Math.max(0,((i/9)-.35)/1.45));return u*u*(3-2*u);};
        const extension=lerp(at(index),at(index+1),phase-index);
        return {back,backY:hopperNetRails[id][1],front:lerp(closed,open,extension),frontY:closedY,width,extension};
    }
    const phase=Math.min(4,Math.max(0,pose*4));
    const i=Math.min(3,Math.floor(phase));
    const frames=railFrames[id];
    const t=phase-i;
    const [x0,frontY0,backY0]=frames[i];
    const [x1,frontY1,backY1]=frames[i+1];
    const front=x0+(x1-x0)*t;
    return {back,front,width,frontY:frontY0+(frontY1-frontY0)*t,
        backY:backY0+(backY1-backY0)*t,extension:(front-closed)/(open-closed)};
}
export function netWeight(along,across){
    return Math.max(0,1-Math.abs(across))*Math.sin(Math.PI*Math.min(1,Math.max(0,along)));
}
export function hopperNetSag(u,v,pose,id){
    const weight=netWeight(u,2*v-1);
    // Downpour uses the same contact-driven woven fabric as the other robots.
    if(id==='6800')return (.024+.014*pose)*weight;
    return .029*pose*weight;
}
