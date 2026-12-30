const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const T=require('../model-lab/three/build/three.module.js');
const spec=require('../model-lab/districts/70620-modules.json');
const unit=spec.stud,room=new Map(spec.modules.map(m=>[m.id,m]));
const read=file=>fs.readFileSync(path.join(__dirname,'..','model-lab',file));
const bytes=read('70620.glb');
const glb=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
const parts=new Map(),V=(...args)=>new T.Vector3(...args);
for(const node of glb.nodes){
 if(node.mesh==null)continue;
 const p=new T.Object3D();
 p.applyMatrix4(new T.Matrix4().fromArray(node.matrix));
 parts.set(+node.extras.ref,p);
}
const code=['mechanics.js','sets/70620/align.js','sets/70620/mechanisms.js'].map(read).join('\n');
const registry=vm.runInNewContext(code+'\nalignSetParts(ctx.parts,ctx.unit);installPrograms(installSetMechanisms,ctx)',{
 T,V,performance:{now:()=>0},makeRope(){},ctx:{parts,room,unit,spec:{...spec,groups:[]},still:{matches:true},check:assert.ok,refresh(){},clearHighlight(){}}
});
const action=ref=>registry.actionFor(parts.get(ref));
const lift=action(142);
assert.equal(lift.name,'垂直电梯');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-4,`${a} != ${b}`);
const at=ref=>parts.get(ref).position.clone().divideScalar(unit);
for(let r=134;r<=156;r++)assert.equal(action(r),lift);
for(const r of [602,603,596,598,1347,1344,1346,322,321,1364]){
 near(at(r).x,-10.8);
 assert.equal(action(r),null);
}
near(parts.get(156).rotation.z*6.4/(2*Math.PI)+at(156).y,19.2);
const ray=y=>new T.Ray(V(0,y*unit,10),V(0,0,-1));
function move(ref,distance,expected){
 const drag=action(ref).program.startDrag({point:V()},{},ray(0));
 drag.move({},ray(distance));
 drag.end?.();
 const frames=new Map();
 registry.pose(frames);
 for(let r=134;r<=156;r++){
  const rest=parts.get(r).position;
  const m=frames.get(r);
  near(rest.clone().applyMatrix4(m).distanceTo(rest.clone().add(V(0,expected*unit,0))),0);
  const angle=r===156?-expected*2*Math.PI/6.4:0;
  near(m.elements[0],Math.cos(angle));
  near(m.elements[1],Math.sin(angle));
 }
}
move(142,.4,.4);
move(156,50,42-at(143).y);
move(154,-60,2-(at(150).y-1.6));
const player={dragCancel(){},pose(){}};
room.get('fashion').open=true;
registry.sync(null,player);
assert.equal(action(142),null);
room.get('fashion').open=false;
registry.sync(null,player);
assert.equal(action(142),lift);
assert.equal(lift.program.moved,false);
move(143,-.4,-.4);
registry.reset();
const bottom=at(1696).y+.5-(at(150).y-1.6),top=at(407).y-at(143).y;
const second=at(4447).y+.2-at(143).y,third=at(4294).y+.2-at(143).y;
const clickFloor=()=>{
 const gesture=lift.program.startDrag({point:V()},{},ray(0));
 assert.ok(gesture);gesture.end();
 const frames=new Map();registry.pose(frames);
 return (frames.get(142)?.elements[13]||0)/unit;
};
// The imported car starts between the two grates, heading upwards.
for(const floor of [third,top,third,second,bottom,second,third])near(clickFloor(),floor);
move(142,-1,third-1);
near(clickFloor(),second);
registry.reset();
const restored=new Map();
registry.pose(restored);
for(let r=134;r<=156;r++)assert.ok(!restored.has(r));
console.log('PASS 70620 elevator: rack alignment, up/down, travel limits, floor clicks, endpoint reversal and reset');
