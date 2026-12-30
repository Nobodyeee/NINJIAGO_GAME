const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1200,height:900},reducedMotion:'no-preference'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL('71799.html').href);
  await page.waitForSelector('body[data-loaded="full"]',{timeout:90000});
  await page.clock.install({time:new Date('2026-01-01T12:00:00Z')});
  await page.clock.pauseAt(new Date('2026-01-01T12:00:02Z'));
  const advance=ms=>page.clock.fastForward(ms);
  const ui=id=>page.locator('#flush71799-'+id);
  const angle=()=>ui('angle').textContent();
  const [door,open,pedal]=await page.evaluate(()=>{
   const {model,parts,spec,camera}=window.__docksDebug;
   model.updateMatrixWorld(true);
   const part=parts.get(5928);
   const world=(...xyz)=>part.parent.localToWorld(part.position.clone().set(...xyz).multiplyScalar(spec.stud));
   camera.position.copy(world(26,34.5,-2));camera.lookAt(world(22.8,33,-9.2));camera.updateMatrixWorld(true);
   return [world(23.4,33.5,-9.225),world(22.39,33.5,-7.493),world(21.05,32.36,-13.02)].map(p=>{
    p.project(camera);return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2];
   });
  });
  const mouse=page.mouse;
  await mouse.click(...door);await advance(550);
  assert.equal(await angle(),'门开度 60°');
  assert.ok(await ui('push').isEnabled());
  await mouse.click(...pedal);await advance(600);
  assert.equal(await ui('state').textContent(),'翻板打开');
  await advance(3500);assert.ok(await ui('load').isEnabled());
  assert.equal(await angle(),'门开度 60°');
  await mouse.click(...open);await advance(550);
  assert.equal(await angle(),'门开度 0°');
  await mouse.move(...door);await mouse.down();await advance(840);await mouse.up();
  const partial=await angle();
  assert.equal(partial,'门开度 36°');await advance(900);assert.equal(await angle(),partial);
  await ui('door').dispatchEvent('click');await advance(550);
  await mouse.move(...door);await mouse.down();await mouse.move(door[0]-90,door[1]);await mouse.up();await advance(550);
  assert.equal(await angle(),'门开度 30°');
  assert.deepEqual(errors,[]);
  console.log('PASS B10 click open/close, through-door A03 pedal, hold/release and drag stop');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
