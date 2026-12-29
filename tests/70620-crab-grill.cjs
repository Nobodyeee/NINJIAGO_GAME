const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const T=require('../model-lab/three/build/three.module.js');
const spec=require('../model-lab/districts/70620-modules.json');
const read=file=>fs.readFileSync(path.join(__dirname,'..','model-lab',file));
const bytes=read('70620.glb'),glb=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
const parts=new Map(),unit=spec.stud,V=(...args)=>new T.Vector3(...args);
for(const node of glb.nodes){
 if(node.mesh==null)continue;
 const p=new T.Object3D();
 p.applyMatrix4(new T.Matrix4().fromArray(node.matrix));
 parts.set(+node.extras.ref,p);
}
const street=new T.Group(),room=new Map([['street',{node:street}]]);
const frames=new Map(),pending=new Map();
let now=0,id=0;
function step(ms){
 now+=ms;
 const callbacks=[...pending.values()];
 pending.clear();
 callbacks.forEach(fn=>fn(now));
}
function refresh(){frames.clear();registry.pose(frames)}
const src=['rope.js','mechanics.js','sets/70620/mechanisms.js'].map(read).join('\n');
const registry=vm.runInNewContext(src+'\ninstallPrograms(installCrabGrill,ctx)',{
 T,V,performance:{now:()=>now},requestAnimationFrame(fn){pending.set(++id,fn);return id},
 cancelAnimationFrame(key){pending.delete(key)},
 ctx:{unit,parts,room,refresh,spec:{groups:[]},check:assert.ok}
});
const action=r=>registry.actionFor(parts.get(r))?.program;
const grill=action(3746),lid=action(4201);
const pos=r=>parts.get(r).position.clone().applyMatrix4(frames.get(r)||new T.Matrix4()).divideScalar(unit);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-4,`${x} != ${y}`);
assert.equal(grill.name,'螃蟹烤炉');
for(const r of [3744,3738,4317,4761,4927])assert.equal(action(r),grill);
for(const r of [198,207,2271,3075,4316,4529])assert.equal(action(r),undefined);
refresh();
const band=street.children[0];
const bandTop=()=>new T.Box3().setFromBufferAttribute(band.geometry.attributes.position).max.y/unit;
const atRest=bandTop(),handle=pos(4201),hook=pos(4322),shaft=pos(3738);
lid.play();step(360);
assert.ok(pos(4201).y>handle.y+2);
const open=pos(4201);
grill.startDrag(null,{clientX:0}).end();
step(310);
near(pos(4927).y,shaft.y+(shaft.z-parts.get(4927).position.z/unit));
assert.ok(pos(4322).y>hook.y+1&&bandTop()>atRest+1);
step(310);
assert.ok(pos(4761).y>shaft.y&&pos(4927).y<shaft.y);
near(pos(4201).distanceTo(open),0);
near(pos(4322).distanceTo(hook),0);
near(bandTop(),atRest);
const drag=action(4761).startDrag(null,{clientX:100});
drag.move({clientX:10});drag.end();step(220);
assert.ok(pos(4927).y>shaft.y&&pos(4761).y<shaft.y);
lid.play();step(360);
assert.ok(pos(4201).y<handle.y);
parts.get(4322).visible=false;registry.visibility();assert.equal(band.visible,false);
parts.get(4322).visible=true;registry.visibility();assert.equal(band.visible,true);
grill.startDrag(null,{clientX:0}).end();step(200);
registry.reset();refresh();
assert.equal(pending.size,0);
assert.equal(frames.size,0);
near(bandTop(),atRest);
console.log('PASS 70620 grill: lid, half-turn, follower, elastic, reverse, visibility and reset');
