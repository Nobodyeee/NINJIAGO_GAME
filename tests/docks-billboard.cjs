// Exercise the printed panels using real pointer events, including the gallery iframe.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const fs=require('node:fs');

async function check(browser,gallery){
 const page=await browser.newPage({offline:true,viewport:{width:1300,height:830}});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 const storageKey='docks.70657.action-groups.v3';
 const backup=process.env.DOCKS_GROUPS&&fs.readFileSync(process.env.DOCKS_GROUPS,'utf8');
 if(backup)await page.addInitScript(([key,data])=>localStorage.setItem(key,data),[storageKey,backup]);
 await page.goto(gallery?pathToFileURL('五套街景.html').href+'#70657':pathToFileURL('70657.html').href);
 const frame=gallery?await (await page.waitForSelector('iframe')).contentFrame():page.mainFrame();
 await frame.waitForSelector('body[data-loaded="full"]',{timeout:45000});
 if(backup)assert.equal(await frame.locator('#mech-list button').count(),JSON.parse(backup).groups.length);
 const offset=gallery?await page.locator('iframe').boundingBox():{x:0,y:0};
 const clock=new Date('2026-01-01T00:00:00Z');
 await page.clock.install({time:clock});
 await page.clock.pauseAt(new Date(+clock+1000));
 const advance=ms=>page.clock.fastForward(ms);
 const button=name=>frame.getByRole('button',{name,exact:true}).dispatchEvent('click',{},{timeout:4000});
 const hint=()=>frame.textContent('.dock-hint');
 const refs=[956,936,5,54,130];
 const state=()=>frame.evaluate(refs=>{
  const {parts,model,camera}=window.__docksDebug;
  model.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  return Object.fromEntries(refs.map(ref=>{
   const p=parts.get(ref),vec=p.position.clone();
   const sticker=p.children.find(c=>c.userData.stickerPlane);
   const center=p.geometry.boundingBox.getCenter(vec.clone());
   const screen=center.clone().applyMatrix4(p.matrixWorld).project(camera);
   const normal=vec.clone().fromBufferAttribute(sticker.geometry.attributes.normal,0);
   // Compare the printed side and top edge, not the brick's original pivot.
   const pose=[...center.applyMatrix4(p.matrix).toArray(),...normal.transformDirection(p.matrix).toArray(),
    ...vec.set(-1,0,0).transformDirection(p.matrix).toArray()];
   return [ref,{pose,x:(1+screen.x)*innerWidth/2,y:(1-screen.y)*innerHeight/2,material:p.material.uuid}];
  }));
 },refs);
 const matrix=id=>frame.evaluate(id=>window.__docksDebug.parts.get(id).matrix.toArray(),id);
 const close=(a,b)=>a.every((n,i)=>Math.abs(n-b[i])<1e-5);
 const initial=await state(),shutter=await matrix(826);
 let order=refs.slice();
 function expectPositions(actual,slots){
  for(const [i,ref] of order.entries()){
   const a=actual[ref].pose,b=slots[refs[i]].pose;
   assert.ok(close(a,b),'panel '+ref+' in slot '+refs[i]+': '+a+' vs '+b);
  }
 }
 async function select(ref){
  const {x,y}=(await state())[ref];
  const pos=[offset.x+x,offset.y+y];
  await page.mouse.move(...pos);await advance(32);
  const label=await frame.textContent('#dock-label');
  assert.ok(label.startsWith(ref===order[0]?'当前广告':'备用广告'),ref+' picked '+label);
  const hover=await state();
  assert.deepEqual(refs.filter(r=>hover[r].material!==initial[r].material),[ref]);
  await page.mouse.click(...pos);await advance(345);
 }
 async function open(){
  await button('卷帘门');await advance(2300);
  assert.match(await hint(),/备用广告/);
  return state();
 }
 async function exchange(ref,slots){
  await select(ref);
  await advance(300);
  const mid=await state();
  await button('卷帘门'); // A second trigger must not restart the swap.
  for(const r of [ref,order[0]]){
   assert.ok(!close(mid[r].pose,slots[956].pose)&&!close(mid[r].pose,slots[refs[order.indexOf(ref)]].pose));
  }
  await advance(300);
  const i=order.indexOf(ref);
  [order[0],order[i]]=[order[i],order[0]];
  expectPositions(await state(),slots);
  await advance(2300);
  expectPositions(await state(),initial);
  assert.ok(close(await matrix(826),shutter));
  console.log('PASS',gallery?'gallery':'standalone','display',ref,'stored',order.slice(1));
 }
 const slots=await open();
 await exchange(5,slots);
 assert.match(await hint(),/已换/);
 assert.equal(await frame.isDisabled('#dock-reset'),false);
 if(gallery&&process.env.DOCKS_SHOT){
  await frame.evaluate(()=>{
   const {camera,model,parts,renderer}=window.__docksDebug;
   const p=parts.get(5),at=p.geometry.boundingBox.getCenter(p.position.clone()).applyMatrix4(p.matrixWorld);
   camera.position.copy(at).add(at.clone().set(-10,1,1));camera.lookAt(at);camera.updateMatrixWorld(true);
   let scene=model;while(scene.parent)scene=scene.parent;
   renderer.render(scene,camera);
  });
  await page.screenshot({path:'tmp/billboard-side.png'});
 }
 if(!gallery){
  expectPositions(await open(),slots);
  await select(5);await advance(2300);
  expectPositions(await state(),initial);
  await open();
  await button('卷帘门');await advance(2300);
  expectPositions(await state(),initial);
  await button('饮料机 ▶');await advance(3300);
  const dispenser=await matrix(124);
  expectPositions(await state(),initial);
  expectPositions(await open(),slots);
  await exchange(956,slots);
  for(const ref of [936,54,130]){
   expectPositions(await open(),slots);
   await exchange(ref,slots);
  }
  assert.ok(close(await matrix(124),dispenser));
  await frame.locator('[data-joint="arcade"]').dispatchEvent('click');await advance(3000);
  assert.match(await frame.getAttribute('body','data-dock-open'),/arcade/);
  expectPositions(await open(),slots);
  await exchange(5,slots);
 }
 await page.mouse.dblclick(385,110);await advance(500);
 order=refs.slice();expectPositions(await state(),initial);
 assert.equal(await frame.getAttribute('body','data-dock-open'),'');
 assert.equal(await frame.isDisabled('#dock-reset'),true);
 if(!gallery){
  await open();await select(54);await advance(230);
  await frame.locator('#dock-reset').dispatchEvent('click');await advance(3500);
  expectPositions(await state(),initial);
  assert.ok(close(await matrix(826),shutter));
 }
 if(backup)assert.equal(await frame.evaluate(key=>localStorage.getItem(key),storageKey),backup);
 assert.deepEqual(errors,[]);
 console.log('PASS reset and saved configuration',gallery?'gallery':'standalone');
 await page.close();
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  for(const name of process.argv.length>2?process.argv.slice(2):['standalone','gallery'])await check(browser,name==='gallery');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
