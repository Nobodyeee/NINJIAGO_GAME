// Run from the worktree root after packing 70657.html. Read the live model,
// but drive all interactions with mouse and keyboard events.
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
  const clock=new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:clock});
  await page.clock.pauseAt(new Date(+clock+2000));
  const advance=ms=>page.clock.fastForward(ms);
  const bodies=[2212,2217,2216],lids=[3676,58,3324];
  const cargo={935:3.8,934:3.8,3673:3.8,133:3.8,3709:4.6,1:2.2,127:3};
  const moving=[...bodies,...lids,...Object.keys(cargo).map(Number)];
  const refs=[...moving,2209,2210,2211,2213,2214,2215,1775];
  const {stud,count,group,bindings}=await page.evaluate(()=>{
   const {stud,groups}=window.__docksDebug.spec;
   const group=groups.find(g=>g.name==='木桶');
   return {stud,count:groups.length,group,bindings:groups.flatMap(g=>g.actions.flatMap(a=>a.refs))};
  });
  assert.equal(count,27);
  assert.equal(group.triggerMode,'part');
  assert.equal(group.playbackMode,'alternate');
  assert.equal(group.actions.length,8);
  assert.deepEqual(group.actions.flatMap(a=>a.refs).sort(),moving.slice().sort());
  const pivots={};
  for(const ref of bodies){
   assert.equal(bindings.filter(id=>id===ref).length,1);
   const a=group.actions.find(a=>a.refs.includes(ref));
   assert.deepEqual([a.transform,a.angleDeg,a.step,a.axis],['rotate',1,1,[0,0,1]]);
   pivots[ref]=a.pivot.map(v=>v*stud);
  }
  const snapshot=()=>page.evaluate(ids=>{
   const {parts}=window.__docksDebug;
   return Object.fromEntries(ids.map(id=>[id,parts.get(id).matrix.toArray()]));
  },refs);
  const camera=()=>page.evaluate(()=>window.__docksDebug.camera.position.toArray());
  const home=await camera(),initial=await snapshot();
  const diff=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
  // Compare complete transforms, including the translation induced by each pivot.
  async function pose(stage,open,load){
   const actual=await snapshot();
   for(const ref of refs){
    const m=initial[ref].slice();
    if(bodies.includes(ref)){
     const [x,y]=pivots[ref],r=open*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
     for(const i of [0,4,8,12]){
      const w=m[i+3],u=m[i]-x*w,v=m[i+1]-y*w;
      m[i]=c*u-s*v+x*w;
      m[i+1]=s*u+c*v+y*w;
     }
    }else if(lids.includes(ref))m[14]+=5*stud*open;
    else if(ref in cargo)m[14]+=cargo[ref]*stud*load;
    const error=diff(m,actual[ref]);
    assert.ok(error<1e-5,stage+' #'+ref+' error '+error+' dz='+(actual[ref][14]-initial[ref][14])/stud);
   }
  }
  async function turn(){
   await page.mouse.move(600,360);
   await page.mouse.down({button:'middle'});
   await page.mouse.move(525,322,{steps:3});
   await page.mouse.up({button:'middle'});
   await advance(50);
  }
  // Project again after each movement. The exposed rim lies above the lid.
  async function target(ref,exploring=false){
   const xy=await page.evaluate(id=>{
    const {parts,camera,model}=window.__docksDebug;
    model.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    const p=parts.get(id);
    const v=p.geometry.boundingBox.getCenter(p.position.clone()).applyMatrix4(p.matrixWorld).project(camera);
    return [Math.round((1+v.x)*innerWidth/2),Math.round((1-v.y)*innerHeight/2)];
   },ref);
   if(bodies.includes(ref))xy[1]-=7;
   if([935,934,3709].includes(ref))xy[1]-=4;
   await page.mouse.move(...xy);
   await advance(30);
   if(exploring){
    assert.match(await page.textContent('#dock-label'),/^木桶 · /);
   }else{
    await page.keyboard.down('Shift');
    await page.mouse.click(...xy);
    await page.keyboard.up('Shift');
    const label=await page.textContent('#dock-label');
    assert.ok(label.startsWith('零件 #'+ref+' · '),'wanted #'+ref+' at '+xy+', hit '+label);
   }
   return xy;
  }
  async function single(ref,exploring=false){
   await page.mouse.click(...await target(ref,exploring));
   await advance(340); // commit the pending single tap before sampling playback
  }
  async function reset(xy){
   await page.mouse.dblclick(...xy);
   await advance(500);
   await pose('panorama',0,0);
   assert.ok(diff(home,await camera())<1e-5);
   assert.equal(await page.getAttribute('body','data-dock-open'),'');
   await advance(1000);
   await pose('no deferred tap',0,0);
  }
  await turn();
  await pose('start',0,0);
  for(const [i,ref] of [...bodies,...lids].entries()){
   await single(ref);
   if(i===0){
    for(const [open,load] of [[.5,0],[1,0],[1,.5],[1,1]]){
     await advance(225);
     await pose('forward '+open+'/'+load,open,load);
    }
   }else{
    await advance(900);
    await pose('open from #'+ref,1,1);
   }
   const back=lids[i%3];
   await single(back);
   if(i===0){
    for(const [open,load] of [[1,.5],[1,0],[.5,0],[0,0]]){
     await advance(225);
     await pose('reverse '+open+'/'+load,open,load);
    }
   }else{
    await advance(900);
    await pose('closed from #'+back,0,0);
   }
   console.log('PASS open #'+ref+', reverse #'+back);
  }
  const tap=async selector=>{
   const b=await page.locator(selector).boundingBox();
   await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
   await advance(60);
  };
  const dojo=()=>page.evaluate(()=>window.__docksDebug.spec.modules.find(j=>j.id==='dojo').at);
  await single(2212);
  await advance(900);
  await tap('[data-joint="dojo"]');
  assert.equal(await dojo(),1);
  await pose('detached',1,1);
  await single(3676);
  await advance(900);
  await pose('reverse while detached',0,0);
  await tap('[data-joint="dojo"]');
  assert.equal(await dojo(),0);
  await pose('reattached',0,0);
  console.log('PASS detach, reverse and reassemble');
  await single(58);
  await advance(675);
  await pose('interrupt',1,.5);
  await reset([40,30]);
  await turn();
  await single(2216);
  await advance(900);
  await pose('reopen',1,1);
  await reset(await target(3324));
  console.log('PASS double click during playback and on an extended lid');
  // Verify identities with Shift-click. Hover labels identify the group only.
  await turn();
  await single(2212);await advance(900);await pose('cargo test open',1,1);
  for(const ref of [3673,133,1,127])await target(ref);
  // The three remaining items are behind the extended lids from this angle.
  await page.mouse.move(600,360);await page.mouse.down({button:'middle'});
  await page.mouse.move(600,480,{steps:3});await page.mouse.up({button:'middle'});
  await advance(50);
  for(const ref of [935,934,3709])await target(ref);
  await single(3709);
  for(const [open,load] of [[1,.5],[1,0],[.5,0],[0,0]]){
   await advance(225);await pose('cargo reverse '+open+'/'+load,open,load);
  }
  console.log('PASS all seven exposed cargo picks and reverse from #3709');
  await reset([40,30]);
  await tap('#explore-enter');
  await advance(100);
  await page.mouse.down({button:'middle'});
  await page.mouse.up({button:'middle'});
  await advance(100);
  await page.keyboard.down('ArrowRight');
  for(let i=0;i<4;i++)await advance(130);
  await page.keyboard.up('ArrowRight');
  assert.equal(await page.getAttribute('body','data-exploring'),'third');
  await single(3676,true);
  await advance(900);
  await pose('exploration',1,1);
  await page.keyboard.press('Escape');
  await advance(100);
  await reset([40,30]);
  assert.deepEqual(errors,[]);
  console.log('PASS third-person exploration, exit and reset');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
