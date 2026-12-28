// Run after district.package('70657') and gallery.py. Uses a fresh offline
// browser context, leaving real browser settings and user bindings untouched.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const offline=path=>pathToFileURL(path).href;
const errors=[];
const view={width:1360,height:870};
async function setup(browser,height=view.height){
 const page=await browser.newPage({viewport:{...view,height},offline:true});
 page.setDefaultTimeout(25000);
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,240))});
 page.on('dialog',d=>d.accept());
 return page;
}
async function loaded(f){
 await f.waitForSelector('body[data-loaded="full"]');
 assert.equal(await f.locator('body').getAttribute('data-stickers'),'56');
 await f.evaluate(()=>{
  const {model,parts}=window.__docksDebug;
  model.updateMatrixWorld(true);
  window.initial=new Map();
  for(const [ref,p] of parts){
   initial.set(p,{ref,m:p.matrixWorld.clone()});
   for(const c of p.children)if(c.userData.stickerPlane)initial.set(c,{ref,m:c.matrixWorld.clone()});
  }
 });
}
async function verify(f,refs=[],deg=0,pivot=[],axis=[]){
 // Compare the complete world matrix of every brick AND every sticker with
 // the analytic rigid transform; never treat a successful render as proof.
 const info=await f.evaluate(({refs,deg,pivot,axis})=>{
  const {model}=window.__docksDebug;
  model.updateMatrixWorld(true);
  const m=model.matrix.clone().identity();
  if(deg){
   const v=model.position.clone().set(...pivot).multiplyScalar(.32);
   const dir=model.position.clone().set(...axis).normalize();
   m.makeTranslation(v).multiply(m.clone().makeRotationAxis(dir,deg*Math.PI/180)).multiply(m.clone().makeTranslation(v.negate()));
  }
  const bad=[];let changed=0;
  for(const [p,{ref,m:before}] of initial){
   const expected=refs.includes(ref)?m.clone().multiply(before):before;
   if(!before.equals(p.matrixWorld))changed++;
   if(p.matrixWorld.elements.some((x,i)=>!Number.isFinite(x)||Math.abs(x-expected.elements[i])>1e-6))bad.push(ref);
  }
  return {bad:bad.slice(0,15),changed,size:initial.size};
 },{refs,deg,pivot,axis});
 assert.equal(info.size,3516);assert.deepEqual(info.bad,[]);
 if(!deg)assert.equal(info.changed,0);else assert.ok(info.changed>=refs.length);
}
async function download(page,f,button='#edit-export'){
 const [dl]=await Promise.all([page.waitForEvent('download'),f.click(button)]);
 return JSON.parse(fs.readFileSync(await dl.path(),'utf8'));
}
async function upload(f,data){
 await f.setInputFiles('#edit-file',{name:'docks.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
 await f.waitForFunction(()=>/已导入|导入失败/.test(document.querySelector('#edit-help').textContent));
}
async function waitPlay(f){
 await f.waitForSelector('#mech-list button[aria-busy=true]',{state:'detached'});
}
async function standalone(browser){
 const page=await setup(browser);
 const click=id=>page.click('#'+id);
 const pick=(x,y)=>page.mouse.click(x,y);
 const count=async n=>assert.equal(await page.locator('#edit-parts button').count(),n);
 const waitPose=()=>page.waitForSelector('body[data-dock-pose="ready"]');
 const waitAngle=deg=>page.waitForFunction(d=>!document.querySelector('#edit-try[aria-busy=true]')&&document.querySelector('#edit-readout').textContent===d+'°',deg);
 await page.goto(offline('70657-逐件版.html'));
 await loaded(page);
 assert.equal(await page.locator('#mech-list button').count(),0);
 await click('edit-open');
 await page.selectOption('#edit-library','-2');
 await count(2);await click('edit-try');await waitAngle(-90);
 const demo=JSON.parse(fs.readFileSync('model-lab/districts/70657-door-example.json')).mechanisms[0];
 await verify(page,demo.refs,demo.angleDeg,demo.pivot,demo.axis);
 await page.mouse.move(400,4);await page.screenshot({path:'tmp/docks-demo-test.png'});
 await page.selectOption('#edit-library','-1');await click('home');await verify(page);
 await pick(630,372);await count(1);
 await click('edit-focus');await pick(960,459);await count(2);
 await pick(960,459);await count(1);await click('edit-undo');await count(2);
 await click('edit-clear');await count(0);await page.keyboard.press('Control+z');await count(2);
 await click('edit-hide');await pick(650,291);await page.keyboard.press('Escape');
 assert.ok(await page.locator('#edit-show').isEnabled());
 await click('edit-show');
 const partial=await download(page,page);
 assert.deepEqual(partial.draft.refs,[1196,1197]);assert.equal(partial.draft.pivot,null);
 await click('edit-only');
 assert.equal(await page.evaluate(()=>[...__docksDebug.parts.values()].filter(p=>p.visible).length),2);
 const hinge=await page.evaluate(()=>{
  const {camera}=window.__docksDebug;
  // Centre of the top pin on the 60623 door. Use its projection for a
  // real pointer click; the editor must find the actual circular rim.
  const v=camera.position.clone().set(-22.63661,27,-2.23762).multiplyScalar(.32).project(camera);
  return [(v.x+1)*innerWidth/2,(1-v.y)*innerHeight/2];
 });
 await page.selectOption('#edit-snap','ring');await click('edit-a');await pick(...hinge);
 const hingeXYZ=await page.locator('#edit-point-a input').evaluateAll(ns=>ns.map(n=>Number(n.value)));
 assert.ok(Math.abs(hingeXYZ[0]+22.63661)<.001&&Math.abs(hingeXYZ[2]+2.23762)<.001,JSON.stringify(hingeXYZ));
 await click('edit-show');
 await page.fill('#edit-name','茶室门');
 await click('edit-reverse');await click('edit-try');await waitAngle(-90);
 const trial=await download(page,page);
 const {refs,pivot}=trial.draft;
 await verify(page,refs,-90,pivot,[0,1,0]);
 await page.mouse.move(400,4);
 await page.screenshot({path:'tmp/docks-trial-test.png'});
 await click('edit-zero');await verify(page);
 // A reference point may be on a completely different, fixed brick.
 await page.selectOption('#edit-snap','surface');await click('edit-b');await pick(1120,318);
 await count(2);
 await page.locator('#edit-slide').press('ArrowRight');
 const ab=await download(page,page);
 assert.equal(ab.draft.direction,'ab');assert.equal(ab.draft.angleDeg,1);
 const axis=ab.draft.b.map((v,i)=>v-pivot[i]);
 await verify(page,refs,1,pivot,axis);
 await click('edit-zero');await verify(page);
 await page.click('[data-axis="y"]');
 await page.fill('#edit-angle','-90');await click('edit-save');
 await verify(page);
 assert.equal(await page.locator('#mech-list button').count(),1);
 await page.click('#mech-list button');await waitPlay(page);
 await verify(page,refs,-90,pivot,[0,1,0]);
 assert.ok(await page.locator('#dock-reset').isEnabled());
 await click('dock-reset');await waitPose();await verify(page);
 await page.reload();await loaded(page);
 assert.equal(await page.locator('#mech-list button').count(),1);
 await pick(612,373);await waitPlay(page);await verify(page,refs,-90,pivot,[0,1,0]);
 await click('edit-open');await verify(page);
 const data=await download(page,page);
 fs.writeFileSync('tmp/docks-example.json',JSON.stringify(data,null,2));
 assert.deepEqual(data.mechanisms[0].refs,[1196,1197]);
 assert.equal(data.mechanisms[0].angleDeg,-90);assert.ok(!data.draft);
 await page.selectOption('#edit-library','0');await count(2);
 await page.fill('#edit-name','测试');await click('edit-save');
 assert.equal(await page.locator('#mech-list button').textContent(),'测试');
 await click('edit-open');await page.selectOption('#edit-library','0');
 await click('edit-delete');assert.equal(await page.locator('#mech-list button').count(),0);
 await click('edit-open');await upload(page,partial);await count(2);
 await click('edit-exit');await click('edit-open');
 await upload(page,{...data,set:'OTHER'});
 assert.match(await page.locator('#edit-help').innerText(),/导入失败/);
 await click('edit-exit');await click('edit-open');await upload(page,data);
 assert.equal(await page.locator('#edit-library option').count(),2);
 await click('edit-exit');
 console.log('Door + handle, ring centre, oblique A/B, undo, hide, restore, save, reload, playback, import/export and deletion passed');
 // Use a sticker-bearing sign as a disposable rotation fixture, never a preset.
 await click('edit-open');await pick(719,378);await count(1);
 await page.selectOption('#edit-snap','center');await click('edit-a');await pick(719,378);
 await page.click('[data-axis="x"]');await page.selectOption('#edit-type','spin');
 await page.fill('#edit-name','贴纸测试');await page.fill('#edit-angle','45');await click('edit-save');
 const backup=await download(page,page,'#edit-backup');
 assert.equal(backup.mechanisms.length,2);
 const sign=backup.mechanisms[1];
 assert.ok(await page.evaluate(ref=>__docksDebug.parts.get(ref).children.some(c=>c.userData.stickerPlane),sign.refs[0]));
 for(const angle of [45,90]){
  await page.locator('#mech-list button').nth(1).click();await waitPlay(page);
  await verify(page,sign.refs,angle,sign.pivot,sign.axis);
 }
 await click('dock-reset');await waitPose();await verify(page);
 await click('dock-open');await waitPose();
 assert.equal((await page.locator('body').getAttribute('data-dock-open')).split(',').length,10);
 await click('dock-reset');await waitPose();await verify(page);
 console.log('Optional demo, two saved actions, repeated spin with sticker and all module transforms passed');
 await page.click('[data-joint="tea"]');await waitPose();
 assert.equal(await page.locator('body').getAttribute('data-dock-open'),'tea');
 await click('dock-solo');await waitPose();
 await click('edit-open');await page.selectOption('#edit-library','0');
 await click('edit-try');await waitAngle(-90);
 await click('edit-exit');
 assert.equal(await page.locator('body').getAttribute('data-dock-solo'),'tea');
 await click('dock-reset');await waitPose();await verify(page);
 await click('boat-free');
 const camera=()=>page.evaluate(()=>window.__docksDebug.camera.position.toArray());
 const cam=await camera();
 const boat=()=>page.evaluate(()=>window.__docksDebug.parts.get(60).matrixWorld.toArray());
 const initial=await boat();
 await page.mouse.move(617,604);await page.mouse.wheel(0,75);await page.waitForTimeout(350);
 const turned=await boat();
 assert.notDeepEqual(turned.slice(0,12),initial.slice(0,12));
 assert.deepEqual(await camera(),cam);
 await page.mouse.move(617,604);await page.mouse.down();await page.mouse.move(664,616,{steps:4});await page.mouse.up();
 assert.notDeepEqual((await boat()).slice(12,15),turned.slice(12,15));
 await click('dock-reset');await waitPose();await verify(page);
 await page.mouse.move(950,425);await page.mouse.down({button:'middle'});await page.mouse.move(880,480,{steps:3});await page.mouse.up({button:'middle'});
 assert.notDeepEqual(await camera(),cam);
 await page.close();
 console.log('Room isolation, boat yaw without zoom, translation, reset and middle mouse passed');
 return data;
}
async function gallery(browser,data){
 const page=await setup(browser,view.height+41);
 await page.goto(offline('五套街景-逐件版.html')+'#70657');
 const get=async()=>{await page.waitForSelector('iframe');const f=await page.locator('iframe').elementHandle();return f.contentFrame()};
 let frame=await get();
 await loaded(frame);await frame.click('#edit-open');
 await upload(frame,data);await frame.click('#edit-exit');
 assert.equal(await frame.locator('#mech-list button').count(),1);
 await page.reload();frame=await get();await loaded(frame);
 assert.equal(await frame.locator('#mech-list button').count(),1);
 await frame.click('#mech-list button');await waitPlay(frame);
 const d=data.mechanisms[0];await verify(frame,d.refs,d.angleDeg,d.pivot,d.axis);
 await frame.click('#edit-open');await verify(frame);
 const restored=await download(page,frame);
 assert.deepEqual(restored,data);
 await page.setViewportSize({width:390,height:820});
 assert.ok(await frame.evaluate(()=>document.querySelector('#dock-panel').scrollWidth<=document.querySelector('#dock-panel').clientWidth+1));
 await page.close();console.log('Offline gallery import, storage across reload, playback, export and narrow layout passed');
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const data=await standalone(browser);
  await gallery(browser,data);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
