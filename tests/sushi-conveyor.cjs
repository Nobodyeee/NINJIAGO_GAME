const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const path=require('node:path');

const root=path.resolve(__dirname,'..');
const glb=fs.readFileSync(path.join(root,'model-lab/70620.glb'));
const jsonSize=glb.readUInt32LE(12);
const model=JSON.parse(glb.subarray(20,20+jsonSize).toString('utf8'));
const parts=new Map();
for(const node of model.nodes){
 const ref=Number(node.extras?.ref),m=node.matrix;
 if(Number.isInteger(ref)&&Array.isArray(m))parts.set(ref,{position:{x:m[12],y:m[13],z:m[14]}});
}
const source=fs.readFileSync(path.join(root,'model-lab/sets/70620/mechanisms.js'),'utf8');
const mechanics=fs.readFileSync(path.join(root,'model-lab/mechanics.js'),'utf8');
const registry=vm.runInNewContext(mechanics+'\n'+source+'\ninstallPrograms(installSetMechanisms,ctx)',{
 makeRope(){},ctx:{parts,unit:.32,spec:{groups:[]},room:new Map(require('../model-lab/districts/70620-modules.json').modules.map(m=>[m.id,m])),check:assert.ok,refresh(){}}
});
const action=ref=>registry.actionFor(parts.get(ref));
const group=action(4712);
assert.equal(group.name,'回转寿司台');
assert.ok(group.draggable);
for(const ref of group.program.refs)assert.equal(action(ref),group,'unbound #'+ref);
for(let ref=4862;ref<=4916;ref++)assert.equal(action(ref),group);
assert.equal(action(4719),null);
const program=group.program;
const moves=()=>{
 const out=[];
 program.pose({
  translate(refs,axis,distance){for(const ref of refs)out.push([ref,'t',axis,distance])},
  rotate(refs,pivot,axis,degrees){const wrapped=((degrees%360)+360)%360;for(const ref of refs)out.push([ref,'r',pivot,axis,Math.min(wrapped,360-wrapped)<1e-10?0:wrapped])}
 });
 return out;
};
const baseline=moves();
const same=(a,b)=>{
 assert.equal(a.length,b.length);
 for(let i=0;i<a.length;i++){
  assert.equal(a[i][0],b[i][0]);assert.equal(a[i][1],b[i][1]);
  for(let j=2;j<a[i].length;j++){
   if(Array.isArray(a[i][j])){assert.equal(a[i][j].length,b[i][j].length);for(let k=0;k<a[i][j].length;k++)assert.ok(Math.abs(a[i][j][k]-b[i][j][k])<1e-7)}
   else if(typeof a[i][j]==='number')assert.ok(Math.abs(a[i][j]-b[i][j])<1e-7);
   else assert.equal(a[i][j],b[i][j]);
  }
 }
};
const drag=(dx,ref=4712)=>{const g=action(ref).program.startDrag({part:parts.get(ref)},{clientX:0});g.move({clientX:dx});g.end()};
const shift=(frame,ref)=>frame.filter(m=>m[0]===ref&&m[1]==='t').map(m=>m[3]);
const chain=frame=>frame.filter(([ref])=>ref<4712||ref>4718);
drag(80,4862);
const forward=moves();
const knob=forward.find(m=>m[0]===4712);
assert.equal(knob[4],270);
assert.equal(knob[2][0],parts.get(4718).position.x/.32);
assert.ok(Math.abs(shift(forward,4864)[1]-2)<.02);
for(const [dish,pin] of [[12,4877],[4853,4908],[4917,4901],[4925,4864]]){
 assert.deepEqual(shift(forward,dish),shift(forward,pin));
}
drag(-160,4880);assert.ok(shift(moves(),4868)[1]<-1.9);
drag(80);same(moves(),baseline);
// 22 pitches return the chain, while the 4-arm shaft has turned 2.75 revolutions.
drag(program.loopLength/.025);same(chain(moves()),chain(baseline));
program.reset();same(moves(),baseline);
execFileSync('python',['-X','utf8','model-lab/pack_single.py','70620'],{cwd:root,stdio:'inherit'});
assert.ok(fs.statSync(path.join(root,'70620.html')).size>1000000);
console.log('PASS sushi drive, four dishes, reverse, loop and reset');
