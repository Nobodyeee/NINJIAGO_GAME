// Offline gestures on the shipped model. No configuration injection.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1200,height:790},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  await page.goto(pathToFileURL('70657.html').href);
  await page.waitForSelector('body[data-loaded="full"]');
  const clock=new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:clock});
  await page.clock.pauseAt(new Date(+clock+1000));
  const advance=ms=>page.clock.fastForward(ms);
  const matrix=ref=>page.evaluate(ref=>window.__docksDebug.parts.get(ref).matrix.toArray(),ref);
  const camera=()=>page.evaluate(()=>window.__docksDebug.camera.position.toArray());
  const dist=(a,b)=>Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
  const open=()=>page.getAttribute('body','data-dock-open');
  const reset=async()=>{await page.keyboard.press('Escape');await advance(60)};
  // Locate a visible surface by projecting the set's actual parts. A blank
  // back wall or an occluding roof must not be counted as a successful pick.
  async function locate(name,refs){
   const candidates=await page.evaluate(({name,refs})=>{
    const {parts,spec,camera,model}=window.__docksDebug;
    model.updateMatrixWorld(true);camera.updateMatrixWorld(true);
    const group=spec.groups.find(g=>g.name===name);
    const joint=spec.modules.find(j=>j.name===name);
    const bound=new Set(spec.groups.flatMap(g=>g.actions.flatMap(a=>a.refs)));
    const ids=refs||group?.actions.flatMap(a=>a.refs)||joint?.pieces.map(p=>Number(p.userData.ref)).filter(ref=>!bound.has(ref));
    return [...new Set(ids)].map(ref=>{
     const brick=parts.get(ref);
     const v=brick.geometry.boundingBox.getCenter(brick.position.clone()).applyMatrix4(brick.matrixWorld).project(camera);
     return [Math.round((1+v.x)*innerWidth/2),Math.round((1-v.y)*innerHeight/2)];
    });
   },{name,refs});
   const labels=new Set();
   for(const [x,y] of candidates.slice(0,65)){
    await page.mouse.move(x,y);
    await advance(24);
    const label=await page.evaluate(()=>{const el=document.querySelector('#dock-label');return el.hidden?'':el.textContent});
    if(label.startsWith(name+' · '))return [x,y];
    labels.add(label);
   }
   throw Error(name+' not visible. Hit '+[...labels].join('/'));
  }
  const single=async xy=>{await page.mouse.click(...xy);await advance(340)};
  const home=await camera();
  const roof=await locate('气球顶');
  await single(roof);assert.ok((await open()).includes('balloon'));
  await page.mouse.dblclick(...await locate('气球顶'));
  await advance(500);
  assert.equal(await open(),'');
  console.log('PASS single click detaches, double click restores the roof');
  await reset();
  const shutter=await locate('卷帘门');
  const closed=await matrix(826);
  await page.mouse.dblclick(...shutter);await advance(550);
  assert.deepEqual(await matrix(826),closed);
  assert.equal(await open(),'');
  await single(shutter);
  await advance(225);
  assert.ok(dist(closed,await matrix(826))>.1);
  await advance(2200);
  assert.equal(await open(),'');
  console.log('PASS double click leaves shutters alone, single click plays shutter group');
  await reset();
  const chicken=await locate('烤鸡');
  const drum=await matrix(3357),handle=await matrix(3366);
  await page.mouse.down();await page.mouse.move(chicken[0]+15,chicken[1]+20);await page.mouse.up();
  assert.ok(dist(drum,await matrix(3357))>.01&&dist(handle,await matrix(3366))>.01);
  assert.equal(await open(),'');
  console.log('PASS drag rotates both coupled rotisserie parts');
  await reset();
  const crane=()=>page.evaluate(()=>{
   const {model,parts,spec}=window.__docksDebug;
   const line=model.getObjectByName('70657/hoist-line');
   const hook=parts.get(916),end=line.children.at(-2).position;
   const attachment=hook.position.clone().set(0,.54*spec.stud,0).applyMatrix4(hook.matrix);
   return {hook:hook.position.toArray(),gap:attachment.distanceTo(end),visible:line.visible};
  });
  const raised=await crane();
  const bucket=await locate('吊物',[978,917,916]);
  await page.mouse.down();await page.mouse.move(bucket[0],bucket[1]+28);await page.mouse.up();
  const lowered=await crane();
  assert.ok(lowered.visible&&lowered.gap<1e-5&&lowered.hook[1]<raised.hook[1]-.1,JSON.stringify(lowered));
  const boom=await locate('吊物',[3339,3333,3341,3337]);
  await page.mouse.down();await page.mouse.move(boom[0]+24,boom[1]+12);await page.mouse.up();
  const rotated=await crane();
  assert.ok(rotated.visible&&rotated.gap<1e-5&&dist(rotated.hook,lowered.hook)>.1,JSON.stringify(rotated));
  await reset();
  assert.deepEqual(await crane(),raised);
  console.log('PASS hoist line follows lowering, rotation and reset');
  const hull=await locate('乌篷船');
  await page.mouse.down();await page.mouse.move(hull[0]+34,hull[1]+18);
  await page.mouse.wheel(0,95);await advance(40);await page.mouse.up();
  const boat=await page.evaluate(()=>{
   const b=window.__docksDebug.spec.modules.find(j=>j.id==='boat');
   return [b.freeOffset.length(),b.freeAngle];
  });
  assert.ok(boat[0]>0&&boat[1]>0,JSON.stringify(boat));
  assert.equal(await open(),'');
  assert.ok(dist(home,await camera())<1e-5);
  console.log('PASS boat drag and wheel steer without zoom or detachment');
  await reset();
  // Turn to the back of the arcade, then test both runs of the real machine.
  await page.mouse.move(410,350);await page.mouse.down({button:'middle'});
  await page.mouse.move(805,350,{steps:3});await page.mouse.up({button:'middle'});
  const initial=await matrix(124);
  const poses=[];
  for(let i=0;i<2;i++){
   const dispenser=await locate('饮料机');
   await single(dispenser);
   await advance(225);const mid=await matrix(124);
   assert.ok(dist(mid,initial)>.03);
   await advance(3150);const end=await matrix(124);
   assert.ok(dist(mid,end)>.1);
   poses.push([mid,end]);
  }
  assert.deepEqual(poses[0],poses[1]);
  await page.mouse.dblclick(40,30);await advance(500);
  assert.ok(dist(home,await camera())<1e-5);
  assert.ok(dist(initial,await matrix(124))<1e-6);
  console.log('PASS real seven-step dispenser replays forward, panorama resets final pose');
  await reset();
  assert.ok(dist(initial,await matrix(124))<1e-6);
  await single(await locate('茶室'));
  assert.ok((await open()).includes('tea'));
  // Look down from the back so the map room's front wall clears the book.
  await page.mouse.move(410,280);await page.mouse.down({button:'middle'});
  await page.mouse.move(805,401,{steps:3});await page.mouse.up({button:'middle'});
  await advance(40);
  const refs=[542,543,544];
  const book=()=>Promise.all(refs.map(matrix));
  const {stud,actions}=await page.evaluate(()=>{
   const {stud,groups}=window.__docksDebug.spec;
   return {stud,actions:groups.find(g=>g.name==='书').actions};
  });
  const base=await book();
  // Apply the two hinges in the original book frame before moving it up.
  // This independently checks both the orientation and the translated pin.
  function turned(m,action){
   const [x,y]=action.pivot.map(n=>n*stud),r=action.angleDeg*Math.PI/180;
   const c=Math.cos(r),s=Math.sin(r),out=m.slice();
   for(const i of [0,4,8,12]){
    const u=m[i]-x*m[i+3],v=m[i+1]-y*m[i+3];
    out[i]=c*u-s*v+x*m[i+3];out[i+1]=s*u+c*v+y*m[i+3];
   }
   return out;
  }
  async function checkBook(stage){
   const actual=await book();
   for(const [i,ref] of refs.entries()){
    let expected=base[i].slice();
    if(stage>=3&&ref===544)expected=turned(expected,actions[2]);
    if(stage>=2)expected=turned(expected,actions[1]);
    if(stage>=1)expected[13]+=5*stud;
    const error=dist(expected,actual[i]);
    assert.ok(error<1e-5,'book stage '+stage+', part '+ref+', error '+error);
   }
  }
  await single(await locate('书'));
  await advance(450);await checkBook(1);
  await advance(450);await checkBook(2);
  await advance(450);await checkBook(3);
  await single(await locate('书'));
  await advance(450);await checkBook(2);
  await advance(450);await checkBook(1);
  await advance(450);await checkBook(0);
  console.log('PASS book lift, turn, carried cover hinge and reverse in the map room');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
