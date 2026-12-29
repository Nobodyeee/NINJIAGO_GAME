const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<e,`${a} differs from ${b}`);
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 const page=await browser.newPage({offline:true,viewport:{width:1200,height:850},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL('71799.html').href);await page.waitForSelector('body[data-loaded="full"]',{timeout:90000});
 const button='#guide71799-toggle';
 const state=()=>page.evaluate(()=>{const {parts,spec}=window.__docksDebug,u=spec.stud,p=id=>parts.get(id),r=id=>[...p(id).position.clone().divideScalar(u).toArray(),...p(id).quaternion.toArray()];return {platform:r(2182),arm:r(2046),pieces:[...Array(15)].map((_,i)=>r(2181+i)),fixed:[2196,2197,2198,2199,2200,2201,2202,2203,2204,2205,2206,2047].map(r)}});
 const home=await state();assert.ok(await page.isEnabled(button));assert.equal(await page.locator('#guide71799-height').count(),0);
 await page.locator(button).click();await page.waitForFunction(()=>Math.abs(window.__docksDebug.parts.get(2046).quaternion.x)>1e-4,{timeout:5000});const mid=await state();assert.notDeepEqual(mid.arm,home.arm);await page.waitForFunction(()=>document.querySelector('#guide71799-state').textContent==='上层支承',{timeout:5000});
 const top=await state();near(top.platform[1],home.platform[1]+9.6);near(top.arm[1],home.arm[1]);near(top.arm[3],home.arm[3]);near(top.arm[5],home.arm[5]);assert.deepEqual(top.fixed,home.fixed);
 await page.locator(button).click();await page.waitForFunction(()=>document.querySelector('#guide71799-state').textContent==='一楼',{timeout:5000});
 const down=await state();assert.deepEqual(down,home);
 await page.locator('[data-joint="station"]').click();assert.ok(await page.isDisabled(button));await page.locator('#dock-reset').click();assert.deepEqual(await state(),home);
 assert.deepEqual(errors,[]);console.log('PASS limit opens, platform passes, limit supports, return lowers and station reset');await browser.close();
})().catch(e=>{console.error(e.stack);process.exitCode=1});




