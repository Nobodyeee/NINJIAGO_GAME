// Run from the repository root against the self-contained pages in an offline profile.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const errors=[];
const snapshot=page=>page.evaluate(()=>{
 const {camera,model,spec}=window.__docksDebug;
 const walker=model.parent.getObjectByName('street-walker');
 const pieces=[];
 walker?.traverseVisible(o=>{if(o.isMesh&&o.material.visible&&o.material.opacity===1)pieces.push(o.name)});
 return {feet:walker?.position.toArray().map(n=>n/spec.stud),visible:walker?.visible,pieces,fov:camera.fov,
  eye:camera.position.toArray().map(n=>n/spec.stud),angle:camera.quaternion.toArray(),
  view:document.body.dataset.exploring,travel:document.body.dataset.travel,
  rooms:document.body.dataset.dockOpen,offset:camera.view?.enabled};
});
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
async function waitView(page,first){
 await page.waitForFunction(fov=>window.__docksDebug.camera.fov===fov,first?74:61,{timeout:18000});
}
async function recordSwitch(page,first){
 // Sample on animation frames, so even a slow software renderer has to
 // display intermediate camera positions and fields of view.
 await page.evaluate(()=>{
  const {camera}=window.__docksDebug;
  window.framesSeen=[];
  window.sampleView=()=>{
   window.framesSeen.push([camera.fov,...camera.position.toArray()]);
   window.viewFrame=requestAnimationFrame(window.sampleView);
  };
  window.sampleView();
 });
 await page.keyboard.press('v');
 await waitView(page,first);
 const frames=await page.evaluate(()=>{
  cancelAnimationFrame(window.viewFrame);
  return [...window.framesSeen,[window.__docksDebug.camera.fov,...window.__docksDebug.camera.position.toArray()]];
 });
 assert.ok(new Set(frames.map(f=>f[0])).size>=5,'interpolate FOV');
 assert.ok(new Set(frames.map(f=>f.slice(1).join(','))).size>=5,'interpolate camera travel');
 assert.ok(frames.slice(1).every(([fov],i)=>first?fov>=frames[i][0]:fov<=frames[i][0]));
}
async function checkLock(scope,expected){
 const aim=scope.locator('#explore-aim');
 await aim.waitFor({state:expected?'visible':'hidden',timeout:8000});
 const actual=await scope.locator('canvas').first().evaluate(canvas=>({
  locked:document.pointerLockElement===canvas,hidden:getComputedStyle(canvas).cursor==='none'
 }));
 assert.deepEqual(actual,{locked:expected,hidden:expected});
}
async function middle(page,expected,scope=page){
 await page.mouse.down({button:'middle'});
 await page.mouse.up({button:'middle'});
 await checkLock(scope,expected);
}
const settle=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
async function load(page,code){
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(code+'.html').href);
 await page.waitForSelector('body[data-loaded="full"]');
}
async function testSet(ctx,code){
 const page=await ctx.newPage();
 try{
  await load(page,code);
  const initial=await snapshot(page);
  await page.click('#explore-enter');
  await checkLock(page,true);
  const third=await snapshot(page);
  assert.equal(third.view,'third');
  assert.equal(third.visible,true,code+' blocked starting camera');
  const head=await page.evaluate(()=>{
   const {camera,model,spec}=window.__docksDebug;
   const p=model.parent.getObjectByName('street-walker').position.clone();
   p.y+=4.2*spec.stud;
   return p.project(camera).x;
  });
  assert.ok(head<-.1&&head>-.7,code+' character should be clear of the centre reticle');
  assert.equal(third.offset,false);
  assert.equal(third.travel,'walk');
  await recordSwitch(page,true);
  const first=await snapshot(page);
  assert.equal(first.view,'first');
  assert.equal(first.visible,true);
  assert.ok(['973','3818','3819','3816c','3817c'].every(id=>first.pieces.includes(id)));
  assert.equal(first.pieces.filter(id=>id==='3820').length,2);
  assert.ok(!first.pieces.includes('3626c')&&!first.pieces.includes('20597'));
  assert.ok(third.pieces.includes('3626c')&&third.pieces.includes('20597'));
  assert.deepEqual(first.feet,third.feet);
  assert.ok(Math.abs(first.eye[1]-first.feet[1]-4.2)<1e-5);
  assert.ok(Math.abs(Math.hypot(first.eye[0]-first.feet[0],first.eye[2]-first.feet[2])-.5)<1e-5);
  if(code==='70657'){
   const hands=await page.evaluate(()=>{
    const {camera,model}=window.__docksDebug;
    const visible=[];
    model.parent.getObjectByName('street-walker').traverseVisible(o=>{
     if(o.name!=='3820')return;
     const pos=o.geometry.attributes.position,p=o.position.clone();
     let count=0;
     for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld).project(camera);
      if(Math.abs(p.x)<1&&Math.abs(p.z)<1&&p.y<0&&p.y>-1)count++;
     }
     visible.push(count);
    });
    return visible;
   });
   assert.ok(hands.length===2&&hands.every(n=>n>10),'both hands in the lower field of view');
  }
  await page.keyboard.down('w');
  await page.waitForFunction(start=>{
   const {model,spec}=window.__docksDebug;
   const xyz=model.parent.getObjectByName('street-walker').position.toArray();
   const walker=model.parent.getObjectByName('street-walker');
   const a=walker.getObjectByName('3818').parent.rotation.x;
   const b=walker.getObjectByName('3819').parent.rotation.x;
   return Math.hypot(...xyz.map((v,i)=>v/spec.stud-start[i]))>.25&&Math.abs(a-b)>.02&&
    Math.abs(walker.getObjectByName('3816c').parent.rotation.x)>.02;
  },first.feet,{timeout:18000});
  await page.keyboard.up('w');
  await page.keyboard.press('r');
  await recordSwitch(page,false);
  assert.ok(distance((await snapshot(page)).eye,third.eye)<1e-5);
  assert.equal((await snapshot(page)).rooms,'');
  await page.keyboard.press('r');
  assert.deepEqual((await snapshot(page)).feet,third.feet);
  if(code==='70657'){
   await page.mouse.move(360,246);
   await page.waitForFunction(q=>window.__docksDebug.camera.quaternion.toArray().some((v,i)=>Math.abs(q[i]-v)>.03),third.angle);
   await middle(page,false);
   const free=await snapshot(page);
   assert.equal(free.view,'third');
   await page.mouse.move(486,220);
   await settle(page);
   assert.deepEqual((await snapshot(page)).angle,free.angle);
   await page.click('#explore-view');
   assert.equal((await snapshot(page)).view,'first');
   await checkLock(page,false);
   await page.click('#explore-view');
   await waitView(page,false);
   await middle(page,true);
   assert.deepEqual((await snapshot(page)).angle,free.angle);
   await page.mouse.move(300,200);
   await settle(page);
   assert.ok(distance((await snapshot(page)).angle,free.angle)>.03);
   console.log('PASS auto lock, hands-free mouse look, middle toggle over canvas and toolbar');
   await page.keyboard.press('r');
   await page.keyboard.press('Space');
   await page.waitForFunction(y=>window.__docksDebug.model.parent.getObjectByName('street-walker').position.y/.32>y+.15,third.feet[1]);
   await page.keyboard.press('r');
   await page.keyboard.press('f');
   assert.equal((await snapshot(page)).travel,'fly');
   await page.keyboard.down('Space');
   await page.waitForFunction(y=>window.__docksDebug.model.parent.getObjectByName('street-walker').position.y/.32>y+.45,third.feet[1]);
   await page.keyboard.up('Space');
   await page.keyboard.press('r');
   await page.keyboard.press('v');
   await waitView(page,true);
   // Aim straight at the chicken. Pointer lock freezes the DOM coordinates
   // at the toolbar, so a hit here proves we use the centre ray.
   const rotation=()=>page.evaluate(()=>[3357,3366].map(id=>window.__docksDebug.parts.get(id).quaternion.toArray()));
   const before=await rotation();
   const [dx,dy]=await page.evaluate(()=>{
    const {parts,camera}=window.__docksDebug;
    const p=parts.get(3357);
    const to=p.geometry.boundingBox.getCenter(p.position.clone()).applyMatrix4(p.matrixWorld).sub(camera.position).normalize();
    const from=camera.getWorldDirection(p.position.clone());
    return [Math.round((Math.atan2(to.x,-to.z)-Math.atan2(from.x,-from.z))/.003),
     Math.round((Math.asin(from.y)-Math.asin(to.y))/.003)];
   });
   await page.mouse.move(300+dx,200+dy);
   await page.waitForFunction(()=>document.querySelector('#dock-label:not([hidden])')?.textContent.startsWith('烤鸡'),null,{timeout:8000});
   const aimed=await snapshot(page);
   await page.mouse.down();await page.mouse.move(338+dx,221+dy);await page.mouse.up();
   await settle(page);
   const dragged=await rotation();
   assert.ok(dragged.every((q,i)=>distance(q,before[i])>.001));
   assert.deepEqual((await snapshot(page)).angle,aimed.angle);
   await checkLock(page,true);
   await middle(page,false);
   await page.keyboard.press('r');
   // The same mechanism can still be dragged using the free cursor.
   const surface=await page.evaluate(()=>{
    const {parts,camera}=window.__docksDebug;
    const p=parts.get(3357);
    const v=p.geometry.boundingBox.getCenter(p.position.clone()).applyMatrix4(p.matrixWorld).project(camera);
    return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
   });
   await page.mouse.move(...surface);
   await page.waitForFunction(()=>document.querySelector('#dock-label:not([hidden])')?.textContent.startsWith('烤鸡'),null,{timeout:8000});
   await page.mouse.down();await page.mouse.move(surface[0]+38,surface[1]+21);await page.mouse.up();
   const after=await rotation();
   assert.ok(after.every((q,i)=>distance(q,dragged[i])>.001));
   await page.keyboard.press('Escape');
   assert.deepEqual(await rotation(),after);
   await page.mouse.dblclick(300,312);
   assert.deepEqual(await rotation(),before);
   console.log('PASS mouse look, jump, flight, first-person mechanism, preserved pose, full reset');
   await page.click('#explore-pick');
   assert.ok(await page.locator('body[data-picking-start]').count());
   const xy=await page.evaluate(()=>{
    const {camera,spec}=window.__docksDebug;
    const v=camera.position.clone().set(8,2,12).multiplyScalar(spec.stud).project(camera);
    return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
   });
   await page.mouse.click(...xy);
   const picked=await snapshot(page);
   assert.equal(picked.view,'third',await page.textContent('#explore-status'));
   await checkLock(page,true);
   assert.ok(Math.abs(picked.feet[0]-8)<2);
   await page.mouse.dblclick(325,312);
   assert.equal((await snapshot(page)).view,undefined);
   console.log('PASS choose start on the pier and double-click to exit');
  }else await page.keyboard.press('Escape');
  await checkLock(page,false);
  const last=await snapshot(page);
  assert.equal(last.view,undefined);assert.equal(last.feet,undefined);
  assert.equal(last.rooms,'');
  assert.ok(distance(initial.eye,last.eye)<1e-4);
  assert.ok(await page.isVisible('#explore-enter'));
  console.log('PASS',code,'minifigure height, camera switch, walk, return and exit');
 }finally{await page.close()}
}
async function unavailable(ctx){
 const page=await ctx.newPage();
 try{
  await load(page,'70657');
  await page.evaluate(()=>{
   const canvas=document.querySelector('canvas');
   canvas.requestPointerLock=()=>Promise.reject(new DOMException('Denied','NotAllowedError'));
  });
  await page.click('#explore-enter');
  await page.waitForSelector('#explore-status:not([hidden])');
  await checkLock(page,false);
  const start=await snapshot(page);
  await page.mouse.move(260,240);
  await page.mouse.down({button:'right'});await page.mouse.move(387,210);await page.mouse.up({button:'right'});
  await settle(page);
  const free=await snapshot(page);
  assert.ok(distance(free.angle,start.angle)>.02);
  await page.evaluate(()=>delete document.querySelector('canvas').requestPointerLock);
  await middle(page,true);
  await page.evaluate(()=>document.exitPointerLock());
  await page.waitForSelector('#explore-enter');
  await checkLock(page,false);
  assert.equal((await snapshot(page)).view,undefined);
  console.log('PASS denied lock fallback, retry and browser-initiated unlock');
 }finally{await page.close()}
}
async function touch(browser){
 const page=await browser.newPage({offline:true,viewport:{width:390,height:800},hasTouch:true,isMobile:true});
 try{
  await load(page,'70657');
  await page.tap('#explore-enter');
  await checkLock(page,false);
  assert.ok(await page.isVisible('#explore-stick'));
  const client=await page.context().newCDPSession(page);
  const contact=(type,x,y)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]});
  const start=await snapshot(page);
  await contact('touchStart',130,390);await contact('touchMove',270,410);await contact('touchEnd');
  await settle(page);
  assert.ok(distance((await snapshot(page)).angle,start.angle)>.03);
  await page.tap('#explore-home');
  await page.tap('#explore-view');
  await waitView(page,true);
  assert.equal((await snapshot(page)).pieces.filter(id=>id==='3820').length,2);
  await page.tap('#explore-view');
  await waitView(page,false);
  const stick=await page.locator('#explore-stick').boundingBox();
  await contact('touchStart',stick.x+52,stick.y+23);
  await page.waitForFunction(f=>{
   const {model,spec}=window.__docksDebug;
   const p=model.parent.getObjectByName('street-walker').position.toArray();
   return Math.hypot(...p.map((n,i)=>n/spec.stud-f[i]))>.25;
  },start.feet,{timeout:8000});
  await contact('touchEnd');
  await page.tap('#explore-exit');
  assert.equal((await snapshot(page)).view,undefined);
  console.log('PASS touch entry, swipe, joystick and exit without mouse lock');
 }finally{await page.close()}
}
// Exercise pointer lock in the shipped file, including a spurious jump on lock.
async function mouseLook(ctx){
 const page=await ctx.newPage();
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL('五套街景.html').href+'#70657');
  const f=await (await page.waitForSelector('iframe')).contentFrame();
  await f.waitForSelector('body[data-loaded="full"]',{timeout:60000});
  await f.evaluate(()=>{
   const canvas=document.querySelector('canvas'),{camera}=window.__docksDebug;
   window.lookAngle=()=>{
    const v=camera.getWorldDirection(camera.position.clone());
    return [Math.atan2(v.x,-v.z),Math.asin(v.y)];
   };
   window.mouseDelta=(x,y)=>canvas.dispatchEvent(new MouseEvent('mousemove',{
    bubbles:true,movementX:x,movementY:y,clientX:420,clientY:260
   }));
   document.addEventListener('pointerlockchange',()=>{
    if(document.pointerLockElement!==canvas)return;
    window.beforeLockMotion=lookAngle();mouseDelta(0,-560);
   });
  });
  const checkEntry=async()=>{
   await checkLock(f,true);await settle(f);
   const diff=await f.evaluate(()=>lookAngle()[1]-beforeLockMotion[1]);
   assert.ok(Math.abs(diff)<1e-5,'unexpected tilt on lock: '+diff);
  };
  await f.click('#explore-enter');await checkEntry();
  await page.keyboard.press('v');await waitView(f,true);
  const delta=async events=>f.evaluate(async events=>{
   const start=lookAngle();
   for(const [x,y] of events)mouseDelta(x,y);
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   return lookAngle().map((v,i)=>v-start[i]);
  },events);
  const near=(value,goal)=>assert.ok(Math.abs(value-goal)<1e-5,`${value} vs ${goal}`);
  const [yaw,pitch]=await delta([[6,-2],[7,-480],[4,1]]);
  near(yaw,17*.003);near(pitch,.003);
  const [turn,tilt]=await delta(Array.from({length:12},()=>[27,-9]));
  near(turn,324*.003);near(tilt,108*.003);
  const sweep=await f.evaluate(async()=>{
   const canvas=document.querySelector('canvas');
   const start=lookAngle();
   const pointer=new PointerEvent('pointermove',{bubbles:true,pointerType:'mouse',movementX:30,movementY:180});
   const mouse=new MouseEvent('mousemove',{bubbles:true,movementX:30,movementY:180});
   Object.defineProperty(mouse,'timeStamp',{value:pointer.timeStamp});
   pointer.getCoalescedEvents=()=>Array.from({length:10},()=>({timeStamp:pointer.timeStamp,movementX:3,movementY:18}));
   canvas.dispatchEvent(pointer);canvas.dispatchEvent(mouse);
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   return lookAngle().map((v,i)=>v-start[i]);
  });
  near(sweep[0],30*.003);near(sweep[1],-180*.003);
  await middle(page,false,f);await middle(page,true,f);await checkEntry();
  console.log('PASS locked mouse look, large vertical spikes, continuous motion and relock');
 }finally{await page.close()}
}
async function gallery(ctx){
 const page=await ctx.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL('index.html').href+'#70657');
 await page.waitForURL(/#70657$/);
 const frame=page.frameLocator('iframe');
 await frame.locator('body[data-loaded="full"]').waitFor({timeout:60000});
 await frame.locator('#explore-enter').click();
 await checkLock(frame,true);
 await page.keyboard.press('v');
 assert.equal(await frame.locator('body').getAttribute('data-exploring'),'first');
 await page.keyboard.press('Escape');
 await checkLock(frame,false);
 await page.click('#back');
 assert.equal(await page.locator('a[href="#builder"]').count(),0);
 await page.click('a[href="#home"]');
 await frame.locator('#go-build').click();
 await page.waitForURL(/#builder$/);
 await frame.locator('body[data-loaded="full"]').waitFor({timeout:75000});
 assert.equal(await page.locator('#back').count(),0);
 assert.equal(await frame.locator('#daylight').count(),0);
 await frame.locator('#rotate').click();
 const layout=await frame.locator('#selected').textContent();
 await frame.locator('#preview').click();
 await frame.locator('#split').click();
 await frame.locator('#explore-enter').click({timeout:60000});
 await checkLock(frame,true);
 await middle(page,false,frame);
 await middle(page,true,frame);
 assert.equal(await frame.locator('body').getAttribute('data-exploring'),'third');
 await page.keyboard.press('v');await page.keyboard.press('f');await page.keyboard.press('r');
 assert.equal(await frame.locator('body').getAttribute('data-exploring'),'first');
 assert.equal(await frame.locator('body').getAttribute('data-travel'),'walk');
 await page.keyboard.press('Escape');
 await checkLock(frame,false);
 assert.equal(await frame.locator('#selected').textContent(),layout);
 assert.equal(await frame.locator('body').getAttribute('data-spread'),'closed');
 assert.ok(!await frame.locator('#rotate').isVisible());
 await frame.locator('#build').click();
 assert.ok(await frame.locator('#rotate').isVisible());
 await page.close();
 console.log('PASS index, gallery, exploration in rotated custom layout and restore');
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const ctx=await browser.newContext({offline:true,reducedMotion:'reduce',viewport:{width:850,height:586}});
  for(const code of process.argv.length>2?process.argv.slice(2):['70657','70620','71741','71799','71837','gallery','mouse','unavailable','touch']){
   if(code==='mouse')await mouseLook(ctx);
   else if(code==='gallery')await gallery(ctx);
   else if(code==='unavailable')await unavailable(ctx);
   else if(code==='touch')await touch(browser);
   else await testSet(ctx,code);
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e,errors);process.exitCode=1});
