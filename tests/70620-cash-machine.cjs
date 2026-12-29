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
const registry=vm.runInNewContext(src+'\ninstallPrograms(installCashMachine,ctx)',{
 T,V,performance:{now:()=>now},requestAnimationFrame(fn){pending.set(++id,fn);return id},
 cancelAnimationFrame(key){pending.delete(key)},
 ctx:{unit,parts,room,refresh,spec:{groups:[]},check:assert.ok}
});
const action=r=>registry.actionFor(parts.get(r))?.program;
const screen=action(2035),slide=action(4848),bill=action(4931);
const pos=r=>parts.get(r).position.clone().applyMatrix4(frames.get(r)||new T.Matrix4()).divideScalar(unit);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-4,`${x} != ${y}`);
const ray=x=>new T.Ray(V(x*unit,0,10),V(0,0,-1));
const push=()=>slide.startDrag({point:V()},{},ray(0));
const band=street.children[0];
const tip=()=>new T.Box3().setFromBufferAttribute(band.geometry.attributes.position).max.x/unit;
function drain(){
 for(let i=0;i<3&&pending.size;i++)step(1500);
 assert.equal(pending.size,0);
}
refresh();
const rest=tip(),home=pos(4847).x,stackX=pos(4931).x,slotX=pos(2044).x+1;
const short=push();
short.move({},ray(1.2));
near(pos(4847).x,home+1.2);near(tip(),rest+1.2);
short.end();drain();
near(pos(4847).x,home);near(tip(),rest);
near(pos(4931).x,stackX+1.2);near(pos(165).y,21.6);
const full=push();
full.move({},ray(8));
near(pos(4847).x,home+3.58);near(pos(4931).x,stackX+3.58);
full.end();screen.play();step(280);
near(pos(165).y,21.6);
drain();
near(pos(4931).x,slotX+1.45);near(pos(4931).y,20.4);near(pos(165).y,21.2);
near(pos(4847).x,home);near(tip(),rest);
assert.match(registry.actionFor(parts.get(2035)).name,/余 12 张/);
bill.play();drain();
near(pos(4931).z,-5.1);
for(let i=1;i<13;i++){screen.play();drain()}
near(pos(11).z,-3.5);near(pos(11).y,20.4);
screen.play();drain();
near(pos(11).z,-5.1);near(pos(11).y,25.2);
assert.match(registry.actionFor(parts.get(2035)).name,/钞仓已空/);
screen.play();assert.equal(frames.size,0);
screen.play();step(220);assert.ok(tip()>rest);
registry.reset();refresh();
assert.equal(pending.size,0);assert.equal(frames.size,0);
near(tip(),rest);assert.equal(registry.moved,false);
console.log('PASS 70620 ATM: short stroke, return, feed lock, 13 bills, collection, reload and mid-cycle reset');
