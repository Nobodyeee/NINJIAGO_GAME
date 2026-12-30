const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const T=require('../model-lab/three/build/three.module.js');
const spec=require('../model-lab/districts/70657-modules.json');
const {groups}=require('../model-lab/districts/70657-actions.json');
const read=file=>fs.readFileSync(path.join(__dirname,'..','model-lab',file));
const raw=read('districts/70657.glb');
const glb=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)).toString());
const parts=new Map(),unit=spec.stud,V=(...a)=>new T.Vector3(...a);
for(const node of glb.nodes){
 if(node.mesh==null)continue;
 const p=new T.Object3D();p.applyMatrix4(new T.Matrix4().fromArray(node.matrix));
 parts.set(+node.extras.ref,p);
}
let time=0,id=0;
const pending=new Map();
const code=['mechanics.js','sets/70657/mechanisms.js'].map(read).join('\n');
const programs=vm.runInNewContext(code+'\ninstallPrograms(installDrinkMachine,ctx)',{
 T,V,ctx:{parts,unit,spec:{...spec,groups},check:assert.ok,refresh(){}},makeRope(){},
 performance:{now:()=>time},requestAnimationFrame:fn=>{pending.set(++id,fn);return id},cancelAnimationFrame:k=>pending.delete(k)
});
function advance(ms){time+=ms;const steps=[...pending.values()];pending.clear();for(const fn of steps)fn(time)}
function at(ref){
 const frames=new Map();programs.pose(frames);
 return parts.get(ref).position.clone().applyMatrix4(frames.get(ref)||new T.Matrix4()).divideScalar(unit);
}
const play=ref=>programs.actionFor(parts.get(ref)).program.play();
const close=(a,b)=>assert.ok(a.distanceTo(b)<1e-4,`${a.toArray()} != ${b.toArray()}`);
const rest=at(124),lid=at(123),third=at(999),slot=at(0);
play(644);advance(350);assert.ok(at(124).y<rest.y);play(0);advance(1000);
const outlet=at(124);assert.ok(outlet.z<rest.z-1.5);
close(at(0),slot);close(at(51),rest);close(at(50),lid);
play(123);advance(520);const first=at(124);assert.ok(first.z<outlet.z-1);
play(0);advance(1350);close(at(51),outlet);close(at(124),first);close(at(999),rest);
play(644);advance(520);advance(1350);close(at(999),outlet);close(at(124),first);
play(644);advance(520);assert.ok(at(999).z<outlet.z-1);
play(644);close(at(999),third);close(at(124),rest);assert.equal(programs.moved,false);
play(644);advance(200);programs.reset();advance(2000);close(at(0),slot);close(at(124),rest);
console.log('PASS 70657 three distinct drinks, single pickup, auto collection, refill and reset');
