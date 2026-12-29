// Run from the worktree root after packing 71837. Use --shots for local review images.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const shots=process.argv.includes('--shots');
const travel='#s71837-travel',home='#s71837-home',out='#s71837-out',pause='#s71837-pause';
const near=(a,b,tol=.0001)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);

async function run(){
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:840},reducedMotion:'reduce',hasTouch:true});
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL('71837.html').href);
  await page.waitForSelector('body[data-loaded="full"]',{timeout:45000});
  if(!shots)await page.evaluate(()=>window.__docksDebug.renderer.setPixelRatio(.3));
  const click=selector=>page.evaluate(s=>document.querySelector(s).click(),selector);
  const set=d=>page.locator(travel).evaluate((s,d)=>{
   s.value=d;s.dispatchEvent(new Event('input',{bubbles:true}));
  },d);
  const read=async()=>Number(await page.inputValue(travel));
  const shot=async name=>{
   if(!shots)return;
   fs.mkdirSync('tmp',{recursive:true});
   await page.screenshot({path:'tmp/71837-'+name+'.png'});
  };
  await page.evaluate(()=>{
   const {parts,spec,model}=window.__docksDebug;
   const V=()=>model.position.clone().set(0,0,0),u=V().set(1,0,1).normalize(),unit=spec.stud;
   model.updateMatrixWorld(true);
   const rest=new Map();
   for(const [id,p] of parts)rest.set(id,{pos:p.getWorldPosition(V()),q:p.getWorldQuaternion(p.quaternion.clone()).normalize()});
   const drive=[1902,1903,1904,1905,1906,1907,1908,1996,1997,1998,1999,2000,2002,2004,2005];
   const pf=spec.modules.find(j=>j.id==='platform'),mech=spec.modules.find(j=>j.id==='mech');
   if(pf.pieces.length!==81||mech.pieces.length!==219||mech.node.parent!==pf.node||
      pf.offset.join()!=='3.5,0,3.5'||mech.offset.join()!=='12,7,12')throw Error('module contract');
   const extents=id=>{
    const p=parts.get(id),a=p.geometry.attributes.position,v=V();
    let lo=Infinity,hi=-Infinity;
    for(let i=0;i<a.count;i++){
     const t=v.fromBufferAttribute(a,i).applyMatrix4(p.matrixWorld).dot(u)/unit;
     lo=Math.min(lo,t);hi=Math.max(hi,t);
    }
    return [lo,hi];
   };
   window.frontTravel=()=>parts.get(1910).position.clone().sub(rest.get(1910).pos).dot(u)/unit;
   window.checkWorkshop=(d,platform=0,robot=0)=>{
    model.updateMatrixWorld(true);
    const angle=-d*Math.PI/2;
    const turn=model.quaternion.clone().setFromAxisAngle(u,angle);
    let count=0,rotated=0,maxError=0,maxAngle=0;
    for(const [id,p] of parts){
     const r=rest.get(id),pos=r.pos.clone(),q=r.q.clone();
     const onPlatform=id>=1909&&id<=1989,onMech=id>=3093&&id<=3311;
     if(onPlatform||onMech){
      const amount=id<=1932?d:Math.max(-2,d);
      pos.addScaledVector(u,unit*amount).addScaledVector(pf.delta,platform);
      if(onMech)pos.addScaledVector(mech.delta,robot);
      count++;
     }else if(drive.includes(id)){
      q.premultiply(turn);
      if(id===1905||id===1907){
       // Both ends of the imported cross bore must stay on their own axis.
       const offset=V().set(0,.72965,.00340).multiplyScalar(unit);
       pos.add(offset.clone().applyQuaternion(r.q)).sub(offset.applyQuaternion(q));
      }
      rotated++;
     }
     const ep=pos.distanceTo(p.getWorldPosition(V()))/unit;
     const ea=q.angleTo(p.getWorldQuaternion(p.quaternion.clone()).normalize())*180/Math.PI;
     if(!(ep<.0005&&ea<.001))throw Error('d='+d+' #'+id+' position error '+ep+' rotation error '+ea);
     maxError=Math.max(maxError,ep);maxAngle=Math.max(maxAngle,ea);
    }
    if(count!==300||rotated!==15||rest.size!==3232)throw Error('part count');
    const inner=extents(1934),outer=extents(1910),first=extents(1905),last=extents(1907);
    const gap=extents(1994)[0]-Math.max(extents(1917)[1],extents(1918)[1]);
    // 1934 runs off the inner end onto 1903, while 1910 stays threaded.
    const extension=Math.max(0,-2-d);
    const pfTravel=platform*3.5*Math.SQRT2;
    const latch=extents(1954)[0]+.3-(extents(1896)[0]+1.5);
    if(Math.abs(latch-Math.max(0,d+2)-pfTravel)>.001||
       Math.abs(outer[0]-inner[0]-4+extension)>.001||outer[0]<inner[1]-.001||
       Math.abs(inner[1]-first[0]-Math.max(0,d+2)-pfTravel)>.001||
       outer[0]<first[0]-.001||outer[1]>last[1]+.001||
       Math.abs(first[1]-last[0])>.001||gap<.013)throw Error('guide or stop clearance');
    return {d,inner,outer,latch,extension,gap,maxError,maxAngle};
   };
  });
  // Slider values are quantised to 0.001 stud. Use the front nut's
  // unrounded displacement for rotation checks between animation frames.
  const actualTravel=()=>page.evaluate(()=>window.frontTravel());
  const check=(d,p=0,m=0)=>page.evaluate(args=>window.checkWorkshop(...args),[d,p,m]);
  if(shots){
   fs.mkdirSync("tmp",{recursive:true});
   for(const [distance,pair] of [[-1.14,[3282,1193]],[-1.584,[1954,1896]],[-2,[1954,1896]],[-4,[1910,1934]]]){
    await set(distance);
    const image=await page.evaluate(pair=>{
     const {parts,model,renderer,camera,spec}=window.__docksDebug;
     const cam=camera.clone(),target=parts.get(pair[0]).getWorldPosition(model.position.clone());
     cam.clearViewOffset();
     cam.position.copy(target).add(model.position.clone().set(4,1,-4).multiplyScalar(spec.stud));
     cam.lookAt(target);
     const shown=[];
     for(const [id,p] of parts)if(p.visible&&!pair.includes(id)){shown.push(p);p.visible=false}
     try{
      renderer.render(model.parent,cam);
      return renderer.domElement.toDataURL();
     }finally{for(const p of shown)p.visible=true}
    },pair);
    fs.writeFileSync('tmp/71837-'+pair.join('-')+'-'+distance+'.png',Buffer.from(image.split(',')[1],'base64'));
   }
  }
  for(const d of [0,1,2,2.475,4,4.95,5.7,5.799,5.8,-1.584,-1.999,-2,-2.001,-3,-4,-3.5,-2,-1,0]){
   await set(d);
   const result=await check(d);
   near(result.gap,5.81318-d,.0001);
   console.log('pose',JSON.stringify(result));
   if([0,2.475,4.95,5.8,-2,-4].includes(d))await shot('d'+d.toFixed(3));
   if(shots&&[-2,-4].includes(d)){
    const detail=await page.evaluate(()=>{
     const {model,camera,renderer,spec}=window.__docksDebug;
     const cam=camera.clone(),u=spec.stud,target=model.position.clone().set(1.8,3.2,1.8).multiplyScalar(u);
     cam.clearViewOffset();cam.position.copy(target).add(model.position.clone().set(-4,7,15).multiplyScalar(u));
     cam.lookAt(target);renderer.render(model.parent,cam);
     return renderer.domElement.toDataURL();
    });
    fs.writeFileSync('tmp/71837-stairs'+d+'.png',Buffer.from(detail.split(',')[1],'base64'));
   }
  }
  await set(6);near(await read(),5.8);
  const end=await check(5.8);
  near(end.gap,.01321);
  near(end.outer[1],13.97165);
  assert.ok(await page.isDisabled(out));
  await set(5.7);await check(5.7);
  await click(out);await check(5.8);
  await click(home);await check(-4);
  console.log('PASS extended limit, front slider engagement and return across both stages');
  await set(-5);near(await read(),-4);
  await click('#s71837-dock');await check(-2);
  await click(home);await check(-4);
  await click('#s71837-dock');await check(-2);
  await set(0);
  // Limit the software rasterizer's workload during high-frequency input.
  // CSS viewport, hit testing and all scene geometry remain full size.
  await page.evaluate(()=>{
   const {renderer,model}=window.__docksDebug;
   renderer.setPixelRatio(.25);
   const draw=renderer.render;
   renderer.render=()=>model.updateMatrixWorld(true);
   try{for(let i=0;i<20;i++){
    document.querySelector('#s71837-out').click();
    if(document.querySelector('#s71837-travel').value!=='5.8')throw Error('failed trip '+i);
    window.checkWorkshop(5.8);
    document.querySelector('#s71837-home').click();
    if(document.querySelector('#s71837-travel').value!=='-4')throw Error('failed retract '+i);
    window.checkWorkshop(-4);
    document.querySelector('#s71837-travel').value=0;
    document.querySelector('#s71837-travel').dispatchEvent(new Event('input'));
    window.checkWorkshop(0);
   }}finally{renderer.render=draw}
  });
  await check(0);
  console.log('PASS 20 round trips, both clamps, 315 driven parts and 2917 fixed parts');
  for(const [id,p,m] of [['platform',1,0],['mech',0,1]]){
   await set(id==='platform'?2.475:-3);
   const button='[data-joint="'+id+'"]';
   await click(button);
   assert.ok(await page.isDisabled(travel));near(await read(),0);
   await click(out);await set(3);
   near(await read(),0);await check(0,p,m);
   await click(button);
   assert.ok(await page.isEnabled(travel));await check(0);
   await set(1);await click('#dock-solo');
   assert.ok(await page.isDisabled(travel));near(await read(),0);
   await click('#dock-back');await check(0);
   assert.ok(await page.isEnabled(travel));
  }
  await set(5.8);await click('[data-joint="platform"]');
  await check(0,1,0);near(await read(),0);
  await click('[data-joint="platform"]');await check(0);
  console.log('PASS half-travel detachment, solo and relink of both modules');
  await page.locator(out).tap();await check(5.8);
  await page.locator(home).tap();await check(-4);await set(0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  // Stop the real animation after a controlled interval. Software rendering
  // can take longer than a trip, so advance the browser clock explicitly.
  const now=Date.now();
  await page.clock.install({time:new Date(now)});
  await page.clock.pauseAt(new Date(now+60000));
  await click(out);
  await page.clock.fastForward(750);
  await click(pause);
  const mid=await read();assert.ok(mid>0&&mid<5.8);
  await page.clock.fastForward(3500);near(await read(),mid);
  await click(out);await page.clock.fastForward(400);assert.ok(await read()>mid);
  await click(home);await page.clock.fastForward(3500);
  await check(-4);
  await click(out);await page.clock.fastForward(530);
  const startOut=await read();assert.ok(startOut>-4&&startOut<-2);near(await actualTravel(),startOut,.00051);await check(await actualTravel());
  await click(home);await page.clock.fastForward(1500);
  await check(-4);await page.clock.resume();
  await click('#dock-reset');await check(0);
  await page.emulateMedia({reducedMotion:'reduce'});
  console.log('PASS touch controls, pause and animated reversal');
  // Project the outside face of the wheel and trace a full turn plus 45°.
  const wheel=await page.evaluate(()=>{
   const {parts,camera,spec}=window.__docksDebug;
   const p=parts.get(2004),u=p.position.clone().set(1,0,1).normalize();
   const origin=p.getWorldPosition(p.position.clone()).addScaledVector(u,.5*spec.stud);
   const project=v=>{v.project(camera);return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2]};
   return Array.from({length:19},(_,i)=>{
    const v=u.clone().set(0,1.09*spec.stud,0).applyAxisAngle(u,-Math.PI*i/8);
    return project(origin.clone().add(v));
   });
  });
  const mouse=page.mouse;
  await mouse.move(...wheel[0]);await mouse.down();
  for(let i=1;i<wheel.length;i++){
   await mouse.move(...wheel[i]);
   if(i===4||i===16||i===18)near(await read(),i/4,.06);
  }
  await mouse.move(...wheel[16]);await mouse.up();
  const released=await read();near(released,4,.06);
  await mouse.move(600,450);near(await read(),released);
  await mouse.dblclick(600,450);await check(0);near(await read(),0);
  console.log('PASS wheel drag across a revolution, reverse, release, double-click reset');
  async function dragEdge(){
   const from=await page.evaluate(()=>{
    const {parts,camera,spec}=window.__docksDebug;
    const p=parts.get(1972),origin=p.getWorldPosition(p.position.clone());
    return [0,1.5,.65].map(d=>{
     const v=origin.clone().addScaledVector(origin.clone().set(1,0,1).normalize(),spec.stud*d).project(camera);
     return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
    });
   });
   await mouse.move(...from[0]);await mouse.down();
   await mouse.move(...from[1]);const first=await read();
   await mouse.move(...from[2]);await mouse.up();const last=await read();
   assert.ok(first>1&&first<2&&last>0&&last<first,JSON.stringify({from,first,last}));
   await mouse.move(600,450);near(await read(),last);
  }
  await dragEdge();
  await set(-3);await mouse.dblclick(600,450);await check(0);
  await click('#dock-reset');await check(0);
  await page.click('#explore-enter');
  await page.waitForFunction(()=>document.body.dataset.exploring==='third'&&document.pointerLockElement);
  await mouse.down({button:'middle'});await mouse.up({button:'middle'});
  await page.waitForFunction(()=>!document.pointerLockElement);
  await page.waitForFunction(()=>{const {parts,camera}=window.__docksDebug,p=parts.get(1972);const v=p.getWorldPosition(p.position.clone()).project(camera);return Math.abs(v.x)<1&&Math.abs(v.y)<1},null,{timeout:10000});
  await dragEdge();
  assert.equal(await page.getAttribute('body','data-dock-open'),'');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.body.dataset.exploring);
  await click('#dock-reset');await check(0);
  console.log('PASS platform drag and reverse in overview and exploration');
  assert.deepEqual(errors,[]);
  await page.close();
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
