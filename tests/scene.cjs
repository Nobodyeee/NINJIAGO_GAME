// Offline check of the main scene workflow. Run from the repository root.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,reducedMotion:'reduce',viewport:{width:1180,height:740}});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,700))});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,500))}});
  await page.goto(pathToFileURL('五套街景.html').href+'#builder');
  const f=await (await page.waitForSelector('iframe')).contentFrame();
  await f.waitForFunction(()=>document.body.dataset.loaded==='full'||document.querySelector('#loading').textContent.includes('失败'),null,{timeout:60000});
  assert.deepEqual(errors,[]);
  const checkBoard=async()=>{
   const state=await f.evaluate(()=>{
    const {board:{root,bounds,water},streets}=window.__builderDebug;
    const size=bounds.getSize(bounds.max.clone()).divideScalar(.32).toArray().map(Math.round);
    const cells=new Set(),m=water.matrix.clone();
    for(let i=0;i<water.count;i++){
     water.getMatrixAt(i,m);
     cells.add([m.elements[12],m.elements[14]].join(','));
    }
    const heights=root.children.map(o=>Math.round(o.geometry.boundingBox.max.y*10));
    return {size,cells:cells.size,heights,counts:root.children.map(o=>o.count),
     normals:[...streets.values()].every(s=>[...s.moving.values()].every(o=>!!o.geometry.attributes.normal))};
   });
   assert.deepEqual(state,{size:[192,1,128],cells:68,heights:[0,6,8],counts:[68,68,68],normals:true});
  };
  await checkBoard();
  const visible=s=>f.locator(s).isVisible();
  assert.ok(!await visible('#explore-enter')&&!await visible('#mech-tools'));
  await f.click('#rotate');
  const layout=await f.textContent('#selected');
  await f.click('#preview');
  assert.ok(!await visible('#rotate')&&await visible('#explore-enter'));
  await page.keyboard.press('r');assert.equal(await f.textContent('#selected'),layout);
  const target=await f.evaluate(()=>{
   const {streets,camera,propHit}=window.__builderDebug;
   const canvas=document.querySelector('#scene'),r=canvas.getBoundingClientRect();
   for(const street of [...streets.values()].reverse())for(const group of street.groups){
    if(!group.tapToggleDrag)continue;
    for(const ref of group.actions[0].refs){
     const p=street.moving.get(ref),v=p.geometry.boundingBox.getCenter(p.position.clone()).applyMatrix4(p.matrixWorld).project(camera);
     const x=Math.round(r.left+(1+v.x)*r.width/2),y=Math.round(r.top+(1-v.y)*r.height/2);
     if(propHit({clientX:x,clientY:y})?.group!==group)continue;
     window.sample={group,p,material:p.material};
     return {x,y,id:street.id,name:group.name};
    }
   }
  });
  assert.ok(target,'visible door');console.log(target);
  await page.mouse.move(target.x,target.y);
  await f.waitForFunction(()=>sample.p.material!==sample.material);
  await page.mouse.down();
  assert.ok(await f.evaluate(()=>sample.p.material===sample.material));
  await page.mouse.up();
  await f.waitForFunction(()=>sample.group.open!==!!sample.group.initialOpen);
  assert.equal(await f.locator('#tools,#mech-tools,#merge').count(),0);
  assert.ok(await f.locator('header #split + #explore-enter + #explore-pick').isVisible());
  assert.equal(await f.textContent('#split'),'全部拆分');
  await f.click('#split');
  await f.waitForSelector('body[data-spread="open"]');
  assert.equal(await f.textContent('#split'),'全部合并');
  assert.ok(await f.evaluate(()=>[...__builderDebug.streets.values()].every(s=>s.levels.every(l=>l.node.position.x===0&&l.node.position.z===0&&l.node.position.y===l.rise))));
  await f.click('#split');
  assert.equal(await f.textContent('#split'),'全部拆分');
  await f.click('#explore-enter');
  await f.waitForSelector('body[data-exploring="third"]');
  assert.ok(await f.evaluate(()=>[...__builderDebug.streets.values()].every(s=>s.levels.every(l=>l.node.position.y===0))));
  await page.keyboard.press('Escape');
  await f.waitForSelector('body:not([data-exploring])');
  assert.ok(await visible('#build')&&!await visible('#rotate'));
  await f.click('#build');assert.ok(await visible('#rotate'));
  assert.deepEqual(errors,[]);
  console.log('PASS scene workflow');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
