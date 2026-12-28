// Deterministic walks on the city upper walkway, including the curved
// railing and the low passage. Run from the repository root.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:750,height:510},offline:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL('70620.html').href);
  await page.waitForSelector('body[data-loaded="full"]',{timeout:60000});
  const epoch=Date.UTC(2026,0,1);
  await page.clock.install({time:new Date(epoch)});
  await page.clock.pauseAt(new Date(epoch+1000));
  const tick=async ms=>{
   while(ms>0){
    const dt=Math.min(ms,120);
    await page.clock.fastForward(dt);ms-=dt;
   }
  };
  const snapshot=()=>page.evaluate(()=>{
   const {model,camera,spec}=window.__docksDebug;
   const w=model.parent.getObjectByName('street-walker');
   const [x,y,z]=w.position.toArray().map(n=>n/spec.stud);
   return {x,y,z,eye:camera.position.y/spec.stud-y,
    arm:w.getObjectByName('3818').parent.rotation.toArray().slice(0,2),
    leg:w.getObjectByName('3816c').parent.rotation.x};
  });
  const held=async(key,ms)=>{await page.keyboard.down(key);await tick(ms);await page.keyboard.up(key)};
  const key=async k=>{await page.keyboard.press(k);await tick(410)};
  const crouch=page.locator('#explore-crouch');
  await page.locator('#explore-enter').dispatchEvent('click');await tick(300);
  await held('ArrowRight',54);
  await page.keyboard.down('Shift');
  await held('w',1450);await held('ArrowLeft',403);
  await held('w',330);await held('ArrowLeft',403);
  await held('w',720);await page.keyboard.up('Shift');
  const corner=await snapshot();
  assert.ok(corner.x>13&&corner.z<3&&corner.y>20,JSON.stringify(corner));
  console.log('PASS 70620 walk through upper curved corner');
  await key('r');await held('ArrowRight',54);
  await held('w',340);await held('a',630);
  assert.ok((await snapshot()).z>=11.9);
  await key('c');await held('a',600);
  const inside=await snapshot();
  assert.ok(inside.z<10.5&&inside.leg< -1,JSON.stringify(inside));
  await key('c');
  assert.equal(await crouch.getAttribute('aria-pressed'),'true');
  assert.match(await page.textContent('#explore-status'),/空间不足/);
  await held('d',1000);await crouch.dispatchEvent('click');await tick(410);
  assert.equal(await crouch.getAttribute('aria-pressed'),'false');
  assert.equal((await snapshot()).leg,0);
  console.log('PASS low passage, blocked stand, back out and stand');
  await key('r');
  for(const first of [false,true]){
   if(first){
    await key('v');await tick(360);await key('c');
    assert.ok((await snapshot()).eye<3.3);
    await key('c');assert.ok(Math.abs((await snapshot()).eye-4.2)<.001);
   }
   const rest=await snapshot();
   await page.mouse.move(372,285);await page.mouse.down();
   await tick(75);await tick(75);const raised=await snapshot();
   await tick(300);const tap=await snapshot();
   assert.ok(raised.arm[0]<tap.arm[0]-.4);
   assert.notDeepEqual(tap.arm,rest.arm);
   await tick(250);assert.deepEqual((await snapshot()).arm,tap.arm);
   await page.mouse.up();await tick(130);
   assert.ok((await snapshot()).arm[0]<tap.arm[0]-.4);
   await tick(350);assert.deepEqual((await snapshot()).arm,rest.arm);
   await page.mouse.click(372,285);await tick(160);
   assert.ok((await snapshot()).arm[0]<rest.arm[0]-.35);
   await tick(850);assert.deepEqual((await snapshot()).arm,rest.arm);
  }
  console.log('PASS held and short taps in third and first person');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
