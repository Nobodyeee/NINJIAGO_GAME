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
 await page.locator('#mech-list button').filter({hasText:'测试'+code}).click();
 await page.waitForFunction(()=>!document.querySelector('#mech-list button').hasAttribute('aria-busy'));
 assert.ok(!same(before,await rotation()));
 await click(page,'#dock-reset');
 assert.ok(same(before,await rotation()));
 console.log('PASS',code,'pick, isolate, pivot, save, export, reload, play, reset, reject wrong set');
}
async function test(page,code){
 const file=code+'-逐件版.html';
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
 if(code==='70620')await checkCityParts(page);
 if(code==='70657'){
  assert.ok(await page.locator('#dock-panel').count());
  assert.ok(await page.locator('#edit-open').count());
  assert.equal(await page.locator('#mech-list button').count(),25);
  assert.deepEqual(await page.evaluate(()=>window.__docksDebug.spec.groups),docks.groups);
  assert.equal(docks.groups.length,25);
  assert.equal(docks.groups.flatMap(g=>g.actions).length,62);
  assert.equal(new Set(docks.groups.flatMap(g=>g.actions.flatMap(a=>a.refs))).size,300);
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

