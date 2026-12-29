const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');

const slider='#s71837-crane-travel',home='#s71837-crane-home',out='#s71837-crane-out';
const near=(a,b,tol=.002)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);

async function run(){
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:840},reducedMotion:'reduce'});
  page.setDefaultTimeout(90000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL('71837.html').href);
  await page.waitForSelector('body[data-loaded="full"]',{timeout:45000});
  await page.evaluate(()=>window.__docksDebug.renderer.setPixelRatio(.3));
  const set=deg=>page.locator(slider).evaluate((s,v)=>{s.value=v;s.dispatchEvent(new Event('input',{bubbles:true}))},deg);
  const read=()=>page.locator(slider).inputValue().then(Number);
  await page.evaluate(()=>{
   const {parts,spec}=window.__docksDebug;
   const V=()=>parts.get(1342).position.clone().set(0,0,0);
   const unit=spec.stud;
   const refs=[1342,1353,1354,1326,1369];
   const rest=new Map();
   for(const id of refs){const p=parts.get(id);rest.set(id,{p:p.getWorldPosition(V()),q:p.getWorldQuaternion(p.quaternion.clone())})}
   window.craneRest={unit,rest};
   window.craneSlide=()=>{
    const p=parts.get(1342),r=rest.get(1342).p;
    return p.getWorldPosition(V()).z-r.z/unit*unit;
   };
   window.craneDz=()=>{
    const p=parts.get(1342),r=rest.get(1342).p;
    return (p.getWorldPosition(V()).z-r.z)/unit;
   };
  });
  const expected={0:0,30:-2.081,45:-3.130,60:-3.957,90:-4.832};
  for(const deg of [0,30,45,60,90,45,0]){
   await set(deg);
   near(await read(),deg,.05);
   near(await page.evaluate(()=>window.craneDz()),expected[deg]??expected[45],.02);
   const status=await page.textContent('#s71837-crane-status');
   assert.match(status,/°/);
  }
  await page.locator(out).click();near(await read(),90,.05);near(await page.evaluate(()=>window.craneDz()),expected[90],.02);
  await page.locator(home).click();near(await read(),0,.05);near(await page.evaluate(()=>window.craneDz()),0,.02);
  for(let i=0;i<12;i++){
   await page.locator(out).click();near(await page.evaluate(()=>window.craneDz()),expected[90],.02);
   await page.locator(home).click();near(await page.evaluate(()=>window.craneDz()),0,.02);
  }
  await set(45);
  await page.locator('[data-joint="storage"]').click();
  assert.ok(await page.isDisabled(slider));near(await read(),0,.05);
  await page.locator('[data-joint="storage"]').click();
  assert.ok(await page.isEnabled(slider));
  await set(90);near(await page.evaluate(()=>window.craneDz()),expected[90],.02);
  await page.locator('#dock-reset').click();near(await read(),0,.05);near(await page.evaluate(()=>window.craneDz()),0,.02);
  // Cursor drag on the exposed carriage handle. The screen-space fallback
  // keeps this working even when the narrow crank is partly occluded.
  const handle=await page.evaluate(()=>{
   const {parts,camera}=window.__docksDebug,p=parts.get(1334),v=p.getWorldPosition(p.position.clone()).project(camera);
   return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
  });
  await page.mouse.move(...handle);await page.mouse.down();await page.mouse.move(handle[0]+100,handle[1],{steps:10});await page.mouse.up();
  assert.ok(Number(await page.locator(slider).inputValue())>5,'cursor drag did not move S1');
  await page.locator('#dock-reset').click();
  const hoist='#s71837-hoist-travel';
  const lift=d=>page.locator(hoist).evaluate((s,v)=>{s.value=v;s.dispatchEvent(new Event('input',{bubbles:true}))},d);
  await page.evaluate(()=>{
   const {parts,spec}=window.__docksDebug,u=spec.stud;
   const p=id=>parts.get(id),v=()=>p(1342).position.clone().set(0,0,0);
   const xyz=id=>p(id).getWorldPosition(v()).divideScalar(u);
   const q=id=>p(id).getWorldQuaternion(p(id).quaternion.clone()).normalize();
   const rest=new Map();
   for(let id=1330;id<=1382;id++)rest.set(id,{point:xyz(id),rot:q(id)});
   const chain=p(1370),pos=chain.geometry.attributes.position,indices=chain.geometry.index.array;
   const original=pos.array.slice();
   function vertex(i){return chain.localToWorld(v().fromBufferAttribute(pos,i))}
   let top=0,bottom=0;
   for(let i=1;i<pos.count;i++){
    if(pos.getZ(i)<pos.getZ(top))top=i;
    if(pos.getZ(i)>pos.getZ(bottom))bottom=i;
   }
   const anchor=p(1342).worldToLocal(vertex(top)),eye=p(1371).worldToLocal(vertex(bottom));
   function edge(i,positions){
    const a=indices[i]*3,b=indices[i%3===2?i-2:i+1]*3;
    return Math.hypot(positions[a]-positions[b],positions[a+1]-positions[b+1],positions[a+2]-positions[b+2]);
   }
   window.checkHoist=lift=>{
    const dz=xyz(1344).z-rest.get(1344).point.z;
    const check=(value,msg,tol=.0005)=>{if(!(Math.abs(value)<tol))throw Error(msg+' error '+value+' at lift '+lift+' dz '+dz)};
    // Compare with actual handwheel rotation, including the sign on each axle.
    const input=q(1380).multiply(rest.get(1380).rot.clone().invert());
    const turn=2*Math.atan2(input.x,input.w);
    if(lift===1&&!(turn<-.5&&turn>-2))throw Error('wrong winding direction');
    const shaft=(ids,axle,axis,ratio,slides)=>{
     const centre=rest.get(axle).point;
     const rotation=input.clone().setFromAxisAngle(axis,turn*ratio);
     for(const id of ids){
      const base=rest.get(id);
      const target=base.point.clone().sub(centre).applyQuaternion(rotation).add(centre);
      if(slides)target.z+=dz;
      check(xyz(id).distanceTo(target),'shaft position #'+id);
      check(q(id).angleTo(rotation.clone().multiply(base.rot)),'shaft rotation #'+id);
     }
    };
    const x=v().set(1,0,0),z=v().set(0,0,1);
    shaft([1377,1378,1379,1380,1381,1382],1380,x,1,false);
    shaft([1372,1373,1374],1372,z,1,false);
    shaft([1376],1372,z,1,true);
    shaft([1363,1365],1363,z,-1,true);
    shaft([1364,1366,1367,1368],1364,z,1,true);
    shaft([1342,1343,1345,1346,1347,1357],1342,x,1,true);
    shaft([1375,1344,1356],1375,z,0,true);
    shaft([1332],1332,x,0,false);
    if(lift===1)shaft([1330,1331],1330,x,-.6,false);
    check(xyz(1371).y-rest.get(1371).point.y-lift,'hook lift');
    check(vertex(top).distanceTo(p(1342).localToWorld(anchor.clone()))/u,'chain to reel');
    check(vertex(bottom).distanceTo(p(1371).localToWorld(eye.clone()))/u,'chain to hook');
    check(chain.scale.z-1,'chain scale');
    for(let i=0;i<indices.length;i++)check((edge(i,pos.array)-edge(i,original))/u,'chain edge '+i,.00001);
    if(!lift&&!pos.array.every((x,i)=>x===original[i]))throw Error('chain did not reset');
   };
  });
  const verify=d=>page.evaluate(d=>window.checkHoist(d),d);
  for(const deg of [0,30,45,60,90,0]){
   await set(deg);
   for(const d of [6,8.5,10,12,7,6,...(deg<=30?[4,2.9,1,.1,0,6]:[])]){
    await lift(d);await verify(d);
   }
  }
  await page.locator('#s71837-hoist-home').click();near(Number(await page.locator(hoist).inputValue()),0,.05);
  await verify(0);
  await page.locator('#s71837-hoist-out').click();near(Number(await page.locator(hoist).inputValue()),12,.05);
  await verify(12);
  await set(90);await verify(12);
  await page.locator('[data-joint="storage"]').click();
  assert.ok(await page.isDisabled(hoist));near(Number(await page.locator(hoist).inputValue()),0);
  await page.locator('[data-joint="storage"]').click();
  assert.ok(await page.isEnabled(hoist));await verify(0);
  console.log('PASS S2 axle alignment, signed gear ratios, reel anchor, hook, rigid links and reset across S1 travel');
  // Face the handwheel from the outside so the storage frame cannot
  // occlude the pick. Drag S2 after sliding S1, then reverse and release.
  await lift(6);await set(90);
  const wheel=await page.evaluate(()=>{
   const {parts,camera,spec,renderer,model}=window.__docksDebug;
   const h=parts.get(1379),v=h.getWorldPosition(h.position.clone());
   camera.clearViewOffset();
   camera.position.copy(v).add(v.clone().set(-10,4,-5).multiplyScalar(spec.stud));
   camera.lookAt(v);camera.updateMatrixWorld();renderer.render(model.parent,camera);
   v.y+=spec.stud*.65;v.project(camera);
   return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
  });
  await page.mouse.move(...wheel);await page.mouse.down();
  await page.mouse.move(wheel[0]+100,wheel[1],{steps:4});
  assert.ok(Number(await page.inputValue(hoist))>7,'S2 wheel did not wind');
  await page.mouse.move(...wheel,{steps:4});await page.mouse.up();
  await page.mouse.move(wheel[0]+50,wheel[1]);
  near(Number(await page.inputValue(hoist)),6);near(await read(),90);await verify(6);
  console.log('PASS S2 cursor wind, reverse and release on displaced carriage');
  assert.deepEqual(errors,[]);
  console.log('PASS S1 crank-linkage, cursor drag, S2 hoist travel, controls, storage interlock and 12 round trips');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
