const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const T=require('../model-lab/three/build/three.module.js');
const read=file=>fs.readFileSync(path.join(__dirname,'..','model-lab',file));
const bytes=read('70620.glb'),glb=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
const unit=require('../model-lab/districts/70620-modules.json').stud;
const V=(...xyz)=>new T.Vector3(...xyz);
const parts=new Map(),frames=new Map(),pending=new Map();
const panels=[4765,4767,188,4766];
for(const node of glb.nodes){
 if(node.mesh==null)continue;
 const p=new T.Object3D();
 p.applyMatrix4(new T.Matrix4().fromArray(node.matrix));
 p.updateMatrix();
 parts.set(+node.extras.ref,p);
}
let now=0,id=0;
function pose(ref){
 return (frames.get(ref)||new T.Matrix4()).clone().multiply(parts.get(ref).matrix);
}
const center=ref=>V(0,-3.2875*unit,0).applyMatrix4(pose(ref)).divideScalar(unit);
function refresh(){
 frames.clear();registry.pose(frames);
 const boxes=panels.map(ref=>{
  const m=pose(ref),p=center(ref);
  const c=Math.abs(m.elements[0]),s=Math.abs(m.elements[1]);
  const halfWidth=1.8125*c+3.3375*s;
  if(c>.001&&s>.001)assert.ok(p.x+halfWidth<-16.44,'turned inside the housing');
  return {x:p.x,z:p.z,w:halfWidth};
 });
 for(let i=0;i<4;i++)for(let j=0;j<i;j++){
  const a=boxes[i],b=boxes[j];
  assert.ok(Math.abs(a.z-b.z)>.1999||Math.abs(a.x-b.x)>=a.w+b.w,'panel overlap');
 }
}
const registry=vm.runInNewContext(['mechanics.js','sets/70620/mechanisms.js'].map(read).join('\n')+
 '\ninstallPrograms(installMoviePosters,ctx)',{
 T,V,makeRope(){},performance:{now:()=>now},
 requestAnimationFrame(fn){pending.set(++id,fn);return id},cancelAnimationFrame(k){pending.delete(k)},
 ctx:{unit,parts,room:new Map(),spec:{groups:[]},check:assert.ok,refresh}
});
function step(ms){
 now+=ms;
 const calls=[...pending.values()];pending.clear();
 calls.forEach(fn=>fn(now));
}
function finish(){for(let i=0;pending.size&&i<130;i++)step(17);assert.equal(pending.size,0)}
const action=ref=>registry.actionFor(parts.get(ref));
const click=ref=>action(ref).program.play(parts.get(ref));
function seated(ref,slot){
 const actual=pose(ref).elements,expected=parts.get(slot).matrix.elements;
 actual.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<1e-5));
}
assert.equal(action(4531),action(4538));
assert.equal(action(508),null);
const at=ref=>V().setFromMatrixPosition(pose(ref)).divideScalar(unit);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-4,`${a} != ${b}`);
function locked(){
 near(at(4199).x,at(4197).x);
 near(at(4199).z,at(3789).z);
 assert.match(action(4197).name,/打开/);
}
assert.equal(action(4197),action(4198));
assert.equal(action(4197),action(4199));
assert.equal(action(3789),null);
refresh();locked();
assert.equal(registry.moved,false);
click(4538);step(231);
assert.ok(center(4767).x<-13.7&&pose(4538).elements[13]<parts.get(4538).position.y);
seated(4765,4765);finish();
assert.match(action(188).name,/先打开/);
const spare=center(188);
click(188);step(160);
near(center(4765).x-1.8125,at(4197).x+.2);
near(center(188).distanceTo(spare),0);
finish();seated(4765,4765);
click(4199);step(150);
near(at(4197).x-at(4199).x,at(4199).z-at(4197).z);
click(188);finish();seated(4765,4765);
for(const r of [4197,4198,4199])seated(r,r);
assert.match(action(188).name,/37/);
click(188);step(500);click(4198);finish();
seated(188,4765);seated(4765,188);
seated(4199,4199);
click(4198);finish();locked();
click(188);finish();click(188);finish();
seated(188,4765);
click(4197);finish();
click(4538);finish();click(4765);finish();
panels.forEach(ref=>seated(ref,ref));
click(4538);step(650);registry.reset();refresh();
locked();
assert.equal(pending.size,0);assert.equal(registry.moved,false);
assert.deepEqual([...frames.keys()],[4197,4198,4199]);
console.log('PASS 70620 posters: stop, physical clearance, release, exchange, relock and reset');
