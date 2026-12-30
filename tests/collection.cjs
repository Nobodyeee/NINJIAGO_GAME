// One offline round trip through the five-set card, with an incomplete saved layout.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:930,height:630}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message.slice(0,250));console.error(errors.at(-1))});
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,250))});
  await page.goto(pathToFileURL('五套街景.html').href+'#sets');
  const saved=await page.evaluate(()=>{
   const layout=[{id:'70657',x:0,z:0,r:1}];window.lastDistricts=layout;
   localStorage.setItem('ninjago.districts.layout.v3',JSON.stringify(layout));return layout;
  });
  const cards=page.locator('main .card');assert.equal(await cards.count(),6);
  const card=page.locator('main .card[href="#collection"]');
  assert.ok(await card.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
  await card.click();
  const f=page.frameLocator('iframe');
  await f.locator('body[data-collection][data-preview][data-loaded="full"]').waitFor({timeout:95000});
  const frame=page.frames()[1];
  assert.deepEqual(await f.locator('button:visible').allTextContents(),['全部展开','全部复原']);
  const snapshot=()=>frame.evaluate(()=>[...window.__builderDebug.streets.values()].filter(s=>s.model.visible).map(s=>[s.id,s.levels.map(l=>[...l.node.matrixWorld.elements.slice(12,15),l.rise])]));
  const start=await snapshot();assert.equal(start.length,5);
  console.log('Five sets visible. Only expand and restore buttons visible.');
  await f.locator('#dock-open').click({timeout:45000});
  await f.locator('body[data-spread="open"]').waitFor({timeout:60000});
  const open=await snapshot();let count=0;
  for(const [i,[id,levels]] of open.entries()){
   assert.equal(id,start[i][0]);assert.ok(levels.length>1);
   for(const [j,[x,y,z,rise]] of levels.entries()){
    const [x0,y0,z0]=start[i][1][j];
    assert.equal(x,x0);assert.equal(z,z0);assert.ok(j?rise>0:rise===0);
    assert.ok(Math.abs(y-y0-rise)<1e-6);if(j)count++;
   }
  }
  console.log(count,'levels lifted straight up, all five bases stayed fixed.');
  await f.locator('#collection-reset').click({timeout:45000});
  await f.locator('body[data-spread="closed"]').waitFor({timeout:60000});
  assert.deepEqual(await snapshot(),start);
  await f.locator('#collection-bar a').click({timeout:45000});
  await card.waitFor();
  const after=await page.evaluate(()=>[window.lastDistricts,JSON.parse(localStorage.getItem('ninjago.districts.layout.v3'))]);
  assert.deepEqual(after,[saved,saved]);assert.deepEqual(errors,[]);
  console.log('Positions restored. Returned to set list. Saved layout unchanged.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
