// Run from the project root against the five local HTML files, in a fresh offline profile.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const docks=JSON.parse(fs.readFileSync('model-lab/districts/70657-actions.json','utf8'));
const stickers={70620:55,70657:56,71741:66,71799:72,71837:80};
const position=page=>page.evaluate(()=>window.__docksDebug.camera.position.toArray());
const same=(a,b)=>a.every((n,i)=>Math.abs(n-b[i])<1e-5);
const loaded=page=>page.waitForSelector('body[data-loaded="full"]',{timeout:25000});
const click=(page,selector)=>page.locator(selector).dispatchEvent('click');
async function checkAssemblies(page,code){
 const snapshot=()=>page.evaluate(()=>{
  const {parts,spec,model}=window.__docksDebug;
  model.updateMatrixWorld(true);
  const p=ref=>parts.get(ref);
  const pos=o=>o.getWorldPosition(o.position.clone()).divideScalar(spec.stud).toArray();
  const refs={
   70620:[3475,3540,4372,4417],71741:[5048,5049,5033,5762,5806,4959,5032,4674,4675,4681,4682,4690,4714,4715,4731,4759],
   71837:[1504,1578,1579,1809,2307,1905,1907,1910,3057,2579,2740,2741,2856],70657:[916,3345]
  }[spec.set];
  const cable=model.getObjectByName(spec.set+'/hoist-line');
  // Transform the actual studs on the arch. The bottom pair meet on a
  // common seam and all twelve tips must point away from the seam.
  const arches=spec.set==='71741'?[4549,4552,4555,4558,4683,4684,4685,4686,4687,4688,4689,4690].map(ref=>{
   const m=p(ref),v=m.position.clone();
   const tip=v.set(0,0,5.5*spec.stud).applyMatrix4(m.matrixWorld).y/spec.stud;
   const [x,y,z]=pos(m);
   return {tip,x,y,z,owner:m.parent.name};
  }):[];
  return {arches,points:Object.fromEntries(refs.map(ref=>[ref,pos(p(ref))])),
   line:cable&&pos(cable.children.at(-2)),owners:Object.fromEntries(refs.map(ref=>[ref,p(ref).parent.name])),
   modules:spec.modules.map(j=>j.id)};
 });
 if(code==='71799')return;
 const start=await snapshot();
 const open=async name=>{await click(page,'[data-joint="'+name+'"]');return snapshot()};
 const delta=(state,ref)=>state.points[ref].map((a,i)=>a-start.points[ref][i]);
 const check=(state,ref,offset)=>assert.ok(same(delta(state,ref),offset),code+' '+ref+' moved '+delta(state,ref));
 const owners=(ids,name)=>ids.forEach(id=>assert.equal(start.owners[id],code+'/'+name));
 if(code==='70620'){
  owners([3475,3540],'fashion');owners([4372,4417],'sushi');
  const upper=await open('fashion');
  check(upper,3475,[0,22,0]);check(upper,4417,[0,22,0]);
 }else if(code==='71741'){
  assert.ok(!start.modules.includes('canopy'));
  owners([4959,5032],'walk');
  owners([4674,4682,4690,4714],'control');owners([4675,4681,4715,4731,4759],'controlTop');
  const top=await open('controlTop');
  for(const id of [4675,4681,4715,4731,4759])check(top,id,[0,12,0]);
  for(const id of [4674,4682,4690,4714])check(top,id,[0,0,0]);
  const control=await open('control');
  check(control,4682,[5,10,0]);check(control,4675,[5,22,0]);
  await click(page,'#dock-reset');
  const walk=await open('walk');check(walk,4959,[0,16,0]);check(walk,5032,[0,16,0]);
  await click(page,'#dock-reset');
  owners([5048,5049],'zen');owners([5033],'craft');owners([5762,5806],'island');
  for(const [i,a] of start.arches.entries()){
   assert.equal(a.owner,code+'/'+(i<4?'hidden':'control'));
   assert.ok(Math.abs(Math.hypot(a.x-15.96084,a.z+7.98354)-5.2)<.001);
   assert.ok(Math.abs(a.y-(i<4?54.7:i%2?63.9:62.9))<.001);
   assert.ok(Math.abs(a.tip-(i<4?60.2:i%2?69.4:57.4))<.001);
  }
  const plane=await open('craft');check(plane,5048,[0,0,0]);check(plane,5033,[0,0,15]);
  const garden=await open('zen');check(garden,5048,[-14,8,5]);check(garden,5033,[-14,8,20]);
 }else if(code==='71837'){
  owners([1504,1578],'storage');owners([1579,1809,2307],'sky');
  for(const name of ['modelFrame','flat','lift','magicFrame'])assert.ok(!start.modules.includes(name));
  owners([2579,2740],'sky');
  const magic=await open('magic');check(magic,2579,[0,0,0]);check(magic,2856,[-15,0,0]);
  const roof=await open('magicRoof');check(roof,2740,[0,0,0]);check(roof,2741,[0,9,5]);
  const sky=await open('sky');check(sky,2579,[0,16,0]);check(sky,2741,[0,25,5]);check(sky,2856,[-15,16,0]);
  await click(page,'#dock-reset');
  const moved=await open('platform');
  check(moved,1905,[0,0,0]);check(moved,1907,[0,0,0]);
  const [x,y,z]=delta(moved,1910);assert.ok(x>0&&Math.abs(y)<1e-5&&Math.abs(x-z)<1e-5);
  const wall=await open('wall');
  assert.ok(await page.evaluate(()=>window.__docksDebug.spec.modules.find(j=>j.id==='wall').node.position.x< -6));
  const crane=await open('crane');
  assert.ok(same(delta(crane,3057),crane.line.map((n,i)=>n-wall.line[i])));
  const storage=await open('storage');check(storage,1504,[7,6,-5]);check(storage,1579,[0,16,0]);
 }
 if(start.line){
  const hook=start.points[code==='71837'?3057:916];
  assert.ok(same(start.line,hook.map((n,i)=>n+(i===1 ? .54 : 0))));
 }
 await click(page,'#dock-reset');
 assert.deepEqual(await snapshot(),start);
 console.log('PASS',code,'assembly ownership, geometry and reset');
}
async function checkCityParts(page){
 const hats=[132,131,4860,164],rack=[2596,2624],sushi=[4301,4302,4303,4304];
 const snapshot=()=>page.evaluate(ids=>{
  const {parts}=window.__docksDebug;
  return Object.fromEntries(ids.map(id=>{
   const p=parts.get(id),pos=p.getWorldPosition(p.position.clone()).toArray();
   const box=p.geometry.boundingBox.clone().applyMatrix4(p.matrixWorld);
   return [id,{pos,owner:p.parent.name,bottom:box.min.y,top:box.max.y}];
  }));
 },[...hats,...rack,...sushi,4300]);
 const start=await snapshot();
 for(const [i,id] of hats.entries()){
  const hat=start[id],grille=start[rack[i>>1]];
  assert.equal(hat.owner,'70620/fashion');
  assert.ok(Math.abs(hat.bottom-grille.top)<1e-5 && Math.abs(hat.pos[0]-grille.pos[0])<1e-5);
  if(i)assert.ok(Math.abs(hat.pos[2]-start[hats[i-1]].pos[2]-.16)<1e-5);
 }
 await click(page,'[data-joint="sushi"]');
 const moved=await snapshot();
 for(const id of sushi){
  assert.equal(moved[id].owner,'70620/sushi');
  assert.ok(!same(moved[id].pos,start[id].pos));
  assert.ok(same(moved[id].pos,start[id].pos.map((v,i)=>v+moved[4300].pos[i]-start[4300].pos[i])));
 }
 for(const id of [...hats,...rack])assert.deepEqual(moved[id],start[id]);
 await click(page,'#dock-reset');
 assert.deepEqual(await snapshot(),start);
 console.log('PASS 70620 hat rack, sushi disassembly and reset');
}
async function target(page){
 return page.evaluate(()=>{
  const {spec,camera}=window.__docksDebug;
  const bound=new Set((spec.groups??[]).flatMap(g=>g.actions.flatMap(a=>a.refs)));
  for(const j of spec.modules){
   for(const brick of j.pieces){
    if(bound.has(Number(brick.userData.ref)))continue;
    const c=brick.geometry.boundingBox.getCenter(brick.position.clone()).applyMatrix4(brick.matrixWorld).project(camera);
    const x=(1+c.x)*innerWidth*.5,y=(1-c.y)*innerHeight*.5;
    if(x>370&&x<innerWidth-20&&y>95&&y<innerHeight-130)return {x,y};
   }
  }
 });
}
async function checkEditor(page,code){
 assert.ok(await page.isVisible('#edit-open'));
 const initialCount=await page.locator('#mech-list button').count();
 assert.equal(initialCount,await page.evaluate(()=>window.__docksDebug.spec.groups?.length??0));
 await click(page,'#edit-open');
 await page.setInputFiles('#edit-file',{name:'wrong-set.json',mimeType:'application/json',
  buffer:Buffer.from(JSON.stringify({set:'wrong-set',space:'assembled-studs',version:3,parts:1,groups:[]}))});
 await page.waitForFunction(()=>document.querySelector('#edit-help').textContent.includes('导入失败'),null,{timeout:4000});
 assert.ok((await page.textContent('#edit-help')).includes(code));
 const p=await target(page);
 await page.mouse.click(p.x,p.y);
 assert.equal(await page.locator('#edit-parts button').count(),1);
 await page.selectOption('#edit-snap','center');
 await click(page,'#edit-a');
 const info=await page.evaluate(()=>{
  const {parts,spec}=window.__docksDebug;
  const visible=[...parts.values()].filter(p=>p.visible);
  const p=visible[0];
  const center=p.geometry.boundingBox.getCenter(p.position.clone()).applyMatrix4(p.matrix).divideScalar(spec.stud);
  return {n:visible.length,center:center.toArray(),ref:Number(p.userData.ref)};
 });
 assert.equal(info.n,1);
 // Use the same solid surface pixel. A hollow part's centre can be empty.
 await page.mouse.click(p.x,p.y);
 assert.equal(await page.isDisabled('[data-axis="y"]'),false,await page.textContent('#edit-help'));
 await click(page,'[data-axis="y"]');
 await page.fill('#edit-action-name','试转');
 await page.fill('#edit-name','测试'+code);
 await page.selectOption('#edit-playback','once');
 await click(page,'#edit-save');
 assert.ok(await page.isHidden('#mech-editor'),await page.textContent('#edit-help'));
 assert.equal(await page.locator('#mech-list button').count(),initialCount+1);
 const receipt=page.waitForEvent('download');
 await click(page,'#edit-backup');
 const download=await receipt;
 assert.equal(download.suggestedFilename(),code+'-动作组配置.json');
 const saved=JSON.parse(fs.readFileSync(await download.path(),'utf8'));
 assert.equal(saved.set,code);
 const created=saved.groups.find(g=>g.name==='测试'+code);
 assert.equal(created.playbackMode,'once');
 assert.deepEqual(created.actions[0].refs,[info.ref]);
 assert.ok(same(info.center,created.actions[0].pivot),'centre snap');
 assert.equal(saved.groups.length,initialCount+1);
 assert.equal(saved.parts,await page.evaluate(()=>window.__docksDebug.parts.size));
 await page.reload();await loaded(page);
 assert.ok((await page.textContent('#mech-list')).includes('测试'+code));
 const rotation=()=>page.evaluate(ref=>window.__docksDebug.parts.get(ref).quaternion.toArray(),info.ref);
 const before=await rotation();
 const createdButton=page.locator('#mech-list button').filter({hasText:'测试'+code});
 await createdButton.click();
 await page.waitForFunction(()=>!document.querySelector('#mech-list button[aria-busy="true"]'));
 assert.ok(!same(before,await rotation()));
 await click(page,'#dock-reset');
 assert.ok(same(before,await rotation()));
 console.log('PASS',code,'pick, isolate, pivot, save, export, reload, play, reset, reject wrong set');
}
async function test(page,code){
 const file=code+'.html';
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,400))});
 page.on('console',m=>{if(m.type()==='error')console.error(code,m.text().slice(0,350))});
 if(code==='70657'){
  assert.match(fs.readFileSync(file,'utf8'),/id="edit-open"/);
 }
 await page.goto(pathToFileURL(file).href);await loaded(page);
 assert.equal(await page.locator('nav,#origin,#source-dialog,header,#count').count(),0);
 assert.equal((await page.locator('#set-badge').textContent()).trim(),code+' / NINJAGO '+({70620:'CITY',70657:'DOCKS',71741:'GARDENS',71799:'MARKETS',71837:'WORKSHOPS'}[code])+({70620:'城市',70657:'码头',71741:'花园',71799:'集市',71837:'工坊'}[code]));
 assert.equal(await page.getAttribute('body','data-stickers'),String(stickers[code]));
 assert.match(await page.textContent('#gestures'),/左键双击全景/);
 if(process.env.VIEWER_SHOTS)await page.screenshot({path:'tmp/check-'+code+'.png'});
 const start=await position(page);
 await page.mouse.move(755,392);await page.mouse.wheel(0,-280);
 await page.waitForFunction(start=>window.__docksDebug.camera.position.toArray().some((n,i)=>Math.abs(n-start[i])>.01),start);
 const t=await target(page);
 await page.mouse.dblclick(t.x,t.y,{delay:20});
 await page.waitForTimeout(520);
 assert.ok(same(start,await position(page)),'restore full view');
 assert.equal(await page.getAttribute('body','data-dock-open'),'','double click did not detach a room');
 console.log('PASS',code,'offline load, stickers, zoom, double click');
 await checkAssemblies(page,code);
 if(code==='70620')await checkCityParts(page);
 if(code==='70657'){
  assert.ok(await page.locator('#dock-panel').count());
  assert.ok(await page.locator('#edit-open').count());
  assert.equal(await page.locator('#mech-list button').count(),27);
  assert.deepEqual(await page.evaluate(()=>window.__docksDebug.spec.groups),docks.groups);
  assert.equal(docks.groups.length,27);
  assert.equal(docks.groups.flatMap(g=>g.actions).length,65);
  assert.equal(new Set(docks.groups.flatMap(g=>g.actions.flatMap(a=>a.refs))).size,302);
  console.log('PASS frozen groups exactly match exported data');
 }else{
  await page.locator('[data-joint]').first().dispatchEvent('click');
  assert.ok(await page.getAttribute('body','data-dock-open'));
  await page.mouse.dblclick(755,392);
  assert.equal(await page.getAttribute('body','data-dock-open'),'');
 }
 await checkEditor(page,code);
 await page.setViewportSize({width:390,height:800});
 const f=await page.locator('#gestures').boundingBox();
 assert.ok(f&&f.x>=0&&f.x+f.width<=390&&f.y+f.height<=800);
 if(process.env.VIEWER_SHOTS)await page.screenshot({path:'tmp/check-mobile-'+code+'.png'});
 assert.deepEqual(errors,[]);
}
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const ctx=await browser.newContext({offline:true,viewport:{width:1280,height:820},reducedMotion:'reduce'});
  for(const code of process.argv.length>2?process.argv.slice(2):['70657','70620','71741','71799','71837']){
   const page=await ctx.newPage();
   try{await test(page,code)}finally{await page.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

