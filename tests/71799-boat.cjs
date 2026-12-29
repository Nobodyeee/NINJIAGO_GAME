const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1200,height:900}});
  await page.goto(pathToFileURL('71799.html').href);
  await page.waitForSelector('body[data-loaded="full"]',{timeout:90000});
  await page.clock.install({time:new Date('2026-01-01T12:00:00Z')});
  await page.clock.pauseAt(new Date('2026-01-01T12:00:02Z'));
  const sample=()=>page.evaluate(()=>{
   const {parts,spec}=window.__docksDebug;
   const hull=parts.get(3599),fruit=parts.get(3635);
   return {xyz:hull.position.clone().divideScalar(spec.stud).toArray(),
    cargo:hull.position.distanceTo(fruit.position),yaw:hull.quaternion.toArray()};
  });
  const point=await page.evaluate(()=>{
   const {model,camera,parts,spec}=window.__docksDebug;
   model.updateMatrixWorld(true);
   const fruit=parts.get(3635),aim=fruit.getWorldPosition(fruit.position.clone());
   const eye=fruit.position.clone().set(-4,9,1).multiplyScalar(spec.stud);
   camera.position.copy(fruit.parent.localToWorld(eye));camera.lookAt(aim);camera.updateMatrixWorld(true);
   return [innerWidth/2,innerHeight/2];
  });
  const home=await sample();
  const click=id=>page.locator('#boat71799-'+id).dispatchEvent('click');
  await page.mouse.click(...point);await page.clock.fastForward(1600);
  await click('stop');const midway=await sample();
  assert.ok(midway.xyz[2]>home.xyz[2]&&midway.xyz[2]<2);
  assert.notDeepEqual(midway.yaw,home.yaw);
  await page.clock.fastForward(500);assert.deepEqual(await sample(),midway);
  await click('out');await page.clock.fastForward(3300);
  const end=await sample();
  assert.ok(Math.abs(end.xyz[2]-2.04)<1e-5&&Math.abs(end.cargo-home.cargo)<1e-5);
  await click('back');await page.clock.fastForward(3300);assert.deepEqual(await sample(),home);
  console.log('PASS C03 cargo click, steering, pause, bridge arrival and return');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
