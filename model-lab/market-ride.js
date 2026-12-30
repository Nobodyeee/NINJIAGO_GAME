// Built-in linkage outside the editable JSON library. User-authored groups on
// the same part still get first pick. One signed rail distance drives all poses.
function marketRide({rig,parts,unit,camera,canvas,controls,model,render,aim,fit,front,clearHighlight,
                     viewport,updatePanel,visibility,focusMode,canFocus,still,sharedScene=false,ui=document}){
 const {up,down,axis,car,main,drive}=rig;
 const menu=ui.querySelector('#cable-panel'),slider=ui.querySelector('#cable-trip'),output=ui.querySelector('#cable-status'),pause=ui.querySelector('#cable-pause');
 const higher=ui.querySelector('#cable-up'),lower=ui.querySelector('#cable-down'),views=menu.querySelectorAll('[data-cable-view]');
 const rampButton=ui.querySelector('#cable-ramp'),rampParts=new Set(rig.ramp.map(id=>parts.get(id))),help=menu.querySelector('p');
 if(sharedScene){
  for(const button of views)button.remove();
  help.textContent='拖动车厢或手轮，到站后点前挡板开合。关好挡板后点车厢换站。';
 }
 const defaultHelp=help.textContent;
 const rampGroup={name:'车厢前挡板',builtin:true,actions:[{refs:rig.ramp}]};
 const bound=new Map(),gates=new Set(rig.gate.map(id=>parts.get(id)));
 function bind(name,refs,mode){
  const group={name,draggable:true,mode,clickTravel:mode==='ride',actions:[{refs}],builtin:true};
  for(const ref of refs)bound.set(parts.get(ref),group);
 }
 bind('缆车升降',[...car,2177],'ride');
 bind('卷筒传动',drive,'wheel');
 let distance=0,joined=true,run=null,drag=null,view='',player=null,previous=0;
 let opening=0,fold=null;
 const atStation=()=>joined&&!run&&(distance===up||distance===down);
 slider.min=up;slider.max=down;slider.value=0;
 const panelState=()=>{
  slider.value=distance;
  output.textContent=!joined?'已脱钩':distance===up?'上站':distance===down?'下站':
   (run?run.to===up?'上行 · ':'下行 · ':'')+Math.round((distance-up)/(down-up)*100)+'%';
  pause.disabled=!run&&!fold?.trip;
  higher.disabled=!joined||distance===up&&!run||run?.to===up||fold?.trip===up;
  lower.disabled=!joined||distance===down&&!run||run?.to===down||fold?.trip===down;
  slider.disabled=!joined||!!fold||opening>0;
  const hint=opening||fold?'先收起挡板再手动拖动。点上行或下行可自动收板后发车。':defaultHelp;
  if(help.textContent!==hint)help.textContent=hint;
  rampButton.disabled=!atStation()||!!fold;
  rampButton.textContent=fold?(fold.trip?'收起后发车':fold.to?'正在放下':'正在收起'):opening?'收起挡板':'放下挡板';
  rampGroup.open=!!opening;
  for(const button of views){
   button.disabled=!joined;
   button.setAttribute('aria-pressed',String(button.dataset.cableView===view));
  }
 };
 const choose=(d)=>{
  distance=T.MathUtils.clamp(d,up,down);
  if((view==='hook'||view==='boarding')&&distance!==previous){
   const delta=axis.clone().multiplyScalar((distance-previous)*unit);
   camera.position.add(delta);controls.target.add(delta);
  }
  previous=distance;
  player.pose();panelState();render();
  if(!sharedScene)$('#dock-reset').disabled=!distance&&!run&&!view&&!player.moved()&&!document.body.dataset.dockOpen;
 };
 function stop(){
  if(run)cancelAnimationFrame(run.frame);
  if(fold)fold.trip=null;
  run=null;panelState();
 }
 function foldRamp(to,trip=null){
  if(fold)cancelAnimationFrame(fold.frame);
  clearHighlight();
  const from=opening,start=performance.now(),ms=still.matches?0:600*Math.abs(to-from);
  function tick(now){
   const t=ms?T.MathUtils.clamp((now-start)/ms,0,1):1;
   opening=from+(to-from)*t*t*(3-2*t);
   const next=fold.trip;
   if(t===1){opening=to;fold=null}
   else fold.frame=requestAnimationFrame(tick);
   choose(distance);
   if(t===1&&next!=null)go(next);
  }
  fold={to,trip};tick(start);
 }
 function toggleRamp(){
  if(atStation()&&!fold&&!drag)foldRamp(opening?0:1);
 }
 rampButton.onclick=toggleRamp;
 function go(to){
  if(!joined)return;
  stop();clearHighlight();
  if(fold||opening){foldRamp(0,to);return}
  if(still.matches||distance===to){choose(to);return}
  const start=performance.now(),from=distance,ms=Math.max(480,Math.abs(to-from)*169);
  function tick(now){
   const t=T.MathUtils.clamp((now-start)/ms,0,1);
   // Constant cruising speed with acceleration and braking at the ends.
   const a=.12,u=t<a?t*t/(2*a):t>1-a?1-a-(1-t)**2/(2*a):t-a/2;
   if(t===1)run=null;
   else run.frame=requestAnimationFrame(tick);
   choose(t===1?to:from+(to-from)*u/(1-a));
  }
  run={to,frame:requestAnimationFrame(tick)};panelState();
 }
 higher.onclick=()=>go(up);lower.onclick=()=>go(down);
 pause.onclick=()=>{stop();updatePanel()};
 slider.oninput=()=>{
  if(slider.disabled){panelState();return}
  const next=Number(slider.value);stop();choose(next);
 };
 function review(name){
  clearHighlight();
  view=name===view?'':name;
  visibility();focusMode(!!view);viewport();
  if(view){
   const keep=new Set([...car,2177,...drive]);
   if(view==='gear')for(const ref of [2166,2167,2168,2169,2170,2171,2172,2173,2174,2175,2212,2215])keep.add(ref);
   if(view==='gate')for(const ref of [...rig.gate,...rig.fixedDeck])keep.add(ref);
   if(view==='boarding'){
    // Keep both landing surfaces and their edges in the tracking close-up.
    for(const [lo,hi] of [[1792,1919],[2090,2095],[2731,2735],[2764,2782],[2788,2788],[2794,2795],[2813,2822]]){
     for(let ref=lo;ref<=hi;ref++)keep.add(ref);
    }
   }
   if(view==='path'||view==='hook')for(let ref=4062;ref<=4082;ref++)keep.add(ref);
   for(const [ref,p] of parts)p.visible=keep.has(ref);
   const {side}=viewport(),scale=Math.max(1,1.25/((innerWidth-side)/innerHeight));
   const hook=rig.pin.clone().addScaledVector(axis,distance);
   const [center,eye]={
    hook:[hook.add(V(-.92,.35,0)),[-3,-2,9]],
    spool:[V(-28.65,34.8,-.5),[6,4,-2]],
    gear:[V(-29.55,35.6,-3.3),[12,7,-13]],
    gate:[V(-20.7,20.7,.5),[-18,18,26]],
    boarding:[V(-1.55,16.9,3.9).addScaledVector(axis,distance),[-5,11,16]],
    path:[V(-1,22,.4),[0,4,89]]
   }[view];
   const at=center.multiplyScalar(unit);
   aim({at,eye:at.clone().add(V(...eye).multiplyScalar(unit*scale))});
  }else{
   model.updateMatrixWorld(true);aim(fit(front()));
  }
  panelState();render();updatePanel();
 }
 for(const b of views)b.onclick=()=>{if(canFocus())review(b.dataset.cableView)};
 function leaveView(){if(view)review('')}
 function endDrag(e){
  if(!drag||e&&e.pointerId!=null&&drag.id!==e.pointerId)return false;
  const clicked=!drag.moved,mode=drag.mode;
  controls.enabled=drag.enabled;canvas.style.cursor='';
  drag=null;
  if(clicked&&mode==='ride'&&atStation()&&!opening&&!fold)go(distance===up?down:up);
  else if(distance<up+.005||distance>down-.005)choose(distance<0?up:down);
  return true;
 }
 function startDrag(hit,e,group,ray){
  if(!joined||!group?.builtin||group===rampGroup||drag||e.shiftKey||fold||opening||run)return false;
  stop();
  const id=Number(hit.part.userData.ref),screen=camera.clone();
  screen.updateMatrixWorld();
  const wheel=group.mode==='wheel',axisZ=V(0,0,1).transformDirection(model.matrixWorld);
  const rail=axis.clone().transformDirection(model.matrixWorld);
  const origin=wheel?parts.get(id).getWorldPosition(V()):hit.point.clone();
  const vector=hit.point.clone().sub(origin).projectOnPlane(axisZ);
  const plane=new T.Plane().setFromNormalAndCoplanarPoint(axisZ,hit.point);
  const edgeOn=wheel&&(Math.abs(ray.direction.dot(axisZ))<.12||vector.length()<.12*unit);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,enabled:controls.enabled,start:distance,wheel,mode:group.mode,origin,plane,vector,rail,axisZ,moved:false,
   ratio:main.includes(id)?-20/12:1,edgeOn,screen};
  controls.enabled=false;canvas.style.cursor='grabbing';
  return true;
 }
 function move(e){
  if(!drag||e.pointerId!=null&&e.pointerId!==drag.id)return false;
  if(!(e.buttons&1))return endDrag(e);
  const d=drag;
  if(!d.moved&&Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<5)return true;
  const rect=canvas.getBoundingClientRect();
  const ray=new T.Raycaster();
  ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},d.screen);
  if(!d.wheel){
   // Solve the closest point to the pointer ray, not a fixed pixels/stud scale.
   const along=axisLineParam(ray.ray,d.origin,d.rail);
   d.moved=true;
   if(Math.abs(d.start+along/unit-distance)>1e-6)choose(d.start+along/unit)
  }else{
   let radians=(e.clientX-d.x)*.035;
   if(!d.edgeOn){
    const at=ray.ray.intersectPlane(d.plane,V());
    if(!at)return true;
    const v=at.sub(d.origin).projectOnPlane(d.axisZ);
    if(v.lengthSq()<.0001)return true;
    radians=Math.atan2(d.axisZ.dot(d.vector.clone().cross(v)),d.vector.dot(v));
    d.vector.copy(v);
   }
   d.x=e.clientX;
   if(Math.abs(radians)>1e-7){d.moved=true;choose(rig.fromAngle(distance,radians*d.ratio))}
  }
  return true;
 }
 function reset(){
  if(fold)cancelAnimationFrame(fold.frame);
  fold=null;opening=0;
  stop();endDrag();leaveView();distance=previous=0;panelState();
 }
 function link(ok){
  if(joined===ok)return;
  joined=ok;reset();player.pose();
 }
 panelState();
 return {
  bindPlayer(p){player=p},link,leaveView,reset,move,startDrag,endDrag,
  pose(){rig.pose(distance,joined,opening);rig.visible(joined)},
  play(group){if(group!==rampGroup)return false;toggleRamp();return true},
  visibility(){rig.visible(joined)},
  actionFor:p=>atStation()&&rampParts.has(p)?rampGroup:joined?bound.get(p):null,
  has:p=>bound.has(p)||gates.has(p),
  get moved(){return !!(distance||run||view)},get dragging(){return !!drag}
 };
}
