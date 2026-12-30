// Offline test of the packaged page. These are test motions on arcade bricks,
// independent of the owner's saved bindings and browser profile.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {readFile}=require('node:fs/promises');
const assert=require('node:assert/strict');

const motion={type:'toggle',transform:'translate',step:1,direction:'y',axis:[0,1,0],
 pivot:[22,27.2,-11.5],b:null,angleDeg:90,distance:-2,delayMs:0};
const dispenser={name:'单次出货测试',triggerMode:'both',playbackMode:'once',actions:[
 {...motion,label:'落下',refs:[653],step:2,delayMs:100},
 {...motion,label:'转动',refs:[644],transform:'rotate',delayMs:50},
 {...motion,label:'推出',refs:[655],distance:1,step:2,type:'spin'}
]};
const config={set:'70657',version:3,space:'assembled-studs',parts:3460,groups:[
 dispenser,
 {name:'其他机关',triggerMode:'part',actions:[{...motion,label:'抬起',refs:[542],distance:1}]},
 {name:'拖动',triggerMode:'part',actions:[{...motion,label:'调整',type:'continuous',refs:[1196],transform:'rotate',minValue:0,maxValue:90}]}
]};

(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1280,height:860},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',dialog=>dialog.accept());
  const loaded=()=>page.waitForSelector('body[data-loaded="full"]');
  const press=selector=>page.locator(selector).dispatchEvent('click');
  const select=async name=>{
   const option=page.locator('#edit-library option').filter({hasText:name+' ·'});
   await page.selectOption('#edit-library',await option.getAttribute('value'));
  };
  const importConfig=async data=>{
   await page.setInputFiles('#edit-file',{name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
   await page.waitForFunction(()=>document.querySelector('#edit-help').textContent.includes('已导入'),null,{timeout:6000});
  };
  await page.goto(pathToFileURL('70657.html').href);
  await loaded();
  await press('#edit-open');await importConfig(config);
  await select('单次出货测试');
  const mode=()=>page.inputValue('#edit-playback');
  assert.equal(await mode(),'once');
  await page.selectOption('#edit-playback','alternate');
  await press('#edit-save');
  await page.reload();await loaded();
  await press('#edit-open');await select('单次出货测试');
  assert.equal(await mode(),'alternate','explicit choice overrides the previous mode');
  await select('拖动');
  assert.ok(await page.isHidden('#edit-playback'));
  await select('其他机关');assert.equal(await mode(),'alternate');
  await select('单次出货测试');
  await page.fill('#edit-name','出货');
  await page.selectOption('#edit-playback','once');
  await press('#edit-save');
  await page.reload();await loaded();
  const download=page.waitForEvent('download');
  await press('#edit-backup');
  const exported=JSON.parse(await readFile(await (await download).path(),'utf8'));
  for(const [name,mode] of [['出货','once'],['其他机关','alternate'],['拖动','alternate']])
   assert.equal(exported.groups.find(g=>g.name===name)?.playbackMode,mode);
  await press('#edit-open');await importConfig(exported);await select('出货');
  assert.equal(await mode(),'once');
  assert.equal(await page.evaluate(()=>document.querySelector('#mech-editor').scrollWidth<=document.querySelector('#mech-editor').clientWidth),true);
  await press('#edit-exit');
  console.log('PASS migration, explicit override, drag UI, reload, export and import');
  await page.evaluate(()=>{
   const {parts}=window.__docksDebug;
   window.originalParts=new Map([644,653,655,542].map(ref=>{
    const p=parts.get(ref);
    return [ref,{y:p.position.y,q:p.quaternion.clone()}];
   }));
  });
  async function check(label,turn,drop,push,other=1){
   const result=await page.evaluate(()=>{
    const {parts,spec}=window.__docksDebug;
    const rise=ref=>(parts.get(ref).position.y-originalParts.get(ref).y)/spec.stud;
    return [parts.get(644).quaternion.angleTo(originalParts.get(644).q)*180/Math.PI,rise(653),rise(655),rise(542)];
   });
   const expected=[turn,drop,push,other];
   assert.ok(result.every((v,i)=>Math.abs(v-expected[i])<1e-5),label+' '+JSON.stringify({result,expected}));
   console.log('PASS',label);
  }
  const clock=new Date('2026-01-01T00:00:00Z');
  await page.clock.install({time:clock});
  await page.clock.pauseAt(new Date(+clock+1000));
  const advance=ms=>page.clock.fastForward(ms);
  const button='#mech-list button:has-text("出货")';
  const play=()=>press(button);
  await press('#mech-list button:has-text("其他机关")');await advance(450);
  for(const round of [1,2]){
   await play();
   await check('start '+round,0,0,0);
   await advance(50);await check('initial delay '+round,0,0,0);
   await advance(225);await check('forward rotation '+round,45,0,0);
   await play();await advance(225);await check('extra click ignored '+round,90,0,0);
   await advance(100);await check('second delay '+round,90,0,0);
   await advance(225);await check('simultaneous translation '+round,90,-1,.5);
   await advance(225);await check('finished '+round,90,-2,1);
   assert.equal(await page.getAttribute(button,'aria-busy'),null);
   await advance(1500);await check('hold final pose '+round,90,-2,1);
  }
  await play();await advance(275);await press('#dock-reset');await advance(1800);
  await check('reset during playback cancels pending steps',0,0,0,0);
  await press('#edit-open');await select('出货');
  for(const n of [1,2]){
   await press('#edit-try');await advance(310);await check('forward trial '+n,90,-1,0,0);
   await advance(310);await check('finished trial '+n,90,-2,0,0);
  }
  await press('#edit-exit');
  await check('exit clears preview',0,0,0,0);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
