const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');

async function run(){
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:840},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(pathToFileURL('71837.html').href);
  await page.waitForSelector('body[data-loaded="full"]');
  async function clickRef(id){
   const [x,y]=await page.evaluate(id=>{
    const {parts,camera}=window.__docksDebug,part=parts.get(id);
    part.geometry.computeBoundingBox();
    const point=part.localToWorld(part.geometry.boundingBox.getCenter(part.position.clone().set(0,0,0))).project(camera);
    return [(point.x+1)*innerWidth/2,(1-point.y)*innerHeight/2];
   },id);
   await page.mouse.click(x,y);
  }
  async function count(expected){
   await page.waitForFunction(expected=>document.querySelector('#s71837-armor-status').textContent.startsWith(`已装 ${expected} / 13`),expected,{timeout:10000});
  }
  let installed=0;
  for(const [source,target] of [[1040,3267],[1386,3276],[1257,3292],[1261,3298],[1250,3296],[1252,3302]]){
   await clickRef(source);await count(++installed);
   assert.equal(await page.evaluate(id=>window.__docksDebug.parts.get(id).visible,target),true,'target visible '+target);
   await clickRef(target);await count(--installed);
   assert.equal(await page.evaluate(id=>window.__docksDebug.parts.get(id).visible,target),false,'target hidden '+target);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS shoulder, hip and waist source install and fitted-target removal clicks');
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
