const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL('71837.html').href);await page.waitForSelector('body[data-loaded="full"]');
  const result=await page.evaluate(()=>{
   const {parts,spec,model}=window.__docksDebug,ids=Array.from({length:9},(_,i)=>3206+i),V=()=>model.position.clone().set(0,0,0);
   const hingeAxis=V().set(1,0,-1).normalize(),travelAxis=V().set(1,0,1).normalize(),pivot=V().set(3.658,25.225,2.248),unit=spec.stud;
   model.updateMatrixWorld(true);
   const initial=new Map(ids.map(id=>{const p=parts.get(id);return [id,{pos:p.getWorldPosition(V()),q:p.getWorldQuaternion(p.quaternion.clone()).normalize()}]}));
   function set(id,v){const s=document.querySelector(id);s.value=v;s.dispatchEvent(new Event('input',{bubbles:true}))}
   function check(degrees,travel){
    model.updateMatrixWorld(true);const aw=hingeAxis.clone().transformDirection(model.matrixWorld);
    const pw=model.localToWorld(pivot.clone().add(travelAxis.clone().multiplyScalar(travel)).multiplyScalar(unit));
    const rot=new (parts.get(ids[0]).quaternion.constructor)().setFromAxisAngle(aw,degrees*Math.PI/180);
    let pe=0,qe=0;
    for(const id of ids){const p=parts.get(id),base=initial.get(id).pos.clone().add(travelAxis.clone().transformDirection(model.matrixWorld).multiplyScalar(unit*travel));base.sub(pw).applyQuaternion(rot).add(pw);
     pe=Math.max(pe,base.distanceTo(p.getWorldPosition(V()))/unit);
     const expected=rot.clone().multiply(initial.get(id).q);qe=Math.max(qe,expected.angleTo(p.getWorldQuaternion(p.quaternion.clone()).normalize())*180/Math.PI);
    }
    return {pe,qe};
   }
   const home=check(0,0);set('#s71837-guard-angle',-30);const half=check(-30,0);
   set('#s71837-travel',-3);const coupled=check(-30,-2);
   set('#s71837-guard-angle',-60);const full=check(-60,-2);
   document.querySelector('#s71837-guard-home').click();const reset=check(0,-2);
   return {home,half,coupled,full,reset,status:document.querySelector('#s71837-guard-status').textContent};
  });
  for(const pose of [result.home,result.half,result.coupled,result.full,result.reset]){assert.ok(pose.pe<.001,JSON.stringify(pose));assert.ok(pose.qe<.01,JSON.stringify(pose));}
  assert.equal(result.status,'0.0°');assert.deepEqual(errors,[]);console.log('PASS 71837 front guard angle, carrier coupling, and return',JSON.stringify(result));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});


