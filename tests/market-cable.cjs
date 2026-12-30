// Standalone or embedded 71799 in an empty offline profile.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
async function check(browser,gallery){
 const page=await browser.newPage({offline:true,viewport:{width:1320,height:880}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,180))});
 await page.goto(pathToFileURL(gallery?'五套街景.html':'71799.html').href+(gallery?'#71799':''));
 const f=gallery?await (await page.waitForSelector('iframe')).contentFrame():page.mainFrame();
 await f.waitForSelector('body[data-loaded="full"]',{timeout:50000});
 const offset=gallery?await page.locator('iframe').boundingBox():{x:0,y:0};
 const slider=f.locator('#cable-trip');
 const ramp=f.locator('#cable-ramp'),up=-24.57,down=25.29;
 const at=async()=>Number(await slider.inputValue());
 const move=async d=>slider.evaluate((s,d)=>{s.value=d;s.dispatchEvent(new Event('input'))},d);
 const click=selector=>f.locator(selector).dispatchEvent('click');
 const view=name=>click('[data-cable-view="'+name+'"]');
 const clock=new Date('2026-12-29T00:00:00Z');
 await page.clock.install({time:clock});await page.clock.pauseAt(new Date(+clock+1000));
 const step=ms=>page.clock.fastForward(ms);
 const state=()=>f.evaluate(()=>{
  const {parts,model,spec}=window.__docksDebug;
  model.updateMatrixWorld(true);
  const p=id=>parts.get(id),v=id=>p(id).position.clone().divideScalar(spec.stud);
  const line=model.getObjectByName('71799/tow-line'),g=line.geometry;
  const ring=i=>{
   const sum=v(2177).setScalar(0);
   for(let j=0;j<8;j++)sum.add(v(2177).fromBufferAttribute(g.attributes.position,8*i+j));
   return sum.divideScalar(8*spec.stud);
  };
  const n=g.drawRange.count/48+1;
  const pin=v(4303);pin.z+=.59;
  const hook=d=>v(2177).add(v(2177).set(0,d,0).applyQuaternion(p(2177).quaternion));
  const joined=pin.distanceTo(hook(-2.09));
  let length=0,longest=0,eye=Infinity;
  for(let i=1;i<n;i++){
   const a=ring(i-1),b=ring(i),l=b.distanceTo(a);
   length+=l;longest=Math.max(longest,l);
   eye=Math.min(eye,a.lerp(b,.5).distanceTo(hook(.2)));
  }
  const ids=[2176,2178,2179,2180,2213,2214,2216,2217,2218,1629,1611,1634,1754];
  const fixed=[1636,1637,1639,1640,1641,1642,1643,1644,1647,1648,1649,1650,1651,1652,1653];
  const local=(id,x,y,z)=>v(id).add(v(id).set(x,y,z).applyQuaternion(p(id).quaternion)).toArray();
  return {visible:line.visible,length,longest,joined,eye,n,
   deck:fixed.map(id=>[...v(id).toArray(),...p(id).quaternion.toArray()]),
   pivots:[4278,4279].map(id=>local(id,0,-.1,1)),
   lip:[-2,0,2].map(x=>local(4280,x,0,-1)),
   sill:[v(2778).y+.5,v(1852).y+.5],
   car:Array.from({length:133},(_,i)=>[...v(4173+i).toArray(),...p(4173+i).quaternion.toArray()]),
   q:ids.map(id=>p(id).quaternion.toArray()),axles:ids.map(id=>v(id).toArray()),
   boards:[v(1920).toArray(),v(1928).toArray()],static:v(2196).toArray()};
 });
 const near=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,a+' differs from '+b);
 const home=await state();
 const pose=async d=>{
  await move(d);
  const s=await state();
  assert.ok(s.visible&&s.eye<.001&&s.joined<1e-4&&s.n<640,[d,s.visible,s.eye,s.joined,s.n].join(' '));
  near(s.length,home.length,.09);
  // Studio axle centres differ by up to 0.00014 studs before rotation.
  s.axles.forEach((v,i)=>v.forEach((x,k)=>near(x,home.axles[i][k],.0003)));
  assert.deepEqual(s.static,home.static);
  assert.deepEqual(s.deck,home.deck);
  s.car.forEach((row,i)=>row.forEach((value,k)=>near(value,home.car[i][k]+d*([12/13,-5/13][k]||0),.0002)));
  return s;
 };
 const lower=await pose(down),upper=await pose(up);
 assert.ok(upper.longest<home.longest&&home.longest<lower.longest);
 assert.ok(upper.n>home.n&&home.n>lower.n);
 assert.ok(upper.boards.every(v=>v[1]>21.3));
 assert.deepEqual(lower.boards,home.boards);
 // World-axis angle from q * inverse(r). Test the direction as well as the ratio.
 const angle=([a,b,c,d],[x,y,z,w],axis)=>{
  const vector=[a*w-d*x-b*z+c*y,b*w-d*y-c*x+a*z,c*w-d*z-a*y+b*x];
  return 2*Math.atan2(vector[axis],a*x+b*y+c*z+d*w);
 };
 for(const d of [up,-18,-8,-6,-.28,1,8,12,19,down-.13]){
  const a=await pose(d),b=await pose(d+.13);
  const rotation=b.q.map((q,i)=>angle(q,a.q[i],[9,10,12].includes(i)?0:2));
  const turn=rotation[1];
  assert.ok(turn<-.17&&turn>-.27);
  for(let i=0;i<9;i++)near(rotation[i],turn*(i<6?1:-12/20));
  if(d===-6){
   near(rotation[9],-rotation[10]);near(rotation[9],rotation[11]);
   near(rotation[12],rotation[9]*12/28);
  }
 }
 await move(0);assert.deepEqual(await state(),home);
 assert.ok(await ramp.isDisabled());
 console.log('PASS',gallery?'gallery':'standalone','car, pin, knot, winding length, gearing, station and return to origin');
 await click('#cable-down');await step(950);
 const mid=await at();assert.ok(mid>0&&mid<down);
 await click('#cable-pause');await step(1200);assert.equal(await at(),mid);
 await click('#cable-up');await step(1050);assert.ok(await at()<mid);
 await step(6000);assert.equal(await at(),up);
 await click('#cable-down');await step(9500);assert.equal(await at(),down);
 const pixel=async(ref,x=0,y=0,z=0)=>{
  const [u,v]=await f.evaluate(([ref,x,y,z])=>{
   const {camera,parts,model,spec}=window.__docksDebug;
   model.updateMatrixWorld(true);
   const p=parts.get(ref),a=p.getWorldPosition(p.position.clone());
   a.add(p.position.clone().set(x,y,z).multiplyScalar(spec.stud)).project(camera);
   return [(a.x+1)*innerWidth/2,(1-a.y)*innerHeight/2];
  },[ref,x,y,z]);return [u+offset.x,v+offset.y];
 };
 const drag=async(start,end)=>{
  await page.mouse.move(...start);await page.mouse.down();await page.mouse.move(...end,{steps:3});await page.mouse.up();
 };
 await page.mouse.click(...await pixel(4174));await step(9000);
 assert.equal(await at(),up,'a parked cabin click departs the lower station');
 await page.mouse.click(...await pixel(4174));await step(9000);
 assert.equal(await at(),down,'a parked cabin click departs the upper station');
 await click('#cable-ramp');await step(700);
 const parked=await at();
 await page.mouse.click(...await pixel(4174));await step(9000);
 assert.equal(await at(),parked,'an open boarding ramp blocks departure');
 await click('#cable-ramp');await step(700);
 console.log('PASS cabin click departs in either direction only with its ramp closed');
 const verifyRamp=(s,closed)=>{
  assert.deepEqual(s.deck,home.deck);
  s.pivots.forEach((a,i)=>a.forEach((x,k)=>near(x,closed.pivots[i][k],.0001)));
  s.car.forEach((row,i)=>{
   const changed=i+4173>=4276&&i+4173<=4280;
   assert.equal(JSON.stringify(row)!==JSON.stringify(closed.car[i]),changed,'ramp part '+(i+4173));
  });
  near(s.lip[1][0],closed===lower?22:-24,.03);
  for(const [,y,z] of s.lip){
   if(closed===lower){near(y,s.sill[0],.01);near(z,5.6,.1)}
   else{assert.ok(y>s.sill[1]+2&&y<s.sill[1]+2.5);near(z,5.4,.03)}
  }
 };
 await view('boarding');
 await page.mouse.click(...await pixel(4276));await step(360);await step(300);
 assert.ok(await slider.isDisabled());
 const half=await state();
 await step(400);
 const open=await state();verifyRamp(open,lower);
 assert.ok(half.lip[1][2]>lower.lip[1][2]&&half.lip[1][2]<open.lip[1][2]);
 await drag(await pixel(4276),await pixel(4276,-3,1.25,0));
 assert.equal(await at(),down);
 await page.mouse.click(...await pixel(4280));await step(360);await step(700);
 assert.deepEqual(await state(),lower);
 await click('#cable-ramp');await step(700);
 await click('#cable-up');await step(300);
 assert.equal(await at(),down);
 near((await state()).lip[1][2],half.lip[1][2],.02);
 await step(400);assert.deepEqual(await state(),lower);
 await step(9500);assert.equal(await at(),up);
 await click('#cable-ramp');await step(700);
 verifyRamp(await state(),upper);
 await click('#cable-down');await step(200);await click('#cable-pause');await step(800);
 assert.deepEqual(await state(),upper);
 await click('#cable-ramp');await step(250);
 await page.mouse.dblclick(440,125);await step(1500);
 assert.deepEqual(await state(),home);
 console.log('PASS fixed deck, front ramp picking, hinge, landing heights, departure interlock and reset');
 await view('path');
 await drag(await pixel(4276),await pixel(4276,6,-2.5,0));
 const held=await at();
 near(held,6.5, .20);await step(650);assert.equal(await at(),held);
 await view('gear');
 await drag(await pixel(2218,.98,.15,-.36),await pixel(2218,-.15,.98,-.36));
 assert.ok(Math.abs(await at()-held)>.60,'the hand wheel must drive the car');
 await view('hook');
 const before=await pixel(4303);
 await move(-8);const after=await pixel(4303);near(before[0],after[0],.01);near(before[1],after[1],.01);
 await view('spool');await view('gate');await view('gate');
 await move(up);await click('#cable-ramp');await step(700);
 await click('[data-joint="track"]');await step(1100);
 assert.equal(await slider.isDisabled(),true);
 assert.ok((await state()).longest<3);
 await click('[data-joint="track"]');await step(1100);
 assert.equal(await slider.isDisabled(),false);
 assert.deepEqual(await state(),home);
 await click('#cable-up');await step(780);
 await page.mouse.dblclick(390,145);await step(1500);
 assert.deepEqual(await state(),home);
 assert.deepEqual(errors,[]);
 console.log('PASS automatic travel, reverse, pause, drag, tracking closeup, uncoupling and reset');
 await page.close();
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  for(const name of process.argv.length>2?process.argv.slice(2):['standalone','gallery'])await check(browser,name==='gallery');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,1600));process.exitCode=1});
