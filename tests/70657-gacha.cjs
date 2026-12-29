// Run from the 70657 worktree after packing the offline viewer.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:900},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL('70657.html').href);
  await page.waitForSelector('body[data-loaded="full"]');
  const clock=new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:clock});
  await page.clock.pauseAt(new Date(+clock+2000));
  const advance=ms=>page.clock.fastForward(ms);
  const action=page.locator('#mech-list button').filter({hasText:'扭蛋机'});
  const tap=async selector=>{
   await page.locator(selector).dispatchEvent('click');
   await advance(100);
  };
  await tap('[data-joint="arcade"]');
  await tap('#dock-solo');
  // Put the camera inside the arcade, in front of the actual T handle.
  const point=await page.evaluate(()=>{
   const {model,camera,renderer,spec,parts}=window.__docksDebug;
   const target=parts.get(614).getWorldPosition(camera.position.clone());
   target.y-=1.65*spec.stud;
   camera.fov=68;camera.updateProjectionMatrix();
   camera.position.set(-4.75,.68,.74).multiplyScalar(spec.stud).add(target);
   camera.lookAt(target);camera.updateMatrixWorld(true);
   let scene=model;
   while(scene.parent)scene=scene.parent;
   renderer.render(scene,camera);
   const v=parts.get(898).getWorldPosition(camera.position.clone()).project(camera);
   return [Math.round((1+v.x)*innerWidth/2),Math.round((1-v.y)*innerHeight/2)];
  });
  const gems=[615,616,617],fixed=[613,614,897];
  const sample=()=>page.evaluate(()=>{
   const {parts,spec}=window.__docksDebug;
   const ids=[613,614,615,616,617,897,898];
   const state=Object.fromEntries(ids.map(id=>{
    const p=parts.get(id);
    return [id,[...p.position.clone().divideScalar(spec.stud).toArray(),...p.quaternion.toArray()]];
   }));
   const center=parts.get(613).position,point=center.clone();
   // Inner surface of 30151a, including the 16-sided rounded shoulder.
   const profile=[[1.45,.75],[1.584,.723],[1.697,.647],[1.773,.534],[1.8,.40]];
   let clearance=Infinity;
   for(const id of [615,616,617]){
    const p=parts.get(id),attr=p.geometry.attributes.position;
    for(let i=0;i<attr.count;i++){
     point.fromBufferAttribute(attr,i).applyQuaternion(p.quaternion).add(p.position).sub(center).divideScalar(spec.stud);
     const {x,y,z}=point;
     let radius=.75;
     for(let k=1;k<profile.length;k++){
      const [a,r]=profile[k-1],[b,s]=profile[k];
      if(y>a)radius=r+(s-r)*Math.min(1,(y-a)/(b-a));
     }
     clearance=Math.min(clearance,radius*Math.cos(Math.PI/16)-Math.hypot(x,z),1.8-y,y);
    }
   }
   return {state,clearance};
  });
  const home=(await sample()).state;
  const diff=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
  const atRest=async()=>{
   const {state}=await sample();
   for(const id in home)assert.ok(diff(state[id],home[id])<1e-6,'not restored #'+id);
  };
  const click=async()=>{
   await page.mouse.move(...point);await advance(30);
   assert.match(await page.textContent('#dock-label'),/^扭蛋机 · /);
   await page.mouse.click(...point);await advance(340);
  };
  await click();
  let last=home,travel=0;
  for(let i=0;i<6;i++){
   await advance(75);
   const {state}=await sample();
   const q=state[898].slice(3),prev=last[898].slice(3);
   const angle=2*Math.acos(Math.min(1,Math.abs(q.reduce((s,v,k)=>s+v*prev[k],0))));
   assert.ok(angle>.1&&angle<Math.PI);
   travel+=angle;
   last=state;
  }
  assert.ok(Math.abs(travel*180/Math.PI-315)<.01);
  console.log('PASS picked T handle, 315 degrees in 450 ms');
  let clearance=Infinity;
  const rise=[0,0,0],gaps=[0,0],side=[0,0,0];
  for(let i=0;i<64;i++){
   await advance(53);
   const snap=await sample(),s=snap.state;
   clearance=Math.min(clearance,snap.clearance);
   for(const id of fixed)assert.deepEqual(s[id],home[id]);
   for(const [k,id] of gems.entries()){
    assert.ok(diff(s[id].slice(3),last[id].slice(3))>.01,'stalled #'+id);
    rise[k]=Math.max(rise[k],s[id][1]-home[id][1]);
    side[k]=Math.max(side[k],Math.hypot(s[id][0]-home[id][0],s[id][2]-home[id][2]));
    if(k)gaps[k-1]=Math.max(gaps[k-1],s[id][1]-s[id-1][1]-.4);
   }
   last=s;
  }
  assert.ok(clearance>0,'dome clearance '+clearance);
  assert.ok(rise.every(y=>y>.27)&&side.every(r=>r>.07)&&gaps.every(g=>g>.24),JSON.stringify({rise,side,gaps}));
  console.log('PASS independent spin, lift, tilt and socket release, stationary housing, dome clearance',clearance);
  await advance(60000);
  const later=(await sample()).state;
  for(const id of gems)assert.ok(diff(last[id],later[id])>.01);
  await click();await advance(450);await advance(40);await atRest();
  await advance(2000);await atRest();
  console.log('PASS continued motion after 60s and reseating on second click');
  await action.dispatchEvent('click');await advance(450);await advance(120);
  await tap('#dock-solo');
  await tap('[data-joint="arcade"]');
  const before=(await sample()).state;
  await advance(150);
  const after=(await sample()).state;
  for(const id of gems)assert.ok(diff(before[id],after[id])>.01);
  await page.mouse.dblclick(40,40);await advance(700);await atRest();
  await advance(2000);await atRest();
  await action.dispatchEvent('click');await advance(200);
  await page.mouse.dblclick(40,40);await advance(700);await atRest();
  assert.deepEqual(errors,[]);
  console.log('PASS panel control, reassembly, double-click while running and mid-turn');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
