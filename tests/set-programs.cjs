// Exercise real packaging with isolated fixtures. Never replace a set's saved groups or HTML.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

function fixture(tmp){
 const folder=path.join(tmp,'71799');
 fs.mkdirSync(folder);
 const write=(name,source)=>fs.writeFileSync(path.join(folder,name),source);
 write('align.js','function alignSetParts(parts,unit){parts.get(13).position.y+=unit}');
 write('mechanisms.html','<button id="trial">测试传动</button>');
 write('mechanisms.css','#trial{--fixture:71799}');
 write('mechanisms.js',`
 function installSetMechanisms({register,refresh,transmission,parts,unit}){
  const button=document.querySelector('#trial');
  const pivot=parts.get(12).position.clone().divideScalar(unit).toArray();
  let at=0;
  const change=n=>{at=n;refresh()};
  const program={
   name:'测试传动',refs:[12,13],triggers:[12],modules:['baker'],
   get moved(){return at!==0},
   pose(motion){
    const degrees=transmission.gear(at,-2);
    motion.translate([12,13],[0,1,0],transmission.travel(degrees,-8));
    motion.rotate([12],pivot,[0,1,0],degrees);
   },
   play(){change(at?0:90)},
   startDrag(hit,e,ray){
    if(!e.altKey)return null;
    return {move(next){change(transmission.turn(next.clientX-e.clientX,160))},
     end(){button.dataset.released='yes'}};
   },
   reset(){at=0},
   link(ok){button.disabled=!ok}
  };
  register(program);
  button.onclick=()=>program.play();
  for(const ref of [12,14,2218,99999]){
   let rejected=false;
   try{register({name:'冲突',refs:[ref],pose(){}})}catch{rejected=true}
   if(!rejected)throw Error('允许重复或未知零件 '+ref);
  }
 }`);
 const action={label:'升降',refs:[14],type:'toggle',transform:'translate',pivot:[0,0,0],
  direction:'y',axis:[0,1,0],b:null,distance:2,step:1};
 fs.writeFileSync(path.join(tmp,'71799-actions.json'),JSON.stringify({
  set:'71799',version:3,space:'assembled-studs',parts:6035,
  groups:[{name:'测试按钮',triggerMode:'button',playbackMode:'alternate',actions:[action]}]
 }));
 execFileSync('python',['-X','utf8','-c',`
import sys,json
from pathlib import Path
sys.path.insert(0,'model-lab')
from pack_single import package, action_groups, DEST
tmp=Path(sys.argv[1])
for code in ['71799','70620']:
    package(code,output=tmp,sets=tmp,actions_dir=tmp)
config=json.loads((DEST/'71799-modules.json').read_text(encoding='utf8'))
raw=(DEST/'71799.glb').read_bytes()
file=tmp/'71799-actions.json'
for update,action in [({'set':'70620'},{}),({'parts':6040},{}),({}, {'refs':[0]}),({}, {'axis':[1,0,0]}),({}, {'coupling':{'source':0}})]:
    data=json.loads(file.read_text(encoding='utf8'))
    data.update(update)
    data['groups'][0]['actions'][0].update(action)
    invalid=tmp/'invalid.json'
    invalid.write_text(json.dumps(data),encoding='utf8')
    try: action_groups(invalid,config,raw)
    except ValueError: continue
    raise AssertionError(str((update,action)))
`,tmp],{stdio:'inherit'});
 const other=fs.readFileSync(path.join(tmp,'70620.html'),'utf8');
 assert.doesNotMatch(other,/测试传动|测试按钮|function alignSetParts/);
}

async function run(tmp){
 fixture(tmp);
 const browser=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({offline:true,viewport:{width:1320,height:850},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,240))});
  await page.goto(pathToFileURL(path.join(tmp,'71799.html')).href);
  await page.waitForSelector('body[data-loaded="full"]',{timeout:45000});
  const click=s=>page.locator(s).dispatchEvent('click');
  const y=ref=>page.evaluate(ref=>{
   const {parts,spec}=window.__docksDebug;
   return parts.get(ref).position.y/spec.stud;
  },ref);
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' != '+b);
  close(await y(13),1.4);
  assert.equal(await page.locator('#trial').evaluate(b=>getComputedStyle(b).getPropertyValue('--fixture')),'71799');
  assert.equal(await page.locator('#mech-list button').count(),1);
  await click('#mech-list button');
  await page.waitForSelector('#mech-list button[aria-busy]',{state:'detached'});
  close(await y(14),2.4);
  await click('#trial');
  await click('#cable-down');
  close(await y(12),1);close(await y(13),2.4);close(await y(14),2.4);
  close(Number(await page.inputValue('#cable-trip')),25.29);
  await click('[data-joint="baker"]');
  assert.ok(await page.isDisabled('#trial'));close(await y(12),0);
  await click('#dock-reset');
  assert.ok(await page.isEnabled('#trial'));close(await y(14),.4);
  // Isolate a real surface so the click and drag checks are independent of room occlusion.
  const {x,y:py}=await page.evaluate(()=>{
   const {parts,camera}=window.__docksDebug;
   for(const [ref,p] of parts)p.visible=ref===12;
   const p=parts.get(12),v=p.getWorldPosition(p.position.clone()).project(camera);
   return {x:Math.round((1+v.x)*innerWidth/2),y:Math.round((1-v.y)*innerHeight/2)};
  });
  await page.mouse.move(x,py);
  await page.waitForFunction(()=>document.querySelector('#dock-label').textContent.includes('测试传动'));
  await page.mouse.click(x,py);
  await page.waitForFunction(()=>window.__docksDebug.parts.get(12).position.y>.3);
  close(await y(12),1);
  await page.keyboard.down('Alt');await page.mouse.down();
  await page.mouse.move(x+20,py);await page.mouse.up();await page.keyboard.up('Alt');
  close(await y(12),.5);
  assert.equal(await page.getAttribute('#trial','data-released'),'yes');
  await page.mouse.dblclick(x,py);
  close(await y(12),0);close(await y(13),1.4);
  assert.deepEqual(errors,[]);
  console.log('PASS isolated imports, validation, collision guards, transmission, cable, module, click, drag and reset');
 }finally{await browser.close()}
}
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'set-programs-'));
run(tmp).catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
