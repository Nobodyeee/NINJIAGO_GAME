const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1280,height:840}});
  page.on('pageerror',e=>console.error(e.message));
  await page.goto(pathToFileURL('71837.html').href);
  await page.waitForSelector('body[data-loaded="full"]',{timeout:20000});
  const result=await page.evaluate(()=>{
   const {renderer,parts,spec}=window.__docksDebug;
   renderer.setPixelRatio(.25);
   const read=id=>parts.get(id).position.clone().divideScalar(spec.stud);
   const el=id=>document.getElementById('s71837-'+id);
   const start=read(3057),turn=el('c1-turn');
   turn.value=90;turn.dispatchEvent(new Event('input'));
   const side=read(3057);
   el('c2-top').click();
   const high=read(3057),pinGap=read(3019).distanceTo(read(3046));
   el('c3-out').click();
   const drop=high.y-read(3057).y;
   el('c3-home').click();el('c2-out').click();
   const low=read(3057);
   document.getElementById('dock-reset').click();
   return {turn:side.x-start.x,rise:high.y-side.y,pinGap,drop,lower:low.y-side.y,reset:read(3057).distanceTo(start)};
  });
  console.log(result);
  assert.ok(Math.abs(result.turn-14.5)<.01&&result.rise>2&&result.pinGap<.02);
  assert.ok(Math.abs(result.drop-12)<.01&&result.lower<0&&result.reset<.001);
  console.log('PASS roof crane slew, luff, payout and reset');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
