const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
 const page=await browser.newPage({offline:true,viewport:{width:1200,height:850},reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL('71799.html').href);
 await page.waitForSelector('body[data-loaded="full"]',{timeout:90000});
 const state=()=>page.evaluate(()=>{
  const {parts,spec}=window.__docksDebug;
  const row=id=>{
   const part=parts.get(id);
   return [...part.position.clone().divideScalar(spec.stud).toArray(),...part.quaternion.toArray()];
  };
  return {door:row(4840),handle:row(4841),fixed:[4839,2182,2046].map(row)};
 });
 const button=page.locator('#door71799-toggle');
 const click=()=>button.dispatchEvent('click');
 const home=await state();
 assert.ok(await button.isEnabled());
 await click();
 const open=await state();
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,[a,b].join(' vs '));
 open.door.slice(0,3).forEach((x,i)=>near(x,home.door[i]));
 near(open.handle[0],home.door[0]-(home.handle[2]-home.door[2]));
 near(open.handle[2],home.door[2]+home.handle[0]-home.door[0]);
 near(open.handle[1],home.handle[1]);
 assert.deepEqual(open.fixed,home.fixed);
 await click();assert.deepEqual(await state(),home);
 // Use a real pointer on the outside face of the closed door above the lower landing.
 const [start,end]=await page.evaluate(()=>{
  const {model,parts,spec,camera}=window.__docksDebug;
  model.updateMatrixWorld(true);
  const part=parts.get(4840),u=spec.stud;
  const world=(x,y,z)=>part.parent.localToWorld(part.position.clone().add(part.position.clone().set(x*u,y*u,z*u)));
  camera.position.copy(world(-4,-1.4,-2.5));camera.lookAt(world(0,-3.5,-2.5));camera.updateMatrixWorld(true);
  return [world(-.2,-3.5,-2.5),world(1.55,-3.5,-1.95)].map(p=>{
   p.project(camera);return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2];
  });
 });
 await page.mouse.move(...start);await page.mouse.down();
 await page.mouse.move(...end,{steps:3});await page.mouse.up();
 const partial=await state();
 assert.ok(partial.handle[0]>home.handle[0]+.1&&partial.handle[0]<open.handle[0],'drag should open inward');
 assert.deepEqual(partial.fixed,home.fixed);
 await click();assert.deepEqual(await state(),home);
 await click();await page.locator('[data-joint="store"]').dispatchEvent('click');
 assert.ok(await button.isDisabled());
 await page.locator('#dock-reset').dispatchEvent('click');
 assert.ok(await button.isEnabled());assert.deepEqual(await state(),home);
 assert.deepEqual(errors,[]);
 console.log('PASS B06 inward 90 degrees, handle, drag, close, fixed frame and lift, store reset');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
