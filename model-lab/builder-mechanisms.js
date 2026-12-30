// Each row shares one vertical offset (studs). Keep neighbouring rooms side by
// side, and give the long cable rail its own level above both stations.
const liftRows={
 '70620':{8:'skiff',17:'white wood',29:'street',43:'fashion',56:'flat sushi',69:'tiles tower',81:'sign'},
 '70657':{8:'boat',19:'maps home dojo',32:'tea eaves arcade',45:'antenna balloon'},
 '71741':{9:'treat shop island',19:'balcony fan',30:'walk',43:'ice noodles',58:'museum',70:'zen ninja dome',82:'hidden craft',93:'control',104:'controlTop'},
 '71799':{9:'baker shop bridge',20:'bed smith home',32:'station sky',44:'store karaoke',57:'storetop bar',74:'spire sushi club',110:'cabin',130:'track'},
 '71837':{9:'ramen platform wall',23:'storage mech',40:'sky',54:'zane model magic',67:'modelRoof magicRoof',82:'crane'}
};
const streets=new Map(),mobileParts=new WeakSet(),still=matchMedia('(prefers-reduced-motion: reduce)');
const previewHelp='点击机关 · 按住拖动调节 · 中键旋转视角 · 双击复原';
let preview=collection,spread=0,unfolding=0,pressed=null,hovered=null,hoverFrame=0;
function prepareStreet(id,model,parts){
 const spec=setSpecs[id],room=new Map(),owner=new Map(),levels=[];
 const check=(ok,why)=>{if(!ok)throw Error(id+' · '+why)};
 function level(studs){
  const node=new T.Group(),fixed=new T.Group();
  node.name=id+'/level/'+studs;fixed.visible=false;node.add(fixed);model.add(node);
  const layer={node,fixed,rise:studs*unit,box:new T.Box3(),batches:new Map(),solids:[]};
  levels.push(layer);return layer;
 }
 const base=level(0);
 for(const [studs,names] of Object.entries(liftRows[id])){
  const layer=level(Number(studs));
  for(const key of names.split(' '))room.set(key,{node:layer.node,layer,pieces:[],shown:true,open:false,at:0});
 }
 for(const section of spec.modules){
  const j=room.get(section.id);check(j,'缺少拆分高度 '+section.id);
  for(const span of section.refs.split(' ')){
   const [lo,hi=lo]=span.split('-').map(Number);
   for(let k=lo;k<=hi;k++){
    const part=parts.get(k);check(part&&!owner.has(part),'模块归属异常 '+k);
    owner.set(part,j);j.pieces.push(part);
   }
  }
 }
 const layerOf=part=>owner.get(part)?.layer||base;
 for(const part of parts.values())layerOf(part).node.add(part);
 model.updateMatrixWorld(true);
 const crane=craneCable(id,parts,unit);
 let player;
 function updatePanel(){
  if(preview&&selected===id&&!exploration?.active)note(player.billboardHint()||previewHelp);
 }
 const context={ui:$('#program-bindings').content,spec,parts,model,unit,room,owner,camera,canvas,controls,check,still,clearHighlight,updatePanel,render,
  ready:()=>!!player&&preview&&!unfolding,
  refresh(){player.pose();if(model.visible)render()}};
 const ride=id==='71799'?marketRide({...context,rig:marketCable(parts,unit,room.get('station').node),sharedScene:true,canFocus:()=>false}):null;
 const programs=setPrograms[id]?installPrograms(setPrograms[id],context,ride):null;
 const refs=new Set(spec.groups.flatMap(g=>g.actions.flatMap(a=>a.refs)));
 const moving=new Map();
 for(const [key,p] of parts){
  if(!refs.has(key)&&!programs?.has(p)&&!ride?.has(p))continue;
  moving.set(key,p);mobileParts.add(p);
 }
 player=installMechanisms({...context,parts:moving,billboard:spec.billboard,programs,ride,hoverOnly:true,
  updateCable(){crane?.();ride?.visibility();programs?.visibility();lighting.invalidate()}});
 ride?.bindPlayer(player);
 const groups=player.setGroups(spec.groups);
 player.pose();
 function link(joined){
  ride?.link(joined);
  // Self-contained mechanisms can still operate on a raised floor. Pause
  // linkages spanning separated levels until the pieces are seated again.
  programs?.sync(false,player,g=>joined||g.modules.length<2);
 }
 const street={id,model,levels,layerOf,player,moving,groups,link};
 streets.set(id,street);
 return street;
}
function clearHighlight(){
 cancelAnimationFrame(hoverFrame);hoverFrame=0;
 $('#prop-label').hidden=true;
 if(hovered){const last=hovered;hovered=null;last.clearActionHighlight()}
 if(!pressed)canvas.style.cursor='';
}
// Only the nearest eligible moving part needs an occlusion test. Static
// geometry is drawn in batches but can be raycast individually in each layer.
function propHit(e){
 setRay(e);
 const bounds=new T.Box3(),epsilon=unit*1.5;
 let hit=null,nearest=Infinity;
 for(const street of streets.values()){
  if(!street.model.visible)continue;
  const {moving,player}=street;
  for(const part of moving.values()){
   if(!part.visible||!ray.ray.intersectsBox(bounds.copy(part.geometry.boundingBox).applyMatrix4(part.matrixWorld).expandByScalar(.01)))continue;
   const h=ray.intersectObject(part,true)[0];if(!h)continue;
   nearest=Math.min(nearest,h.distance);
   const group=player.actionFor(part);
   if(group&&(!hit||h.distance<hit.distance))hit={street,group,part,point:h.point,distance:h.distance};
  }
 }
 if(!hit||hit.distance>nearest+epsilon)return null;
 const limit=hit.distance-epsilon,at=V();
 for(const street of streets.values())if(street.model.visible)for(const layer of street.levels){
  const local=ray.ray.clone().applyMatrix4(layer.node.matrixWorld.clone().invert());
  if(!local.intersectsBox(layer.box))continue;
  for(const {part,box} of layer.solids){
   if(!local.intersectBox(box,at)||at.distanceTo(local.origin)>=limit&&!box.containsPoint(local.origin))continue;
   if(ray.intersectObject(part,false)[0]?.distance<limit)return null;
  }
 }
 return hit;
}
function aimAt(e){
 if(!ready||!preview||unfolding||pressed||exploration?.picking||e.buttons)return;
 cancelAnimationFrame(hoverFrame);
 hoverFrame=requestAnimationFrame(()=>{
  const hit=propHit(e);
  if(!hit||hit.group.billboard&&hit.group.actions.some(a=>a.frame)){clearHighlight();return}
  const {street,group,part}=hit,player=street.player,ad=player.adLabel(group,part);
  if(hovered!==player){clearHighlight();hovered=player}
  player.highlightAction(group,ad?part:null);
  canvas.style.cursor=group.draggable?'grab':'pointer';
  const label=$('#prop-label'),hint=group.tapToggleDrag?'单击开关 · 按住拖动':group.clickTravel?'到站单击换站 · 按住拖动':group.clickAction?'单击换层 · 按住拖动':group.draggable?'按住拖动':'单击操作';
  label.textContent=catalog[street.id].name+' · '+(ad||group.name+' · '+hint);label.hidden=false;
  const rect=canvas.getBoundingClientRect();
  label.style.left=Math.max(5,Math.min(rect.width-label.offsetWidth-5,e.clientX-rect.left+14))+'px';
  label.style.top=Math.max(5,e.clientY-rect.top-36)+'px';
 });
}
function pointerDown(e){
 clearHighlight();
 if(!ready||!preview||unfolding||pressed||e.button!==0||exploration?.picking)return;
 const hit=propHit(e);
 if(collection&&!hit&&e.pointerType==='touch')return;
 if(hit&&!exploration?.active&&hit.street.id!==selected)select(hit.street.id);
 const player=hit?.street.player;
 pressed={id:e.pointerId,x:e.clientX,y:e.clientY,hit,player,dragging:player?.dragStart(hit,e),moved:false};
 if(!document.pointerLockElement&&canvas.setPointerCapture)canvas.setPointerCapture(e.pointerId);
 e.preventDefault();
}
function pointerMove(e){
 if(!pressed){if(e.pointerType==='mouse')aimAt(e);return}
 if(pressed.id!==e.pointerId)return;
 if(Math.hypot(e.clientX-pressed.x,e.clientY-pressed.y)>5)pressed.moved=true;
 if(pressed.dragging)pressed.player.dragMove(e);
}
function pointerUp(e){
 if(!pressed||pressed.id!==e.pointerId||e.button!==0)return;
 const {player,dragging,hit,moved}=pressed;pressed=null;
 if(dragging)player.dragEnd(e);
 else if(hit&&!moved)player.play(hit.group,hit.part);
 canvas.style.cursor='';
}
function endGesture(){
 const down=pressed;pressed=null;
 if(down?.dragging)down.player.dragCancel();
 if(down&&canvas.hasPointerCapture(down.id))canvas.releasePointerCapture(down.id);
 clearHighlight();
}
function applySpread(value){
 spread=value;
 for(const {levels,model} of streets.values()){
  for(const layer of levels)layer.node.position.y=layer.rise*value;
  model.updateMatrixWorld(true);
 }
 lighting.frame(streetBounds(),value===0||value===1);
}
function updateSplitButton(open){
 if(collection){
  $('#dock-open').disabled=!!unfolding||open;
  $('#collection-reset').disabled=!!unfolding;
 }else{
  const button=$('#split');
  button.disabled=!!unfolding;
  button.textContent=open?'全部合并':'全部拆分';
 }
 document.body.dataset.spread=unfolding?'moving':open?'open':'closed';
}
function separate(open,instant=false){
 if(!preview)return;
 endGesture();
 cancelAnimationFrame(unfolding);unfolding=0;
 const from=spread,to=Number(open);
 if(open)for(const street of streets.values())street.link(false);
 const start=performance.now(),ms=instant||still.matches?0:760*Math.abs(to-from);
 function tick(now){
  const t=ms?T.MathUtils.clamp((now-start)/ms,0,1):1;
  applySpread(t===1?to:from+(to-from)*t*t*(3-2*t));
  unfolding=t===1?0:requestAnimationFrame(tick);
  if(t===1&&!open)for(const street of streets.values())street.link(true);
  if(t===0||t===1)updateSplitButton(open);
  fit();
  if(t===1)note(open?(collection?'已向上展开 · 全部复原后可操作跨层机关':'全部向上拆分 · 合并后可操作跨层机关'):previewHelp);
 }
 tick(start);
}
function reassemble(){if(spread||unfolding)separate(false,true)}
function panorama(){
 endGesture();reassemble();$('#dock-reset').click();fit();note(previewHelp);
}
function setPreview(on){
 if(collection||!ready||drag||pressed||exploration.active||exploration.picking)return;
 if(!on){reassemble();$('#dock-reset').click()}
 preview=on;
 document.body.toggleAttribute('data-preview',on);
 lighting.setWeatherControlVisible(on);
 $('h1').textContent=on?'场景预览':'场景搭建';
 parent.document.title=$('h1').textContent+' · 幻影忍者城市';
 canvas.setAttribute('aria-label',on?'点击或拖动机关，按住滚轮拖动旋转视角':'拖动建筑拼接，按住滚轮拖动旋转视角');
 if(on){
  if(!byId(selected))select(layout[0].id);
  updateSplitButton(false);
 }
 note(on?previewHelp:help);
}
function resetMechanisms(){
 endGesture();for(const {player} of streets.values())player.reset();render();note(previewHelp);
}
function previewControls(resize){
 $('#dock-reset').addEventListener('click',resetMechanisms);
 if(collection){
  canvas.setAttribute('aria-label','五件套街景，可旋转观察或操作机关');
  $('#dock-open').onclick=()=>separate(true);
  $('#collection-reset').onclick=()=>{
   resetMechanisms();
   if(spread)separate(false);else fit();
  };
 }else{
  $('#preview').disabled=false;
  $('#preview').onclick=()=>setPreview(true);$('#build').onclick=()=>setPreview(false);
  // Reuse the exploration entry buttons; keep the in-walk toolbar on the canvas.
  $('#split').after($('#explore-enter'),$('#explore-pick'));
  $('#split').onclick=()=>separate(spread===0);
  // Rejoin before choosing a landing or surveying collisions, in the original
  // click gesture so the browser can still lock the pointer immediately.
  for(const key of ['enter','pick'])$('#explore-'+key).addEventListener('click',()=>{
   endGesture();reassemble();
  },true);
 }
 canvas.addEventListener('pointerdown',e=>{
  if(!preview||e.button!==0||!e.isPrimary||exploration?.picking)return;
  pointerDown(e);
  if(!collection||pressed)e.stopImmediatePropagation();
 },true);
 canvas.addEventListener('pointermove',e=>{if(preview)pointerMove(e)});
 canvas.addEventListener('pointerup',pointerUp);
 for(const key of ['pointercancel','lostpointercapture'])canvas.addEventListener(key,e=>{if(pressed?.id===e.pointerId)endGesture()});
 canvas.addEventListener('pointerleave',clearHighlight);
 canvas.addEventListener('dblclick',e=>{if(preview&&e.button===0)panorama()});
 controls.addEventListener('start',clearHighlight);
 window.addEventListener('blur',endGesture);
 return {water:board.water,ready:()=>ready&&preview&&!drag&&!pressed&&!unfolding,panorama,resize,clearHighlight,endGesture,aimAt,pointerDown,pointerMove,pointerUp,
  get dragging(){return !!pressed?.dragging},movable:p=>mobileParts.has(p),
  tap(e){const hit=propHit(e);if(hit)hit.street.player.play(hit.group,hit.part)},
  setExploring(){endGesture()}};
}
