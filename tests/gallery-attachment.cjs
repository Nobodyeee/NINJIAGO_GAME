// Offline smoke test of the attachment entry, lazy assets, and desktop landing page.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const gallery=pathToFileURL('五套街景.html').href;
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const errors=[];
  function monitor(page){
   page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,350))});
   page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,350))});
  }
  const phone=await browser.newPage({offline:true,viewport:{width:390,height:844},isMobile:true,hasTouch:true,
   userAgent:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36 MicroMessenger/8.0'});
  monitor(phone);
  await phone.goto(gallery);
  const home=phone.frameLocator('iframe[data-scene]');
  const menu=home.locator('body[data-home][data-loaded="menu"] #home-menu');
  await menu.waitFor();
  assert.equal(await menu.locator(':scope > *').count(),5);
  assert.equal(await phone.locator('#cover').count(),0);
  assert.equal(await phone.evaluate(()=>typeof modelIndex),'undefined');
  if(process.env.MENU_SHOT)await phone.screenshot({path:process.env.MENU_SHOT});
  await menu.locator('[href="#sets"]').tap();
  await phone.waitForSelector('main .card');
  assert.equal(await phone.locator('main .card').count(),6);
  assert.equal(phone.frames().length,1);
  console.log('Mobile opens the main menu and set list without loading buildings');
  await phone.evaluate(()=>{
   window.loadedModels=[];
   const load=window.districtModel;
   window.districtModel=(code,...args)=>{loadedModels.push(code);return load(code,...args)};
  });
  await phone.tap('a[href="#70657"]');
  const docks=phone.frameLocator('iframe').locator('body[data-loaded="full"]');
  await docks.waitFor({timeout:45000});
  assert.deepEqual(await phone.evaluate(()=>loadedModels),['70657']);
  const stickers=Number(await docks.getAttribute('data-stickers'));
  assert.ok(stickers>0);
  console.log('Mobile docks: only 70657 loaded, sticker planes',stickers);
  await phone.tap('#back');await phone.waitForSelector('main .card');
  await phone.tap('main .assemble');await menu.waitFor();
  for(const code of ['70620','70657','71741','71799','71837','figures']){
   const raw=readFileSync('model-lab/'+(code==='70620'?'':'districts/')+code+'.glb');
   const digest=await phone.evaluate(async id=>{
    const data=await window.districtModel(id);
    const sum=await crypto.subtle.digest('SHA-256',data);
    return Array.from(new Uint8Array(sum),x=>x.toString(16).padStart(2,'0')).join('');
   },code);
   assert.equal(digest,createHash('sha256').update(raw).digest('hex'),code);
  }
  console.log('GLB bytes match all five originals and the figure collection');
  await menu.locator('#play').tap();
  await home.locator('body[data-exploring][data-loaded="full"]').waitFor({timeout:75000});
  console.log('Mobile starts exploration directly from the main menu');
  await phone.close();
  const desktop=await browser.newPage({offline:true,viewport:{width:960,height:600},reducedMotion:'reduce'});
  monitor(desktop);await desktop.goto(gallery);
  await desktop.frameLocator('iframe[data-scene]').locator('body[data-home][data-loaded="full"]').waitFor({timeout:75000});
  assert.deepEqual(errors,[]);
  console.log('Offline desktop home loaded');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
