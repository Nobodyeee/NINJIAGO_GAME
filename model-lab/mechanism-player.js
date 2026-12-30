// Shared by the standalone model and the action group editor.
// Pivots are stored in studs in the assembled model.
function installMechanisms({model,camera,parts,unit,render,controls,updatePanel,clearHighlight,billboard,updateCable,ride,programs,hoverOnly=false}){
 let actions=[],runtimeGroups=[],dragState=null,pendingTapDrag=null,restoreControls=true;
 const byPart=new Map();
 const axes={x:[1,0,0],y:[0,1,0],z:[0,0,1]};
 const original=new Map(),parentAtRest=new Map();
 model.updateMatrixWorld(true);
 for(const p of parts.values()){
  original.set(p,{position:p.position.clone(),quaternion:p.quaternion.clone(),material:p.material});
  if(!parentAtRest.has(p.parent)){
   const transform=model.matrixWorld.clone().invert().multiply(p.parent.matrixWorld);
   parentAtRest.set(p.parent,{toModel:transform,toLocal:transform.clone().invert()});
  }
 }
 // A step is expressed in the assembled frame. Post-multiplying it onto each
 // brick's earlier motion carries both the hinge point and its direction.
 // E.g. cover = lift * turn * open, binding = lift * turn.
 function appendMotion(frames,action,value){
  if(!value)return;
  const direction=directionOf(action);
  if(!direction)return; // incomplete editor draft
  const motion=mechanismMotion(frames,unit);
  if(action.transform==='translate')motion.translate(action.refs,direction,value);
  else motion.rotate(action.refs,action.pivot,direction,value);
 }
 // Keep simultaneous actions in their original application order (rightmost
 // matrix first). Do not reorder the stored actions or coupling indices.
 const poseOrder=list=>list.slice().reverse().sort((a,b)=>a.step-b.step);
 const amount=a=>a.transform==='translate'?Number(a.distance||0):Number(a.angleDeg||0);
 function motionFrames(list){
  const frames=new Map();
  for(const a of list)appendMotion(frames,a,a.current);
  return frames;
 }
 function pose(frames=motionFrames(actions)){
  programs?.pose(frames);
  for(const [p,rest] of original){
   p.position.copy(rest.position);p.quaternion.copy(rest.quaternion);
  }
  const local=new T.Matrix4(),rotation=new T.Quaternion();
  for(const [ref,frame] of frames){
   const p=parts.get(ref),{toLocal,toModel}=parentAtRest.get(p.parent);
   local.multiplyMatrices(toLocal,frame).multiply(toModel);
   p.position.applyMatrix4(local);
   p.quaternion.premultiply(rotation.setFromRotationMatrix(local));
  }
  if(swap||boards.some(b=>b.piece!==b.home))placeBoards();
  ride?.pose();
  updateCable?.();
 }
 // The authored motion describes slots in the arcade. Keep those transforms
 // independent of the actual printed pieces occupying them.
 const boards=billboard?[billboard.display,...billboard.spares].map(ref=>{
  const home=parts.get(ref);
  return {home,piece:home,center:V(),rotation:new T.Quaternion()};
 }):[];
 const display=boards[0];
 const center=display?.home.geometry.boundingBox.getCenter(V());
 const flip=new T.Quaternion().setFromAxisAngle(V(1,0,0),Math.PI);
 let swap=null;
 function placeBoards(){
  // All five identical panels share a parent. Snapshot each slot before
  // placing its occupant so swaps also work with the arcade detached.
  for(const b of boards){
   b.rotation.copy(b.home.quaternion);
   b.center.copy(center).applyQuaternion(b.rotation).add(b.home.position);
  }
  for(const b of boards){
   const p=b.piece;
   p.quaternion.copy(b.rotation);
   // Sticker 14 is printed on -Z and the four spares on +Z. Flip around
   // the middle of the panel, preserving the printed top edge (local -X).
   if((p===display.home)!==(b===display))p.quaternion.multiply(flip);
   p.position.copy(b.center);
   if(swap&&(b===display||b===swap.spare)){
    const next=b===display?swap.spare:display;
    p.position.lerp(next.center,swap.t);
    // Pass in separate depth lanes in front of the open doors.
    p.position.z+=Math.sin(Math.PI*swap.t)*unit*(b===display ? .9 : 3.5);
   }
   p.position.sub(center.clone().applyQuaternion(p.quaternion));
  }
 }
 function adChoice(group,part){
  return group.billboard&&group.open&&boards.find(b=>b.piece===part);
 }
 function adLabel(group,part){
  const choice=adChoice(group,part);
  if(!choice)return '';
  return choice===display?'当前广告 · 点击保留并收起':'备用广告 · 点击替换并收起';
 }
 function billboardHint(){
  if(!display?.home.visible)return '';
  const group=runtimeGroups.find(g=>g.billboard);
  if(!group)return '';
  if(group.actions.some(a=>a.frame))return group.open?'正在收起广告牌…':'展开后，点击想展示的广告。';
  if(group.open)return '点击备用广告替换，点击当前广告收起。';
  return display.piece!==display.home?'已换上新广告，可在游戏厅左侧查看。':'';
 }
 function moved(){
  return !!ride?.moved||!!programs?.moved||actions.some(a=>a.frame||a.current!==0)||!!dragState||!!pendingTapDrag||boards.some(b=>b.piece!==b.home);
 }
 function tapTarget(group,action,opening){
  const override=opening?group.tapToggleOpenValue:group.tapToggleClosedValue;
  return Number.isFinite(override)?Number(override):opening?amount(action):0;
 }
 function cancelDrag(){
  ride?.endDrag();
  if(pendingTapDrag){
   controls.enabled=pendingTapDrag.enabled;
   pendingTapDrag=null;
   const canvas=document.querySelector('canvas');if(canvas)canvas.style.cursor='';
   render();
  }
  if(!dragState)return;
  const gesture=dragState.gesture;
  controls.enabled=restoreControls;
  dragState=null;
  gesture?.end?.();
  const canvas=document.querySelector('canvas');if(canvas)canvas.style.cursor='';
  render();
 }
 function restToWorldFor(refs,frames){
  const parent=parts.get(refs?.[0])?.parent||model;
  const matrix=parent.matrixWorld.clone();
  const record=parentAtRest.get(parent);
  if(parent!==model&&record)matrix.multiply(record.toLocal);
  const carried=frames.get(refs[0]);
  if(carried)matrix.multiply(carried);
  return matrix;
 }
 const dragRaycaster=new T.Raycaster();
 function coupledDelta(coupling,delta){
  if(coupling?.mode==='sync-rotate')return transmission.gear(delta,Number(coupling.ratio||1));
  if(coupling?.mode==='rotate-translate')return transmission.travel(delta,Number(coupling.circumference||0));
  return 0;
 }
 function uncoupledDelta(coupling,delta){
  if(coupling?.mode==='sync-rotate')return delta*Number(coupling.ratio||1);
  if(coupling?.mode==='rotate-translate'){
   const circumference=Number(coupling.circumference||0);
   return circumference?transmission.turn(delta,circumference):0;
  }
  return 0;
 }
 function limitCoupledValue(action,value){
  return action.unbounded?value:Math.max(action.minValue,Math.min(action.maxValue,value));
 }
 // Propagate in both directions so either end of a linkage can be dragged.
 // The configured source remains the reference for the ratio or circumference.
 function propagateCoupling(group,driver,starts){
  const queue=[driver],seen=new Set();
  while(queue.length){
   const current=queue.shift();
   if(!current||seen.has(current.order))continue;
   seen.add(current.order);
   const base=starts.get(current)??current.current;
   const delta=current.current-base;
   for(const follower of group.actions){
    const coupling=follower.coupling;
    if(!coupling||Number(coupling.source)!==current.order)continue;
    const followerBase=starts.get(follower)??follower.current;
    follower.current=limitCoupledValue(follower,followerBase+coupledDelta(coupling,delta));
    queue.push(follower);
   }
   const upstream=current.coupling;
   const source=upstream&&group.actions[Number(upstream.source)];
   if(source&&source!==current){
    const sourceBase=starts.get(source)??source.current;
    source.current=limitCoupledValue(source,sourceBase+uncoupledDelta(upstream,delta));
    queue.push(source);
   }
  }
 }
 function screenRay(e){
  const canvas=document.querySelector('canvas');
  const rect=canvas.getBoundingClientRect();
  const point=new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
  dragRaycaster.setFromCamera(point,camera);
  return dragRaycaster.ray.clone();
 }
 function findContinuous(hit){
  const groups=byPart.get(hit?.part)||[];
  for(const group of groups){
   const action=group.actions.find(a=>a.type==='continuous'&&a.refs.includes(Number(hit.part.userData.ref)));
   if(action)return {group,action};
  }
  return null;
 }
 function dragStart(hit,e,forceDrag=false){
  if(pendingTapDrag)return true;
  if(e.button!==0||!hit||dragState||ride?.dragging)return false;
  if(ride&&!byPart.has(hit.part)&&ride.actionFor(hit.part)){
   return ride.startDrag(hit,e,ride.actionFor(hit.part),screenRay(e));
  }
  const special=!byPart.has(hit.part)&&programs?.actionFor(hit.part);
  if(special){
   if(e.shiftKey||!special.draggable)return false;
   const gesture=special.program.startDrag(hit,e,screenRay(e));
   if(!gesture)return false;
   dragState={id:e.pointerId,gesture};
   return beginDrag(special);
  }
  const found=findContinuous(hit);
  if(!found)return false;
  if(found.group.tapToggleDrag&&!forceDrag){
   const event={button:e.button,pointerId:e.pointerId,clientX:e.clientX,clientY:e.clientY};
   pendingTapDrag={id:e.pointerId,hit,event,group:found.group,enabled:controls.enabled};
   controls.enabled=false;
   const canvas=document.querySelector('canvas');if(canvas)canvas.style.cursor='grab';
   return true;
  }
  if(!found.action.pivot)return false;
  if(!directionOf(found.action))return false;
  model.updateMatrixWorld(true);
  const {group,action}=found;
  const prior=actions.filter(a=>a.group.index<group.index||a.group===group&&a.step<action.step);
  const matrix=restToWorldFor(action.refs,motionFrames(prior));
  const pivot=V(...action.pivot).multiplyScalar(unit).applyMatrix4(matrix);
  const axis=V(...directionOf(action)).transformDirection(matrix).normalize();
  const line=screenRay(e);
  if(action.transform==='translate'){
   dragState={id:e.pointerId,action,group,kind:'translate',origin:pivot,axis,startParam:axisLineParam(line,pivot,axis,hit.point),baseValue:action.current,starts:new Map(group.actions.map(a=>[a,a.current]))};
  }else{
   const fallback=hit.point.clone().sub(pivot).projectOnPlane(axis);
   if(fallback.lengthSq()<1e-8)return false;
   // With the eye below a high hinge, the pointer ray may never reach
   // the pivot plane. Use the parallel plane through the grabbed surface.
   const plane=new T.Plane().setFromNormalAndCoplanarPoint(axis,hit.point);
   const startVec=fallback.normalize();
   let screen=null;
   if(Math.abs(line.direction.dot(axis))<.07){
    // Edge-on circles project to a line. Measure the drag along its tangent.
    const tip=hit.point.clone().addScaledVector(V().crossVectors(axis,startVec),unit).project(camera);
    const at=hit.point.clone().project(camera),rect=document.querySelector('canvas').getBoundingClientRect();
    const tangent=new T.Vector2((tip.x-at.x)*rect.width,(at.y-tip.y)*rect.height).multiplyScalar(.5);
    if(tangent.lengthSq()<1)tangent.set(1,0);
    screen={x:e.clientX,y:e.clientY,tangent:tangent.normalize(),scale:180/Math.max(90,rect.height*.36)};
   }
   dragState={id:e.pointerId,action,group,kind:'rotate',origin:pivot,axis,plane,startVec,screen,baseValue:action.current,starts:new Map(group.actions.map(a=>[a,a.current]))};
  }
  return beginDrag(group);
 }
 function beginDrag(group){
  restoreControls=controls.enabled;
  controls.enabled=false;
  if(!hoverOnly)highlightAction(group);
  const canvas=document.querySelector('canvas');if(canvas)canvas.style.cursor='grabbing';
  render();
  return true;
 }
 function dragMove(e){
  if(pendingTapDrag){
   const pending=pendingTapDrag;
   if(e.pointerId!=null&&pending.id!=null&&e.pointerId!==pending.id)return false;
   if(!(e.buttons&1))return dragEnd(e);
   if(Math.hypot(e.clientX-pending.event.clientX,e.clientY-pending.event.clientY)<=5)return true;
   pendingTapDrag=null;
   controls.enabled=pending.enabled;
   if(!dragStart(pending.hit,pending.event,true))return false;
   return dragMove(e);
  }
  if(ride?.dragging)return ride.move(e);
  if(!dragState||(e.pointerId!=null&&dragState.id!==e.pointerId))return false;
  if(!(e.buttons&1)){dragEnd(e);return true}
  const state=dragState,line=screenRay(e),action=state.action;
  if(state.gesture){state.gesture.move(e,line);return true}
  let value=state.baseValue;
  if(state.kind==='translate'){
   value+= (axisLineParam(line,state.origin,state.axis,state.origin)-state.startParam)/unit;
  }else if(state.screen){
   const {x,y,tangent,scale}=state.screen;
   value+=((e.clientX-x)*tangent.x+(e.clientY-y)*tangent.y)*scale;
  }else{
   const point=line.intersectPlane(state.plane,V());
   if(!point)return true;
   const current=point.sub(state.origin).projectOnPlane(state.axis);
   if(current.lengthSq()<1e-8)return true;
   const angle=Math.atan2(state.axis.dot(state.startVec.clone().cross(current)),state.startVec.dot(current));
   // Accumulate successive signed deltas across the ±180° seam.
   state.startVec.copy(current).normalize();
   value=action.current+T.MathUtils.radToDeg(angle);
  }
  if(!action.unbounded)value=Math.max(action.minValue,Math.min(action.maxValue,value));
  action.current=value;
  propagateCoupling(state.group,action,state.starts);
  pose();render();
  return true;
 }
 function dragEnd(e){
  if(pendingTapDrag){
   const pending=pendingTapDrag;
   if(e?.pointerId!=null&&pending.id!=null&&e.pointerId!==pending.id)return false;
   pendingTapDrag=null;controls.enabled=pending.enabled;
   const canvas=document.querySelector('canvas');if(canvas)canvas.style.cursor='';
   play(pending.group,pending.hit.part);
   updatePanel();render();
   return true;
  }
  if(ride?.dragging)return ride.endDrag(e);
  if(!dragState||(e.pointerId!=null&&dragState.id!==e.pointerId))return false;
  const group=dragState.group;
  cancelDrag();
  if(group?.tapToggleDrag){
   const driver=group.actions.find(a=>!a.coupling)||group.actions[0];
   const closed=Number.isFinite(group.tapToggleClosedValue)?group.tapToggleClosedValue:0;
   const opened=Number.isFinite(group.tapToggleOpenValue)?group.tapToggleOpenValue:amount(driver);
   if(opened!==closed)group.open=Math.abs((driver.current-closed)/(opened-closed))>=.5;
  }
  updatePanel();
  return true;
 }
 function dragCancel(){cancelDrag()}
 function reset(){
  cancelDrag();
  ride?.reset();
  programs?.reset();
  swap=null;
  for(const b of boards)b.piece=b.home;
  for(const a of actions){
   cancelAnimationFrame(a.frame);a.frame=0;
   a.current=a.group?.initialOpen&&a.group?.tapToggleDrag?tapTarget(a.group,a,true):0;
  }
  for(const g of runtimeGroups){g.open=!!g.initialOpen;g.button?.removeAttribute('aria-busy')}
  pose();
 }
 function toggleTapDragGroup(group){
  const closing=!!group.open;
  const openAt=a=>tapTarget(group,a,true);
  const closedAt=a=>tapTarget(group,a,false);
  for(const a of group.actions)cancelAnimationFrame(a.frame);
  const start=new Map(group.actions.map(a=>[a,a.current]));
  const end=new Map(group.actions.map(a=>[a,closing?closedAt(a):openAt(a)]));
  const span=Math.max(0,...group.actions.map(a=>Math.abs(end.get(a)-start.get(a))));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const duration=reduced?0:Math.max(180,Math.min(520,span*5));
  const begin=performance.now();
  clearHighlight();
  function tick(now){
   const t=duration?T.MathUtils.clamp((now-begin)/duration,0,1):1;
   const u=t*t*(3-2*t);
   for(const a of group.actions)a.current=start.get(a)+(end.get(a)-start.get(a))*u;
   pose();render();
   const next=t<1?requestAnimationFrame(tick):0;
   for(const a of group.actions)a.frame=next;
   if(!next){group.open=!closing;updatePanel()}
  }
  const first=requestAnimationFrame(tick);
  for(const a of group.actions)a.frame=first;
  updatePanel();
 }
 function play(group,part){
  if(group.program){
   if(group.joined){clearHighlight();group.program.play?.(part)}
   return;
  }
  if(ride?.play(group))return;
  if(group.tapToggleDrag){toggleTapDragGroup(group);return}
  if(group.draggable)return;
  const list=group.actions;
  const once=group.playbackMode==='once';
  if((once||group.billboard)&&list.some(x=>x.frame))return;
  const choice=adChoice(group,part);
  const exchange=choice&&choice!==display;
  if(exchange)swap={spare:choice,t:0};
  clearHighlight();
  for(const x of list)cancelAnimationFrame(x.frame);
  // A one-shot group holds its final pose until the next trigger. Rewind
  // only this group's values, leaving the other mechanisms where they are.
  if(once){
   for(const x of list)x.current=0;
   pose();render();
  }
  const hasToggle=!once&&list.some(x=>x.type==='toggle');
  const closing=hasToggle&&group.open;
  const ordered=[...list].sort((a,b)=>a.step-b.step||a.order-b.order);
  if(closing)ordered.reverse();
  const steps=[];
  for(const x of ordered){
   let bucket=steps.find(s=>s.step===x.step);
   if(!bucket){bucket={step:x.step,items:[],delay:0};steps.push(bucket)}
   bucket.items.push(x);bucket.delay=Math.max(bucket.delay,Number(x.delayMs||0));
  }
  const exchangeMs=exchange&&!matchMedia('(prefers-reduced-motion: reduce)').matches?600:0;
  const schedule=new Map();let cursor=exchangeMs;
  for(const bucket of steps){
   cursor+=bucket.delay;
   for(const x of bucket.items)schedule.set(x,cursor);
   cursor+=450;
  }
  const start=new Map(list.map(x=>[x,x.current]));
  const end=new Map(list.map(x=>[x,x.type==='spin'?x.current+amount(x):closing?0:amount(x)]));
  const begin=performance.now();
  group.button?.setAttribute('aria-busy','true');
  function tick(now){
   let done=true;
   if(exchange&&swap){
    const f=exchangeMs?T.MathUtils.clamp((now-begin)/exchangeMs,0,1):1;
    swap.t=f*f*(3-2*f);
    if(f===1){
     [display.piece,choice.piece]=[choice.piece,display.piece];
     swap=null;
    }
   }
   for(const x of list){
    const f=Math.min(1,Math.max(0,(now-begin-schedule.get(x))/450));
    const s=f*f*(3-2*f);
    x.current=start.get(x)+(end.get(x)-start.get(x))*s;
    if(f<1)done=false;
    if(f===1&&x.type==='spin'&&x.transform==='rotate')x.current%=360;
   }
   pose();render();
   const next=done?0:requestAnimationFrame(tick);
   for(const x of list)x.frame=next;
   if(!next){
    group.open=hasToggle&&!closing;
    group.button?.removeAttribute('aria-busy');
    if(group.billboard)clearHighlight();
    updatePanel();
   }
  }
  const first=requestAnimationFrame(tick);
  for(const x of list)x.frame=first;
  updatePanel();
 }
 function setGroups(saved){
  reset();byPart.clear();actions=[];
  runtimeGroups=saved.map((item,index)=>{
   const group={...item,open:!!item.initialOpen,index,actions:[]};
   group.tapToggleDrag=item.tapToggleDrag===true||(/门|窗|卷帘/.test(item.name)&&item.actions.every(a=>a.type==='continuous'));
   for(const [order,itemAction] of item.actions.entries()){
    const a={...itemAction,group,order,current:group.initialOpen&&group.tapToggleDrag?tapTarget(group,itemAction,true):0,frame:0};
    group.actions.push(a);
    for(const ref of a.refs){
     const p=parts.get(ref);if(!p||group.triggerMode==='button')continue;
     if(!byPart.has(p))byPart.set(p,[]);
     // A smaller control mounted on a moving carrier keeps its own hit target.
     const targets=byPart.get(p);
     if(!targets.includes(group)){
      const carrier=targets.findIndex(g=>g.actions.some(a=>a.refs.length>itemAction.refs.length&&itemAction.refs.every(id=>a.refs.includes(id))));
      targets.splice(carrier<0?targets.length:carrier,0,group);
     }
    }
   }
   actions.push(...poseOrder(group.actions));
   group.draggable=group.actions.some(a=>a.type==='continuous');
   // Match the bound panels, including renamed groups from local JSON.
   group.billboard=!!display&&!group.draggable&&group.playbackMode!=='once'&&
    boards.every(b=>byPart.get(b.home)?.includes(group));
   return group;
  });
  return runtimeGroups;
 }
 function directionOf(d){
  if(!d.pivot)return null;
  if(d.direction!=='ab')return axes[d.direction];
  if(!d.b)return null;
  const line=V(...d.b).sub(V(...d.pivot));
  return line.length()>.0001?line.normalize().toArray():null;
 }
 const tints=new Map();
 function shade(p,style){
  const mat=original.get(p).material;
  if(!style){p.material=mat;return}
  const id=mat.uuid+style;
  if(!tints.has(id)){
   const copy=mat.clone();
   copy.emissive.setHex(0x6ee7c2);
   // The layout viewer only tints the surface. In particular, glass keeps
   // its transparency, depth settings and the original print above it.
   copy.color.lerp(copy.emissive,hoverOnly?.12:.58);
   copy.emissiveIntensity=hoverOnly?.035:.34;
   if(!hoverOnly){copy.opacity=1;copy.transparent=false;copy.depthWrite=true}
   tints.set(id,copy);
  }
  p.material=tints.get(id);
 }
 let actionHot=null,hotPieces=[];
 function clearActionHighlight(){
  if(!actionHot)return;
  for(const p of hotPieces)shade(p,null);
  actionHot=null;hotPieces=[];
  render();
 }
 function highlightAction(group,part=null){
  if(actionHot===(part||group))return;
  clearActionHighlight();
  if(!group)return;
  actionHot=part||group;
  hotPieces=part?[part]:[...new Set(group.actions.flatMap(a=>a.refs))].map(k=>parts.get(k));
  for(const p of hotPieces)shade(p,'mechanism');
  render();
 }
 return {menuPrograms:programs?.menu||[],play,dragStart,dragMove,dragEnd,dragCancel,reset,moved,adLabel,billboardHint,highlightAction,clearActionHighlight,
  get dragging(){return !!dragState||!!pendingTapDrag||!!ride?.dragging},actionFor:p=>byPart.get(p)?.[0]||ride?.actionFor(p)||programs?.actionFor(p),setGroups,byPart,
  directionOf,poseOrder,amount,appendMotion,pose,restToWorldFor,shade};
}
