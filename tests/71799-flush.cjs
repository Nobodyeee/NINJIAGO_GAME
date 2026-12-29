const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1200,height:900},reducedMotion:'no-preference'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  await page.goto(pathToFileURL('71799.html').href);
  await page.waitForSelector('body[data-loaded="full"]',{timeout:90000});
  const ui=id=>page.locator('#flush71799-'+id);
  const click=id=>ui(id).dispatchEvent('click');
  const state=()=>page.evaluate(()=>{
   const {parts,spec}=window.__docksDebug;
   function row(id){
    const p=parts.get(id);
    return [...p.position.clone().divideScalar(spec.stud).toArray(),...p.quaternion.toArray()];
   }
   return {fixed:[5869,5814,5815,5902,4646,2316].map(row),arm:row(5866),flap:row(5817),
    discs:[5904,5905].map(row),rubber:parts.get(5903).geometry.uuid};
  });
  const home=await state();
  await click('view');assert.ok(await ui('screen').isVisible());
  if(process.env.PREVIEW)await ui('screen').screenshot({path:'tmp/inside.png'});
  await page.clock.install({time:new Date('2026-01-01T12:00:00Z')});
  await page.clock.pauseAt(new Date('2026-01-01T12:00:02Z'));
  await click('push');
  await page.clock.fastForward(850);
  const open=await state();
  assert.ok(open.arm[1]<home.arm[1]&&open.flap[1]<home.flap[1]);
  assert.notEqual(open.rubber,home.rubber);
  assert.ok(open.discs[0][1]<open.discs[1][1]);
  assert.deepEqual(open.fixed,home.fixed);
  assert.ok(await ui('push').isDisabled()&&await ui('load').isDisabled());
  await page.clock.fastForward(3400);
  assert.ok(await ui('load').isEnabled());
  const end=await state();
  if(process.env.PREVIEW)await ui('screen').screenshot({path:'tmp/water.png'});
  assert.deepEqual({...end,discs:home.discs},home);
  for(const [x,y,z] of end.discs)assert.ok(x>4&&x<6&&Math.abs(y-.8)<.001&&z<-13&&z>-16);
  assert.ok(end.discs[1][2]-end.discs[0][2]>1);
  await click('load');assert.deepEqual(await state(),home);
  await click('push');
  await page.clock.fastForward(1250);
  await page.locator('[data-joint="bar"]').dispatchEvent('click');
  assert.ok(await ui('push').isDisabled()&&await ui('screen').isHidden());
  assert.deepEqual(await state(),home);
  assert.deepEqual(errors,[]);
  console.log('PASS A03 lever, spring, flap, two discs, outlet, reload and mid-flush separation');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
