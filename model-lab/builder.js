const $=s=>document.querySelector(s),ids=Object.keys(catalog),unit=.32;
const byId=id=>locate(layout,id);
const history=[],storage='ninjago.districts.layout.v3';
const canvas=$('#scene'),guide=$('#guide'),floating=$('#float'),tray=$('#rack');
const collection=document.body.hasAttribute('data-collection');
let layout=defaultLayout,selected,ready=false,drag=null,storedAngle=0;
// The five-set card must still show all five sets after editing a smaller street.
if(!collection){
 try{
  const last=JSON.parse(localStorage.getItem(storage));
  if(last&&!check(last))layout=normalize(last);
 }catch{}
 if(parent.lastDistricts&&!check(parent.lastDistricts))layout=normalize(parent.lastDistricts);
}
selected=layout.at(-1).id;
const ray=new T.Raycaster(),hitboxes=new Map();
function note(msg,style=''){
 $('#status').textContent=msg;
 $('#status').className=style;
}
const help='拖动建筑或下方缩略图拼接 · 按住滚轮拖动旋转视角';
const center=p=>{const a=box(p);return new T.Vector3((a.x+a.w/2)*unit,0,(a.z+a.d/2)*unit)};
function point(v){
 const pos=v.clone().project(camera);
 return new T.Vector2((pos.x+1)*canvas.clientWidth/2,(1-pos.y)*canvas.clientHeight/2);
}
function outline(p,style=''){
 const {x,z,w,d}=box(p);
 const points=[[x,z],[x+w,z],[x+w,z+d],[x,z+d]].map(([a,b])=>point(new T.Vector3(a*unit,.01,b*unit)));
 return '<polygon class="'+style+'" points="'+points.map(pt=>pt.x.toFixed(1)+','+pt.y.toFixed(1)).join(' ')+'"/>';
}
function drawSelection(){
 if(drag?.moving)return;
 if(drag){guide.replaceChildren();return}
 const p=byId(selected);
 guide.innerHTML=p?outline(p,'selected'):'';
}
function refresh(){
 for(const tile of tray.children){
  const id=tile.dataset.id,on=!!byId(id);
  tile.classList.toggle('out',!on);
  tile.setAttribute('aria-pressed',String(id===selected));
  tile.querySelector('small').textContent=on?catalog[id].size.join(' × ')+' 格':'拖入街景';
 }
 const item=byId(selected);
 $('#selected').textContent=catalog[selected].name+'　'+(item?'朝向 '+item.r*90+'°':'待添加 · '+storedAngle*90+'°');
 $('#undo').disabled=!history.length;
 $('#remove').disabled=!item||layout.length<=1;
 $('#sizes').textContent='底板 '+boardSize.width+' × '+boardSize.depth+' 格';
 $('#summary').textContent=layout.length+' 套 · '+layout.reduce((s,p)=>s+catalog[p.id].parts,0).toLocaleString('en-US')+' 个部件';
}
function select(id){
 if(selected!==id)storedAngle=0;
 selected=id;refresh();drawSelection();
}
function commit(arr,id=selected,remember=true){
 if(preview)return;
 const problem=check(arr);
 if(problem){note(problem,'bad');return}
 const next=normalize(arr);
 if(remember&&!sameLayout(next,layout)){
  history.push({layout,selected});
  if(history.length>60)history.shift();
 }
 layout=next;
 parent.lastDistricts=layout;
 try{localStorage.setItem(storage,JSON.stringify(layout))}catch{}
 selected=byId(id)?id:layout.at(-1).id;
 storedAngle=0;
 refresh();
 place(layout);fit();
}
function remove(id){
 if(!byId(id)||layout.length<2)return;
 const rest=compact(layout,id);
 if(!rest){note('暂时无法合拢这段街道。','bad');return}
 commit(rest);
 note(catalog[id].name+'已移出，可从下方拖回');
}
function rotate(){
 if(!ready||drag)return;
 const cur=byId(selected);
 if(!cur){storedAngle=(storedAngle+1)%4;refresh();return}
 const opts=placements(layout,{...cur,r:(cur.r+1)%4});
 const target=center(cur);
 const score=o=>center(o.p).distanceToSquared(target)+o.items.reduce((sum,p)=>sum+(p.id===selected?0:center(p).distanceToSquared(center(byId(p.id)))),0)*.15;
 opts.sort((a,b)=>score(a)-score(b));
 if(!opts.length){note('这里转不开，请先把套装拖到外侧。','bad');return}
 commit(opts[0].items);
 note(catalog[selected].name+'已旋转 90° · 底板已对齐','ok');
}
function undo(){
 if(!history.length||drag)return;
 const last=history.pop();
 commit(last.layout,last.selected,false);
 note('已撤销上一次调整');
}
$('#rotate').onclick=rotate;
$('#remove').onclick=()=>remove(selected);
$('#undo').onclick=undo;
$('#save').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,layout},null,2)],{type:'application/json'}));
 const link=document.createElement('a');link.href=url;link.download='街景布局.json';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),2000);note('已导出当前布局。');
};
$('#load').onclick=()=>$('#file').click();
$('#file').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';
 if(!file)return;
 try{
  if(file.size>16384)throw Error();
  const data=JSON.parse(await file.text());
  if(data.version!==1||!Array.isArray(data.layout))throw Error();
  if(!ready||drag)return;
  const problem=check(data.layout);
  if(problem){note(problem,'bad');return}
  commit(data.layout);note('已导入布局');
 }catch{note('无法读取，请选择本页导出的布局文件。',true)}
};

const models=new Map(),scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.08,1300);
let renderer,controls,exploration,lighting,board;
const meshBounds=new Map();
@STICKER_SURFACE@
@MECHANISMS@
@HOME_JS@
async function load(id){
 const src=await readModel(id);
 const obj=new T.Group();
 const parts=new Map();
 src.traverse(m=>{if(m.isMesh)parts.set(Number(m.userData.ref),m)});
 if(parts.size!==catalog[id].parts)throw Error('Unexpected part count '+id);
 if(id==='71799')alignMarketCable(parts,unit);
 setAligners[id]?.(parts,unit);
 src.updateMatrixWorld(true);
 const [images,refs]=await parent.districtStickers(id),textures=await decalTextures(images,refs);
 const bounds=new T.Box3(),board=new T.Box3(),boxes=[];
 hitboxes.set(id,boxes);
 for(const m of parts.values()){
  if(m.material.transparent){m.material.depthWrite=false;m.material.opacity=m.material.name==='Trans_Clear'?.23:.5}
  const bb=m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
  bounds.union(bb);boxes.push(bb);
  if(['3811','3857'].includes(String(m.userData.part))||/^(3811|3857)_/.test(m.name))board.union(bb);
 }
 const size=board.getSize(V()),center=board.getCenter(V());
 if(board.isEmpty()||center.length()>.0001||Math.abs(size.x/unit-catalog[id].size[0])>.001||Math.abs(size.z/unit-catalog[id].size[1])>.001)throw Error('Baseplate mismatch '+id);
 const {levels,layerOf}=prepareStreet(id,obj,parts);
 let stickers=0;
 for(const m of parts.values()){
  const layer=layerOf(m),bb=m.geometry.boundingBox.clone().applyMatrix4(m.matrix);
  layer.box.union(bb);
  const moving=mobileParts.has(m);
  for(const plane of stickerPlanes(m,textures,id,refs)){
   if(moving)m.add(plane);
   else {plane.applyMatrix4(m.matrix);layer.node.add(plane)}
   stickers++;
  }
  if(moving)continue;
  // Keep the original objects for precise occlusion tests and crane clearance.
  // Only the batched copies are drawn, grouped by vertical travel.
  layer.fixed.add(m);m.matrixAutoUpdate=false;
  layer.solids.push({part:m,box:bb});
  const key=m.geometry.uuid+'_'+m.material.uuid;
  if(!layer.batches.has(key))layer.batches.set(key,[]);
  layer.batches.get(key).push(m);
 }
 for(const layer of levels){
  for(const batch of layer.batches.values()){
   const first=batch[0],mesh=new T.InstancedMesh(first.geometry,first.material,batch.length);
   mesh.userData.parts=batch.map(m=>({id:m.name,...m.userData}));
   batch.forEach((m,k)=>mesh.setMatrixAt(k,m.matrix));
   mesh.instanceMatrix.needsUpdate=true;
   layer.node.add(mesh);
  }
  layer.batches.clear();
 }
 document.body.dataset.stickers=Number(document.body.dataset.stickers||0)+stickers;
 lighting.prepare(obj);
 obj.name=id;obj.visible=false;models.set(id,obj);meshBounds.set(id,bounds);scene.add(obj);
}
function render(){
 if(atHome){if(ready)renderer.render(scene,homeCamera);return}
 renderer.render(scene,camera);
 if(!preview)drawSelection();
}
function place(items,skip,dragImage=false){
 for(const o of models.values())o.visible=false;
 for(const item of items){
  if(item.id===skip)continue;
  const o=models.get(item.id);
  o.visible=true;
  o.position.copy(center(item));
  o.rotation.y=-item.r*Math.PI/2;
  o.updateMatrixWorld();
 }
 board.place(items,skip,dragImage);
 lighting.frame(streetBounds(),true,dragImage);
}
function streetBounds(includeBoard=true){
 const bounds=new T.Box3();
 if(includeBoard&&board.root.visible)bounds.union(board.bounds);
 for(const [id,o] of models)if(o.visible){
  if(spread){
   for(const layer of streets.get(id).levels)bounds.union(layer.box.clone().applyMatrix4(layer.node.matrixWorld));
  }else bounds.union(meshBounds.get(id).clone().applyMatrix4(o.matrixWorld));
 }
 return bounds;
}
function fit(){
 if(!ready)return;
 // Fit the thin board and buildings separately so empty water corners
 // are not treated as towers as tall as the highest roof.
 const buildings=streetBounds(false),frames=collection?[buildings]:[board.bounds,buildings];
 const target=frames[0].getCenter(V());
 const dir=V(.18,.54,1).normalize(),right=V().crossVectors(camera.up,dir).normalize();
 const up=V().crossVectors(dir,right),tan=Math.tan(camera.fov*Math.PI/360);
 const dx=tan*camera.aspect*.91,dy=tan*(canvas.clientHeight<440?.71:.84);
 let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity,near=0;
 const v=V();
 for(const {min,max} of frames)for(let i=0;i<8;i++){
  v.set(i&1?max.x:min.x,i&2?max.y:min.y,i&4?max.z:min.z).sub(target);
  const x=v.dot(right),y=v.dot(up),z=v.dot(dir);
  l=Math.min(l,x-z*dx);r=Math.max(r,x+z*dx);
  b=Math.min(b,y-z*dy);t=Math.max(t,y+z*dy);near=Math.max(near,z+1);
 }
 const distance=Math.max(near,(r-l)/(2*dx),(t-b)/(2*dy));
 target.addScaledVector(right,(r+l)*.5).addScaledVector(up,(t+b)*.5-distance*tan*.045);
 controls.target.copy(target);camera.position.copy(target).addScaledVector(dir,distance);
 if(!controls.update())render();
}
// Test individual part bounds in each model's own coordinates to avoid picking empty sky.
function setRay(e){
 const rect=canvas.getBoundingClientRect();
 ray.setFromCamera(new T.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height),camera);
}
function pick(e){
 setRay(e);
 const hit=new T.Vector3();
 let distance=Infinity,result=null;
 for(const p of layout){
  const o=models.get(p.id),test=ray.ray.clone().applyMatrix4(o.matrixWorld.clone().invert());
  if(!test.intersectsBox(meshBounds.get(p.id)))continue;
  for(const bb of hitboxes.get(p.id)){
   if(!test.intersectBox(bb,hit))continue;
   const dist=hit.distanceToSquared(test.origin);
   if(dist<distance){distance=dist;result=p.id}
  }
 }
 return result;
}
function start(e,fromTray){
 if(atHome||preview||exploration?.active||exploration?.picking||!ready||!e.isPrimary||e.button!==0||drag)return;
 const id=fromTray?e.currentTarget.dataset.id:pick(e);
 if(!id)return;
 e.preventDefault();e.stopImmediatePropagation();
 select(id);
 const cur=byId(id),part=cur||{id,r:storedAngle,x:0,z:0};
 const options=placements(layout,part);
 const screen=canvas.getBoundingClientRect();
 const base=point(center(part));
 const origin=new T.Vector2(e.clientX-screen.left,e.clientY-screen.top);
 const offset=fromTray?new T.Vector2(0,0):base.clone().sub(origin);
 for(const opt of options){
  const p=box(opt.p);
  opt.at=point(center(p));
  const cx=point(new T.Vector3((p.x+p.w)*unit,0,(p.z+p.d/2)*unit));
  const cz=point(new T.Vector3((p.x+p.w/2)*unit,0,(p.z+p.d)*unit));
  opt.radius=Math.max(24,Math.min(145,Math.max(cx.distanceTo(opt.at),cz.distanceTo(opt.at))*1.1));
 }
 controls.enabled=false;
 drag={id,part,options,offset,origin,base,screen,fromTray,cur,pointer:e.pointerId,node:e.currentTarget,moving:false};
 guide.replaceChildren();
 drag.node.setPointerCapture(e.pointerId);
}
function beginMove(d){
 d.moving=true;
 const footer=$('footer');
 footer.style.height=footer.getBoundingClientRect().height+'px';
 footer.style.flexShrink='0';
 document.body.classList.add('dragging');
 if(d.cur&&!d.fromTray&&layout.length>1)document.body.classList.add('removable');
 // Use a transparent render of this exact building for the pointer layer.
 // The full detailed scene is redrawn only when the destination changes.
 if(!d.cur||d.fromTray){
  const focus=controls.target.clone();
  d.sample={...d.part,x:focus.x/unit-box(d.part).w/2,z:focus.z/unit-box(d.part).d/2};
 }else d.sample=d.cur;
 place([d.sample],null,true);
 renderer.render(scene,camera);
 floating.width=canvas.width;floating.height=canvas.height;
 floating.getContext('2d').drawImage(canvas,0,0);
 floating.hidden=false;
 d.source=point(center(d.sample));
 d.rest=compact(layout,d.id)||layout.filter(p=>p.id!==d.id);
 d.last=undefined;
 const hints=new Set();
 d.hints=d.options.filter(o=>{
  const key=o.p.x+','+o.p.z;
  if(hints.has(key))return false;
  hints.add(key);return true;
 }).map(o=>outline(o.p,'hint')).join('');
}
function update(e){
 const d=drag;
 if(!d||e.pointerId!==d.pointer)return;
 const mouse=new T.Vector2(e.clientX-d.screen.left,e.clientY-d.screen.top);
 if(!d.moving&&mouse.distanceTo(d.origin)<5)return;
 if(!d.moving)beginMove(d);
 const aim=mouse.clone().add(d.offset);
 const bottom=mouse.y>=d.screen.height;
 d.remove=!!(bottom&&!d.fromTray&&d.cur&&layout.length>1&&mouse.x>=0&&mouse.x<=d.screen.width&&e.clientY<=innerHeight);
 $('footer').classList.toggle('over',!!d.remove);
 let best=null,dist=Infinity;
 if(!bottom&&mouse.y>=0&&mouse.x>=0&&mouse.x<=d.screen.width){
  for(const o of d.options){
   const cost=o.at.distanceTo(aim);
   if(cost>o.radius||cost>=dist)continue;
   best=o;dist=cost;
  }
 }
 d.best=best;
 const ease=best?best.at:aim;
 floating.style.transform='translate('+(ease.x-d.source.x)+'px,'+(ease.y-d.source.y)+'px)';
 if(best===d.last&&d.removing===d.remove)return;
 d.last=best;d.removing=d.remove;
 place(best?best.items:d.rest,d.id);
 renderer.render(scene,camera);
 guide.innerHTML=d.remove?'':d.hints+(best?outline(best.p):'');
 if(d.remove)note('松手移出'+catalog[d.id].name+' · 可从下方拖回','bad');
 else if(best){
  const edge=Math.max(0,...best.items.filter(p=>p.id!==d.id).map(p=>adjacent(box(p),box(best.p))));
  note(catalog[d.id].name+' · '+best.kind+(edge?' '+edge+' 格':'')+' · 松手放置','ok');
 }else note('拖近虚线底板吸附 · 在空处松手取消');
}
function finish(e,cancel=false){
 if(!drag||e&&e.pointerId!==drag.pointer)return;
 if(e&&!cancel)update(e);
 const d=drag;drag=null;
 if(d.node.hasPointerCapture(d.pointer))d.node.releasePointerCapture(d.pointer);
 controls.enabled=true;
 floating.hidden=true;
 document.body.classList.remove('dragging','removable');
 $('footer').classList.remove('over');
 $('footer').style.height='';
 $('footer').style.flexShrink='';
 if(!d.moving){note(d.cur?catalog[d.id].name+'已选中 · 拖动移动，按 R 旋转':'把缩略图拖到街景边缘添加');drawSelection();return}
 if(!cancel&&d.remove){place(layout);render();remove(d.id);return}
 if(!cancel&&d.best){
  commit(d.best.items,d.id);
  note(catalog[d.id].name+'已放置 · 底板边沿已对齐','ok');
  return;
 }
 place(layout);render();note('已取消移动 · '+help);
}
canvas.addEventListener('pointerdown',e=>start(e,false),true);
for(const id of ids){
 const b=document.createElement('button');
 b.className='tile';b.dataset.id=id;
 b.innerHTML='<img draggable="false" alt=""><span><b>'+catalog[id].name+'</b><small></small></span>';
 b.querySelector('img').src=parent.document.querySelector('a[href="#'+id+'"] img').src;
 b.title=id+' '+catalog[id].name+' · 拖动拼接';
 b.addEventListener('pointerdown',e=>start(e,true));
 b.addEventListener('click',e=>{if(e.detail===0&&ready)select(id)});
 tray.append(b);
}
refresh();
window.addEventListener('pointermove',update,true);
window.addEventListener('pointerup',e=>finish(e),true);
window.addEventListener('pointercancel',e=>finish(e,true),true);
window.addEventListener('lostpointercapture',e=>finish(e,true),true);
window.addEventListener('blur',()=>finish(null,true));
window.addEventListener('keydown',e=>{
 if(atHome||preview||exploration?.active||exploration?.picking)return;
 if(e.key==='Escape'){finish(null,true);return}
 if(!ready||e.repeat||drag)return;
 if(e.key.toLowerCase()==='z'&&(e.ctrlKey||e.metaKey)){e.preventDefault();undo()}
 else if(e.key.toLowerCase()==='r'&&!e.ctrlKey&&!e.metaKey)rotate();
 else if(e.key==='Delete')remove(selected);
});
// The regular menu works without loading any of the five buildings. A single
// promise also handles several navigation requests while the street loads.
let requestStreet=()=>{};
async function boot(){
 renderer=new T.WebGLRenderer({canvas:$('canvas'),antialias:!touchScreen,alpha:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio,touchScreen?1:1.45));
 controls=new OrbitControls(camera,renderer.domElement);
 controls.zoomToCursor=true;
 controls.mouseButtons.LEFT=null;
 controls.mouseButtons.MIDDLE=T.MOUSE.ROTATE;
 controls.maxPolarAngle=Math.PI*.475;controls.minDistance=1;controls.maxDistance=900;
 lighting=installDaylight({scene,renderer,render,wide:true,showWeatherControl:atHome});
 controls.enabled=!atHome;initHomeMenu();
 const outfit=collection?null:loadPlayerSkin().then(skin=>{skinIcon(skin);return skin});
 if(deferHome){
  document.body.dataset.loaded='menu';
  $('#loading').textContent='';$('#play').disabled=false;
  await new Promise(resolve=>{requestStreet=()=>resolve()});
 }
 board=makeWaterBoard(scene,unit,lighting);
 for(const id of ids){
  if(!window.frameElement?.isConnected)return;
  $('#loading').textContent='正在载入'+catalog[id].name+'　'+(models.size+1)+' / 5';
  if(touchScreen)await new Promise(resolve=>requestAnimationFrame(resolve));
  await load(id);
 }
 const skin=await outfit;
 const assembly=previewControls(resize);
 if(!collection)exploration=installExploration({scene,camera,controls,renderer,render,skin,unit,onExit:leaveGame,
  districts:()=>[byId(selected),...layout.filter(p=>p.id!==selected)].filter(Boolean).map(p=>[p.id,models.get(p.id)]),
  assembly});
 let hadWalker=false;
 function resize(){
  const {clientWidth:w,clientHeight:h}=$('main');
  if(!w||!h)return;
  if(drag)finish(null,true);
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
  if(atHome){if(ready)drawHome(0)}
  else if(exploration?.active)exploration.resize();
  else if(hadWalker)render();
  else if(ready)fit();
  hadWalker=!!exploration?.active;
 }
 controls.addEventListener('change',render);
 new ResizeObserver(resize).observe($('main'));
 resize();ready=true;place(layout);refresh();
 if(atHome)frameHome();else fit();
 if(collection){updateSplitButton(false);note(previewHelp)}
 else{$('#play').disabled=false;note(help)}
 window.__builderDebug={streets,camera,controls,propHit,board,homeCamera};
 $('#loading').textContent='';document.body.dataset.loaded='full';
}
const streetReady=boot().catch(e=>{console.error(e);$('#loading').textContent='拼接视图加载失败，请在支持 WebGL 2 的浏览器中打开。';parent.viewerFailed?.(window)});
