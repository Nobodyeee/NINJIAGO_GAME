// Run against the offline gallery. One outfit across both exploration modes.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1220,height:740},offline:true,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,220))});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text().slice(0,220))}});
  const ready=async()=>{
   const f=await (await page.waitForSelector('iframe')).contentFrame();
   await f.waitForSelector('body[data-loaded="full"]',{timeout:60000});
   return f;
  };
  await page.goto(pathToFileURL('五套街景.html').href+'#figures');
  const picker=await ready();
  assert.equal(await picker.locator('#daylight').count(),0);
  assert.match(await picker.textContent('#info'),/79/);
  await picker.click('nav button[value="71741"]');
  await picker.click('nav button[value="all"]');
  // The middle of the five rows is the Gardens collection.
  await page.mouse.click(610,410);
  await picker.waitForSelector('#apply',{timeout:3000});
  assert.match(await picker.textContent('#info'),/71741-10/);
  await picker.click('#apply');await page.waitForURL('**#home');
  const scene=await ready();
  await scene.click('#play');
  await scene.waitForSelector('body[data-exploring]');
  const outfit=()=>{
   const world=window.__builderDebug?.board.root.parent||window.__docksDebug.model.parent;
   const player=world.getObjectByName('street-walker');
   return [player.userData.skin,!!player.getObjectByName('95674'),!!player.getObjectByName('20597')];
  };
  assert.deepEqual(await scene.evaluate(outfit),['71741-10',true,false]);
  await page.keyboard.press('b');await scene.waitForSelector('#collision-size:not(:empty)');
  assert.match(await scene.textContent('#collision-size'),/5\.00/);
  await page.keyboard.press('Escape');await scene.waitForSelector('body[data-home]');
  assert.ok(!await scene.isVisible('#collision-info'));
  await page.setViewportSize({width:820,height:520});
  await page.evaluate(()=>{location.hash='70620'});
  await page.waitForSelector('iframe[title^="70620"]',{timeout:60000});
  const city=await ready();
  const epoch=Date.UTC(2026,0,1);
  await page.clock.install({time:new Date(epoch)});await page.clock.pauseAt(new Date(epoch+1000));
  async function hold(code,ms){
   await page.keyboard.down(code);
   while(ms>0){const dt=Math.min(ms,120);await page.clock.fastForward(dt);ms-=dt}
   await page.keyboard.up(code);
  }
  await city.locator('#explore-enter').dispatchEvent('click');
  assert.deepEqual(await city.evaluate(outfit),['71741-10',true,false]);
  await hold('b',300);await hold('ArrowRight',54);await hold('w',340);await hold('a',630);
  const block=await city.textContent('#collision-hit');
  assert.match(block,/70620 #\d+/);console.log(block);
  await hold('c',410);assert.match(await city.textContent('#collision-size'),/3\.97/);
  await hold('a',600);await hold('c',410);
  assert.match(await city.textContent('#collision-hit'),/站立空间不足/);
  await hold('b',120);assert.ok(!await city.isVisible('#collision-info'));
  assert.deepEqual(errors,[]);
  console.log('PASS skin, assembled and single set, collision display, low passage');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
