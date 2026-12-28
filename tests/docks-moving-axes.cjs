// Run from the project root after district.package('70657'). No user profile or saved data.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');

const center=[-18.1,11.8,-4.5],hinge=[-5.7867807/.32,4.0059918/.32,-1.4402767/.32];
const book=[542,543,544]; // gold tile, binding, front cover
const common={type:'toggle',transform:'rotate',angleDeg:90,distance:3.75,delayMs:0,b:null,refs:book,pivot:center};
// Deliberately store the hinge first. Step numbers, not JSON order, define the chain.
const group={name:'书',triggerMode:'part',actions:[
 {...common,label:'翻开书盖',refs:[544],step:3,direction:'ab',axis:[0,0,1],pivot:hinge,b:[hinge[0],hinge[1],hinge[2]+2]},
 {...common,label:'抽出',step:1,direction:'y',axis:[0,1,0],transform:'translate'},
 {...common,label:'转动整本书',step:2,direction:'x',axis:[1,0,0]}
]};
const config={set:'70657',version:3,space:'assembled-studs',parts:3460,groups:[group]};

async function snapshot(page){
 await page.evaluate(()=>{
  const {model,parts}=window.__docksDebug;
  model.updateMatrixWorld(true);
  window.startPose=new Map();
  for(const [ref,p] of parts){
   startPose.set(p,{ref,m:p.matrixWorld.clone()});
   for(const c of p.children)if(c.userData.stickerPlane)startPose.set(c,{ref,m:c.matrixWorld.clone()});
  }
 });
}
async function check(page,label,lift=0,turn=0,open=0,guide=false,coverPivot=hinge){
 const result=await page.evaluate(({center,hinge,book,lift,turn,open,guide})=>{
  const {model,parts}=window.__docksDebug;
  model.updateMatrixWorld(true);
  const vec=(...v)=>model.position.clone().set(...v);
  const matrix=()=>model.matrix.clone().identity();
  const world=point=>vec(...point).multiplyScalar(.32).applyMatrix4(parts.get(543).parent.matrixWorld);
  const rise=vec(0,lift*.32,0);
  const around=(p,axis,angle)=>matrix().makeTranslation(p)
   .multiply(matrix().makeRotationAxis(axis,angle*Math.PI/180))
   .multiply(matrix().makeTranslation(p.clone().negate()));
  // Independently compute the moving world-space centre and both hinge endpoints.
  const bookMotion=around(world(center).add(rise),vec(1,0,0),turn).multiply(matrix().makeTranslation(rise));
  const a=world(hinge).applyMatrix4(bookMotion);
  const b=world([hinge[0],hinge[1],hinge[2]+2]).applyMatrix4(bookMotion);
  const coverMotion=around(a,b.clone().sub(a).normalize(),open).multiply(bookMotion);
  const errors=[];
  for(const [p,{ref,m}] of startPose){
   const expected=book.includes(ref)?m.clone().premultiply(ref===544?coverMotion:bookMotion):m;
   const error=Math.max(...expected.elements.map((v,i)=>Math.abs(v-p.matrixWorld.elements[i])));
   if(!(error<1e-6))errors.push({ref,error});
  }
  if(guide){
   const marks=model.parent.children.find(o=>o.isGroup&&o.children.some(c=>c.isSprite)).children.filter(o=>o.isSprite);
   for(const [i,point] of [a,b].entries())if(!marks[i].visible||marks[i].position.distanceTo(point)>1e-6)errors.push({guide:i});
  }
  return {errors:errors.slice(0,8),count:startPose.size};
 },{center,hinge:coverPivot,book,lift,turn,open,guide});
 assert.equal(result.count,3516);
 assert.deepEqual(result.errors,[],label+' '+JSON.stringify(result.errors));
 console.log('PASS',label);
}

(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1360,height:870},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL('70657-逐件版.html').href);
  await page.waitForSelector('body[data-loaded="full"]');
  await page.click('#edit-open');
  await page.setInputFiles('#edit-file',{name:'book.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(config))});
  await page.waitForFunction(()=>document.querySelector('#edit-help').textContent.includes('已导入'));
  await page.click('#edit-exit');
  await snapshot(page);
  const clock=new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:clock});
  await page.clock.pauseAt(new Date(+clock+1000));
  const press=selector=>page.locator(selector).dispatchEvent('click');
  const play=()=>press('#mech-list button');
  const advance=ms=>page.clock.fastForward(ms);
  await play();
  await advance(450);await check(page,'lift',3.75);
  await advance(225);await check(page,'rotating about raised centre',3.75,45);
  await advance(225);await check(page,'raised and turned',3.75,90);
  await advance(225);await check(page,'half-open on moved hinge',3.75,90,45);
  await advance(225);await check(page,'open',3.75,90,90);
  await play();
  await advance(450);await check(page,'cover closed',3.75,90);
  await advance(450);await check(page,'turned back',3.75);
  await advance(450);await check(page,'back in place');
  await press('[data-joint="maps"]');
  await snapshot(page);
  await play();await advance(1400);await check(page,'open in detached room',3.75,90,90);
  await press('#edit-open');
  await page.selectOption('#edit-library','0');
  await check(page,'hinge guide after earlier steps',3.75,90,0,true);
  await press('#edit-try');await advance(650);
  await check(page,'cover preview in detached room',3.75,90,90,true);
  await press('#edit-zero');await check(page,'local preview reset',3.75,90,0,true);
  const selectAction=label=>page.locator('#edit-action-list button').filter({hasText:label}).dispatchEvent('click');
  await selectAction('转动整本书');
  await check(page,'step 2 starts with raised book',3.75);
  await selectAction('翻开书盖');
  await check(page,'step 3 restores moved hinge',3.75,90,0,true);
  await press('#edit-exit');await check(page,'preview cleared on exit');
  // Pick a fresh A on the moved cover, then replay from the persisted
  // assembled-space point. The lift and turn must each be applied only once.
  await press('#edit-open');
  await page.selectOption('#edit-library','0');
  await press('#edit-focus');
  await page.selectOption('#edit-snap','center');
  await press('#edit-a');
  const pick=await page.evaluate(()=>{
   const {parts,camera}=window.__docksDebug,cover=parts.get(544);
   const local=cover.geometry.boundingBox.getCenter(cover.position.clone());
   const rest=local.clone().applyMatrix4(startPose.get(cover).m)
    .applyMatrix4(cover.parent.matrixWorld.clone().invert()).divideScalar(.32);
   const screen=local.applyMatrix4(cover.matrixWorld).project(camera);
   return {x:(1+screen.x)*innerWidth/2,y:(1-screen.y)*innerHeight/2,rest:rest.toArray()};
  });
  await page.mouse.click(pick.x,pick.y);
  const coords=await page.locator('#edit-point-a input').evaluateAll(nodes=>nodes.map(n=>n.valueAsNumber));
  assert.ok(pick.rest.every((v,i)=>Math.abs(v-coords[i])<1e-5),JSON.stringify({coords,pick}));
  await press('[data-axis="z"]');
  await press('#edit-save');
  await check(page,'reset after saving new pivot');
  await play();await advance(1400);
  await check(page,'replay with re-picked pivot',3.75,90,90,false,pick.rest);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
