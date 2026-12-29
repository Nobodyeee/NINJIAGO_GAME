// Exercise the packaged 70657 hoist. Reconstruct the visible tube centreline
// from the mesh rings rather than checking only the legacy guide objects.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:900},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL('70657.html').href);
  await page.waitForSelector('body[data-loaded="full"]');
  const read=()=>page.evaluate(()=>{
   const {model,parts,spec}=window.__docksDebug,u=spec.stud;
   model.updateMatrixWorld(true);
   const rig=model.getObjectByName('70657/hoist-line'),meshes=[];
   rig.traverseVisible(o=>{if(o.isMesh)meshes.push(o)});
   if(!meshes.length)return null;
   if(meshes.length!==1||meshes[0].name!=='70657/winding')throw Error('Unexpected hoist strands');
   const g=meshes[0].geometry,vertices=g.attributes.position;
   const origin=id=>parts.get(id).position.clone().divideScalar(u);
   const bucket=origin(978),lid=origin(917),hook=origin(916),tip=origin(3337);
   const v=bucket.clone(),path=[];
   let length=0;
   for(let i=0;i<=g.drawRange.count/48;i++){
    const center=v.clone().setScalar(0);
    for(let j=0;j<8;j++)center.add(v.fromBufferAttribute(vertices,i*8+j));
    center.divideScalar(8*u);
    if(i)length+=center.distanceTo(path.at(-1));
    path.push(center);
   }
   const gap=point=>Math.min(...path.map(p=>p.distanceTo(point)));
   const eye=(y,z)=>v.set(0,y,z).applyQuaternion(parts.get(916).quaternion).add(hook);
   const drum=origin(3345),exit=path.findIndex(p=>p.distanceTo(drum)>2);
   const tangent=path[exit-1],axis=origin(3343).sub(tip).normalize();
   const r=tangent.clone().sub(drum).projectOnPlane(axis);
   const seat=lid.clone().sub(bucket);
   const contents=[979,920].map(id=>{
    const gem=parts.get(id),attr=gem.geometry.attributes.position;
    let low=Infinity,high=-Infinity,wide=0,left=Infinity,right=-Infinity;
    const dir=v.set(Math.sin(.911),Math.cos(.911),0).applyQuaternion(parts.get(916).quaternion).clone();
    for(let i=0;i<attr.count;i++){
     v.fromBufferAttribute(attr,i).applyMatrix4(gem.matrix).divideScalar(u).sub(bucket);
     low=Math.min(low,v.y);high=Math.max(high,v.y);wide=Math.max(wide,Math.hypot(v.x,v.z));
     left=Math.min(left,v.dot(dir));right=Math.max(right,v.dot(dir));
    }
    return {low,high,wide,left,right};
   });
   return {height:bucket.y,x:bucket.x,z:bucket.z,length,coil:exit,
    seat:seat.distanceTo(v.set(0,.4,0)),eye:hook.clone().sub(lid).distanceTo(v.set(0,3.175,0)),
    vertical:Math.hypot(tip.x-hook.x,tip.z-hook.z),contents,
    gap:Math.max(gap(eye(.54,0)),gap(eye(.2,.25)),gap(eye(.2,-.25)),
     gap(tip.clone().add(v.set(0,-.32,0))),gap(origin(3343).add(v.set(0,-.36,0)))),
    radius:r.length(),slope:r.dot(path[exit].clone().sub(tangent).normalize())};
  });
  const near=(a,b,tol=1e-4)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);
  const home=await read();
  function check(s){
   near(s.seat,0);near(s.eye,0);near(s.vertical,0,.001);
   near(s.gap,0);near(s.length,home.length,.005);
   near(s.radius,.555);near(s.slope,0,.001);
   for(const g of s.contents)assert.ok(g.low>=-1.6&&g.high<0&&g.wide<.637,JSON.stringify(g));
   assert.ok(s.contents[0].right<s.contents[1].left);
   console.log('height',s.height.toFixed(3),'rope',s.length.toFixed(4),'coil samples',s.coil);
  }
  async function drag(ref,dx,dy){
   let [x,y]=await page.evaluate(id=>{
    const {parts,camera}=window.__docksDebug,p=parts.get(id);
    const v=p.geometry.boundingBox.getCenter(p.position.clone()).applyMatrix4(p.matrixWorld).project(camera);
    return [Math.round((1+v.x)*innerWidth/2),Math.round((1-v.y)*innerHeight/2)];
   },ref);
   if(ref===3345){x+=4;y+=5}
   await page.mouse.move(x,y);await page.mouse.down();
   await page.mouse.move(x+dx,y+dy,{steps:2});await page.mouse.up();
   const state=await read();check(state);return state;
  }
  check(home);near(home.height,6.125);
  const mid=await drag(978,0,11);
  assert.ok(mid.height<home.height&&mid.height>home.height-2);
  const low=await drag(978,0,37);
  near(low.height,home.height-2);
  assert.ok(home.coil>mid.coil&&mid.coil>low.coil);
  near((await drag(917,0,-45)).height,home.height);
  assert.ok((await drag(3345,0,-16)).height<home.height-.1);
  near((await drag(3345,0,18)).height,home.height);
  const turn=await drag(3339,24,12);
  assert.ok(Math.hypot(turn.x-home.x,turn.z-home.z)>1);
  near((await drag(978,0,35)).height,low.height);
  const click=selector=>page.locator(selector).dispatchEvent('click');
  await click('[data-joint="dojo"]');check(await read());
  await click('#dock-solo');assert.equal(await read(),null);
  await click('#dock-back');check(await read());
  await page.mouse.dblclick(40,30);
  assert.deepEqual(await read(),home);
  assert.deepEqual(errors,[]);
  console.log('PASS continuous rope, suspended lid, gems, winding, rotation, solo and reset');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
