const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,reducedMotion:'reduce'});
  page.on('pageerror',e=>console.error(e.message));
  await page.goto(pathToFileURL('71837.html').href);
  await page.waitForSelector('body[data-loaded="full"]',{timeout:30000});
  const result=await page.evaluate(()=>{
   const {parts,spec,renderer}=window.__docksDebug;renderer.setPixelRatio(.25);
   const control=id=>document.getElementById('s71837-shutter-'+id),range=control('travel');
   const get=id=>parts.get(id).position.clone().divideScalar(spec.stud);
   const ids=Array.from({length:11},(_,i)=>856+i),rest=ids.map(get),hub=get(843);
   const axis=hub.clone().set(0,0,1),idle=get(886),drive=[848,853,856],start=drive.map(get);
   const initial=parts.get(886).quaternion.clone();
   function sample(){
    const pins=ids.map(get),angle=Number(range.value)*Math.PI/180;
    // Check the actual mesh hinge, including orientation, not just centre spacing.
    const gap=Math.max(...pins.slice(1).map((p,i)=>p.clone().add(axis.clone().set(0,-1,0)
     .applyQuaternion(parts.get(ids[i+1]).quaternion)).distanceTo(pins[i])));
    const slip=Math.max(...drive.map((id,i)=>get(id).sub(hub).distanceTo(start[i].clone().sub(hub).applyAxisAngle(axis,angle))));
    const reverse=initial.clone().setFromAxisAngle(axis,-angle).multiply(initial);
    const gear=get(885).distanceTo(idle)-.5;
    return {degrees:Number(range.value),rise:pins[10].y-rest[10].y,gap,slip,gear,
     reverse:parts.get(886).quaternion.angleTo(reverse),
     wound:pins.slice(1).filter(p=>p.distanceTo(hub.clone().setZ(p.z))<1.85).length,
     lip:pins[10].distanceTo(rest[3]),offset:Math.max(...pins.map((p,i)=>p.distanceTo(rest[i])))};
   }
   range.value=Number(range.max)/2;range.dispatchEvent(new Event('input'));
   const half=sample();control('open').click();const full=sample();
   control('home').click();return {half,full,reset:sample().offset};
  });
  console.log(result);
  const {half,full,reset}=result;
  for(const k of [half,full])assert.ok(k.gap<.001&&k.slip<.001&&Math.abs(k.gear)<.001&&k.reverse<.001);
  assert.ok(half.wound>=2&&half.wound<full.wound&&full.wound>=7);
  assert.ok(half.rise>0&&half.rise<full.rise&&full.lip<.002&&reset<.001);
  console.log('PASS 71837 shutter winding, hinge alignment, idler and return');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
