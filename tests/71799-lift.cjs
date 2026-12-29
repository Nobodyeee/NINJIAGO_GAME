// Run from the 71799 worktree with Playwright and Edge. No saved browser profile.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const near=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,a+' differs from '+b);
async function test(browser){
 const page=await browser.newPage({offline:true,hasTouch:true,viewport:{width:1200,height:850},reducedMotion:'reduce'});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,200))});
 await page.goto(pathToFileURL('71799.html').href);
 await page.waitForSelector('body[data-loaded="full"]',{timeout:90000});
 const click=sel=>page.locator(sel).dispatchEvent('click');
 const angle='#lift71799-angle';
 const set=(sel,n)=>page.locator(sel).evaluate((s,n)=>{s.value=n;s.dispatchEvent(new Event('input'))},n);
 const lift=n=>set(angle,n),ride=n=>set('#cable-trip',n);
 const degrees=async()=>Number(await page.inputValue(angle));
 const state=()=>page.evaluate(()=>{
  const {parts,spec}=window.__docksDebug,unit=spec.stud;
  const p=id=>parts.get(id),v=id=>p(id).position.clone().divideScalar(unit);
  const row=id=>[...v(id).toArray(),...p(id).quaternion.toArray()];
  const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>i+a);
  const err=(id,sign)=>{
   const hole=v(1690).add(v(1690).set(0,0,sign).applyQuaternion(p(1690).quaternion));
   return hole.sub(v(id)).setZ(0).length();
  };
  const table=range(1718,1731).map(row);
  return {pin:[err(1689,1),err(1726,-1)],table,guide:v(1721).x-v(1732).x,
   gears:[1965,1966,1684,1685,1686,1687,1681,1682,1683,1688,1689].map(row),
   rod:row(1690),
   fixed:[1857,1858,1732,864,866,1636,1637,...range(1639,1644),...range(1647,1653)].map(row),
   cable:[...range(4173,4305),2177,2176,2178,2179,2180,2213,2214,2216,2217,2218,
    1607,1608,1611,...range(1621,1629),1633,1634,1635,1638,1745,1746,1747,1753,1754,...range(1920,1935)].map(row)};
 });
 const home=await state();
 // The station carries the corrected corner throughout the lift travel.
 const [cx,cy,cz,qx,qy,qz,qw]=home.fixed[0];
 near(cx,-22.5);near(cy,23.6);near(cz,6.5);
 near(qx,0);near(qz,0);near(2*qy*qw,1);
 const stationCorner=()=>page.evaluate(()=>{
  const p=window.__docksDebug.parts.get(1857);
  return {parent:p.parent.name,world:p.getWorldPosition(p.position.clone()).toArray()};
 });
 const seated=await stationCorner();
 assert.equal(seated.parent,'71799/station');
 assert.equal(await page.locator('#lift71799-fit').count(),0);
 assert.ok(await page.isEnabled(angle));
 assert.ok(await page.isEnabled('#lift71799-up'));
 assert.ok(await page.isDisabled('#lift71799-down'));
 near(home.guide,0);near(home.table[0][1],20.922884514);
 home.pin.forEach(e=>near(e,0,.000005));
 const dAngle=(row,rest)=>{
  const [a,b,c,d]=row.slice(3),[x,y,z,w]=rest.slice(3);
  return 360/Math.PI*Math.atan2(c*w-d*z-a*y+b*x,a*x+b*y+c*z+d*w);
 };
 // Gear 1687 starts half a tooth ahead of 1682 before any user gesture.
 near(dAngle(home.gears[5],home.gears[7]),22.5,.0001);
 await click('#lift71799-up');near(await degrees(),80);
 await click('#lift71799-down');assert.deepEqual(await state(),home);
 console.log('PASS default phase, guide alignment and immediate lift controls');
 const rows=[];
 for(const a of [0,30,45,60,75,80]){
  await lift(a);
  const s=await state(),h=s.table[0][1]-home.table[0][1];
  near(s.guide,0);s.pin.forEach(e=>near(e,0,.000005));
  assert.deepEqual(s.fixed,home.fixed);assert.deepEqual(s.cable,home.cable);
  s.gears.forEach((r,k)=>near(dAngle(r,home.gears[k]),k<6?-a:a,.0001));
  s.table.forEach((r,k)=>r.forEach((x,j)=>near(x,home.table[k][j]+(j===1?h:0))));
  const u=s.gears[10],sx=s.table[8][0];
  near(s.table[8][1],u[1]+Math.sqrt(4-(u[0]-sx)**2));
  rows.push([a,h,...s.pin,s.guide,s.table[0][1]]);
  console.log('sample',rows.at(-1).join(' '));
 }
 fs.mkdirSync('tmp',{recursive:true});
 fs.writeFileSync('tmp/71799-samples.csv','deg,riseStud,pin1689,pin1726,guideX,deckOriginY\n'+rows.map(r=>r.join(',')).join('\n'));
 const top=await state();
 await lift(0);assert.deepEqual(await state(),home);
 for(const d of [-24.57,25.29]){
  await ride(d);
  await click('#cable-ramp');
  await page.waitForFunction(()=>document.querySelector('#cable-ramp').textContent==='收起挡板');
  const ref=await state();
  await lift(80);
  const s=await state();
  assert.deepEqual(s.fixed,home.fixed);assert.deepEqual(s.cable,ref.cable);
  assert.deepEqual(s.table,top.table);
  await lift(0);await click('#cable-ramp');
  await page.waitForFunction(()=>!document.querySelector('#cable-trip').disabled);
 }
 await ride(0);
 for(const [a,d] of [[30,-4.4],[45,-6.5],[60,-8.05],[80,-24.57],[45,12],[0,0]]){
  await lift(a);const before=await state();await ride(d);const s=await state();
  assert.deepEqual(s.fixed,home.fixed);assert.deepEqual(s.table,before.table);assert.deepEqual(s.gears,before.gears);
  assert.deepEqual(s.rod,before.rod);
 }
 assert.deepEqual(await state(),home);
 console.log('PASS six poses, 180 cable refs, both open ramps, fixed deck, 1857 and 1858');
 for(let i=0;i<20;i++){await lift(80);await lift(0)}
 assert.deepEqual(await state(),home);
 await lift(45);await click('[data-joint="station"]');
 assert.ok(await page.isDisabled(angle));
 const detached=await state(),away=await stationCorner();
 assert.deepEqual(detached.table,home.table);assert.deepEqual(detached.fixed,home.fixed);
 assert.equal(away.parent,seated.parent);assert.notDeepEqual(away.world,seated.world);
 await click('#dock-reset');assert.deepEqual(await state(),home);
 assert.deepEqual(await stationCorner(),seated);
 assert.ok(await page.isEnabled(angle));
 await lift(75);
 await page.mouse.dblclick(490,125);await page.waitForTimeout(400);
 assert.deepEqual(await state(),home);
 assert.deepEqual(await stationCorner(),seated);
 console.log('PASS 1857 station seat, 20 cycles, station separation, reassembly and double-click');
 assert.ok(await page.isEnabled(angle));
 await page.emulateMedia({reducedMotion:'no-preference'});
 const baseTime=new Date('2026-12-29T10:00:00Z');
 await page.clock.install({time:baseTime});await page.clock.pauseAt(new Date(+baseTime+2000));
 const tick=ms=>page.clock.fastForward(ms);
 await click('#lift71799-up');await click('#cable-up');await tick(670);
 const half=await degrees();
 assert.ok(half>0&&half<80&&Number(await page.inputValue('#cable-trip'))<0);
 await click('#lift71799-stop');await tick(180);near(await degrees(),half);
 await click('#lift71799-down');await tick(350);assert.ok(await degrees()<half);
 await click('#lift71799-up');await tick(1600);near(await degrees(),80);
 assert.deepEqual((await state()).table,top.table);
 console.log('PASS simultaneous playback, pause, reverse');
 await click('#dock-reset');await tick(1800);
 // Inspect an actual wheel surface from the street, without hiding the station.
 const wheelPoint=async(x,y)=>page.evaluate(([x,y])=>{
  const {camera,parts,model,spec}=window.__docksDebug;
  model.updateMatrixWorld(true);
  const part=parts.get(1965),world=part.getWorldPosition(part.position.clone()),s=spec.stud;
  camera.position.copy(world).add(world.clone().set(0,0,12*s));
  camera.lookAt(world);camera.updateMatrixWorld(true);
  const v=world.clone().add(world.clone().set(x*s,y*s,0)).project(camera);
  return [(1+v.x)*innerWidth/2,(1-v.y)*innerHeight/2];
 },[x,y]);
 await lift(0);
 const start=await wheelPoint(1.05,0),end=await wheelPoint(.74,-.74);
 await page.mouse.move(...start);await page.mouse.down();await page.mouse.move(...end,{steps:3});
 await page.mouse.up();await tick(100);
 const manual=await degrees();
 console.log('wheel drag',manual);
 assert.ok(manual>35&&manual<55);
 await page.mouse.click(...await wheelPoint(1.05,0));await tick(1800);near(await degrees(),0);
 console.log('PASS wheel drag and click');
 // Oblique approach to the top of the platform from the open side.
 const deck=await page.evaluate(()=>{
  const {camera,model,parts,spec}=window.__docksDebug;
  model.updateMatrixWorld(true);
  const part=parts.get(1722),w=part.getWorldPosition(part.position.clone()),s=spec.stud;
  camera.position.copy(w).add(w.clone().set(4*s,3*s,0));
  camera.lookAt(w);camera.updateMatrixWorld(true);
  return [0,1.2,0.4].map(h=>{
   const p=w.clone().add(w.clone().set(0,h*s,0)).project(camera);
   return [(1+p.x)*innerWidth/2,(1-p.y)*innerHeight/2];
  });
 });
 await page.mouse.move(...deck[0]);await tick(65);console.log('picked',await page.locator('#dock-label').textContent());await page.mouse.down();
 await page.mouse.move(...deck[1],{steps:2});const high=await degrees();
 await page.mouse.move(...deck[2],{steps:2});await page.mouse.up();
 const held=await degrees();await tick(1800);
 console.log('platform drag',high,held,await degrees());
 assert.ok(high>20&&high<40&&held>3&&held<high);near(await degrees(),held);
 await lift(0);
 await page.locator('#explore-enter').tap();await tick(300);
 assert.ok(await page.evaluate(()=>!!document.body.dataset.exploring));
 // Exercise the exploration touch tap path at the same wheel, independent of spawn.
 const pt=await wheelPoint(1.05,0);
 await page.touchscreen.tap(...pt);
 await tick(400);await tick(1600);
 near(await degrees(),80);
 await click('#explore-exit');await tick(400);
 console.log('PASS exploration touch trigger');
 assert.deepEqual(errors,[]);
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{await test(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,1000));process.exitCode=1});
