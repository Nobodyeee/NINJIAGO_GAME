// Run from the repository root against the self-contained pages in an offline profile.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const errors=[];
const snapshot=page=>page.evaluate(()=>{
 const {camera,model,spec}=window.__docksDebug;
 const walker=model.parent.getObjectByName('street-walker');
 return {feet:walker?.position.toArray().map(n=>n/spec.stud),visible:walker?.visible,
  eye:camera.position.toArray().map(n=>n/spec.stud),angle:camera.quaternion.toArray(),
  view:document.body.dataset.exploring,travel:document.body.dataset.travel,
  rooms:document.body.dataset.dockOpen,offset:camera.view?.enabled};
});
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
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
  await page.keyboard.press('v');
  const first=await snapshot(page);
  assert.equal(first.view,'first');
  assert.equal(first.visible,false);
  assert.deepEqual(first.feet,third.feet);
  assert.ok(distance(first.eye,first.feet.map((v,i)=>i===1?v+4.2:v))<1e-5);
  await page.keyboard.down('w');
  await page.waitForFunction(start=>{
   const {model,spec}=window.__docksDebug;
   const xyz=model.parent.getObjectByName('street-walker').position.toArray();
   return Math.hypot(...xyz.map((v,i)=>v/spec.stud-start[i]))>.45;
  },first.feet,{timeout:18000});
  await page.keyboard.up('w');
  await page.keyboard.press('v');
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
 await page.click('#back');await page.click('a[href="#builder"]');
 await frame.locator('body[data-loaded="full"]').waitFor({timeout:75000});
 await frame.locator('#rotate').click();
 const layout=await frame.locator('#selected').textContent();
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
 assert.ok(await frame.locator('#rotate').isVisible());
 await page.close();
 console.log('PASS index, gallery, exploration in rotated custom layout and restore');
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const ctx=await browser.newContext({offline:true,reducedMotion:'reduce',viewport:{width:850,height:586}});
  for(const code of process.argv.length>2?process.argv.slice(2):['70657','70620','71741','71799','71837','gallery','unavailable','touch']){
   if(code==='gallery')await gallery(ctx);
   else if(code==='unavailable')await unavailable(ctx);
   else if(code==='touch')await touch(browser);
   else await testSet(ctx,code);
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e,errors);process.exitCode=1});
