// One joint per assembly, using stable part refs from the original LXF or
// Studio import. Keep local transforms and decal children intact.
function installDocks({model,camera,controls,renderer,render,floor},spec){
 const panel=$('#dock-panel'),canvas=renderer.domElement,label=$('#dock-label');
 const compact=matchMedia('(max-width:900px),(max-height:679px)');
 const still=matchMedia('(prefers-reduced-motion: reduce)');
 const unit=spec.stud, room=new Map(), owner=new Map(), parts=new Map();
 const base={id:'base',node:new T.Group(),pieces:[]};
 const joints=spec.modules;
 const check=(ok,why)=>{if(!ok)throw new Error(spec.set+' · '+why)};
 if(panel){
  const plan=panel.querySelector('.dock-plan');
  panel.setAttribute('aria-label',spec.title+'模块拆装');
  panel.classList.toggle('large',joints.length>10);
  $('#dock-back').textContent='← 返回'+spec.title;
  function addButton(parent,id){
   const button=document.createElement('button');
   button.dataset.joint=id;parent.append(button);
  }
  for(const [title,keys] of spec.columns){
   const col=document.createElement('div'),heading=document.createElement('span');
   heading.textContent=title;col.append(heading);
   for(const key of keys.split(' '))addButton(col,key);
   plan.append(col);
  }
  if(spec.wide){
   const row=document.createElement('div');
   plan.after(row);addButton(row,spec.wide);
  }
  panel.open=!compact.matches;
 }
 const source=j=>(j.book?'第 '+j.book+' 册 · ':'')+j.pages.join('–')+' 页 · 步骤 '+j.step+(j.extraStep?' / '+j.extraStep:'');
 function* refs(value){
  for(const span of value.split(' ')){
   const [a,b=a]=span.split('-').map(Number);
   for(let k=a;k<=b;k++)yield k;
  }
 }
 const fixed=spec.baseRefs?new Set(refs(spec.baseRefs)):null;
 const isFixed=(key,p)=>fixed?fixed.has(key):spec.baseGroups.includes(p.userData.group);
 model.traverse(o=>{
  if(!o.isMesh||o.userData.stickerPlane)return;
  const key=Number(o.userData.ref);
  check(Number.isInteger(key)&&!parts.has(key),'零件编号异常 '+key);
  parts.set(key,o);
 });
 check(parts.size===spec.parts,'模型部件数已变化');
 if(spec.set==='71799')alignMarketCable(parts,unit);
 if(setAligners[spec.set]){
  setAligners[spec.set](parts,unit);
  model.updateMatrixWorld(true);
 }
 // Expose a read-only inspection handle for local calibration. It is useful
 // while matching a play feature from the manual to the imported part refs.
 // The production page does not render any extra UI from this handle.
 window.__docksDebug={model,camera,renderer,parts,spec};
 for(const j of joints){
  j.node=new T.Group();j.node.name=spec.set+'/'+j.id;
  j.button=panel?.querySelector('[data-joint="'+j.id+'"]');
  check((!panel||j.button)&&!room.has(j.id),'面板分组异常 '+j.id);
  j.pieces=[];j.at=0;j.open=false;j.requested=false;
  j.requires??=[];
  room.set(j.id,j);
  for(const k of refs(j.refs)){
    const p=parts.get(k);
    check(p&&!owner.has(p)&&!isFixed(k,p),'归属异常 '+k);
    owner.set(p,j);j.pieces.push(p);
  }
  check(j.pieces.length===j.count,'数量不匹配 '+j.name);
  if(j.pivot){
   j.pin=V(...j.pivot).multiplyScalar(unit);
   if(j.hingeRef!=null){
    const bearing=parts.get(j.hingeRef);
    check(bearing?.userData.part==='6134','侧斜顶铰链已变化');
    const axis=V(0,1,0).applyQuaternion(bearing.quaternion);
    j.angle=-Math.atan2(axis.y,axis.x);
   }else j.angle=T.MathUtils.degToRad(j.angleDeg);
  }else{
   j.delta=V(...j.offset).multiplyScalar(unit);
  }
 }
 for(const [key,p] of parts){
  if(owner.has(p))continue;
  check(isFixed(key,p),'未分配 '+key);
  base.pieces.push(p);
 }
 check(base.pieces.length===spec.baseCount&&(!fixed||fixed.size===spec.baseCount),'固定部分数量异常');

 // GLB source groups are identity transforms. Joints form a tree, with each
 // displacement measured from its own seat on the parent, never from the last pose.
 const sections=[base,...joints];
 const guideMat=new T.LineDashedMaterial({color:0x26756b,dashSize:.12,gapSize:.10,transparent:true,opacity:.53,depthWrite:false});
 const identity=new T.Matrix4();
 for(const j of sections)for(const p of j.pieces)check(p.parent.matrix.equals(identity),'源分组坐标变化');
 for(const j of sections){
  check(!j.parent||room.has(j.parent),'缺少上级模块 '+j.id);
  const parent=room.get(j.parent)?.node||model;
  parent.add(j.node);
  j.box=new T.Box3();
  j.bounds=j.pieces.map(p=>{
   j.node.add(p);
   const b=p.geometry.boundingBox.clone().applyMatrix4(p.matrix);
   j.box.union(b);return b;
  });
  if(j.delta){
   const anchor=j.box.getCenter(V());
   if(j.delta.y>0)anchor.y=j.box.min.y;
   j.guide=new T.Line(new T.BufferGeometry().setFromPoints([anchor,anchor]),guideMat);
   j.guide.computeLineDistances();
   j.guide.frustumCulled=false;
   parent.add(j.guide);
  }
 }
 // A parent carries its children. A clearance dependency moves first but
 // stays independent, e.g. one walkway shared by two ground-floor rooms.
 function prerequisites(j,seen=new Set()){
  const result=new Set();
  for(const key of j.requires){
   const k=room.get(key);
   check(k&&k!==j&&!seen.has(key),'让位关系异常 '+key);
   result.add(k);
   for(const other of prerequisites(k,new Set([...seen,j.id])))result.add(other);
  }
  return result;
 }
 for(const j of joints)j.clearance=prerequisites(j);
 let selected=null,solo=null,hot=null,mechanismHot=null,hoverPoint=null,down=null,frame=0;
 let follows=true,moving=false,animatingView=false,turning=false,firstView=true;
 let editor=null,exploring=false;
 const boat=room.get('boat');
 if(boat){
  boat.freeOffset=V();
  boat.freeAngle=0;
  // Keep the boat's module transform for drag placement, while rotating the
  // complete assembly around its own geometric centre.
  boat.rotationPivot=new T.Group();
  boat.rotationPivot.name=spec.set+'/interaction/boat-rotation';
  const boatCenter=boat.box.getCenter(V());
  boat.node.add(boat.rotationPivot);
  boat.rotationPivot.position.copy(boatCenter);
  for(const p of boat.pieces)boat.rotationPivot.attach(p);
 }
 let boatDragState=null;
 const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
 const crane=typeof craneCable==='function'?craneCable(spec.set,parts,unit):null;
 const ride=spec.set==='71799'?marketRide({
  rig:marketCable(parts,unit,room.get('station').node),parts,unit,model,camera,canvas,controls,render,
  aim,fit,front,clearHighlight,viewport,updatePanel,visibility,still,
  focusMode:active=>{follows=!active;animatingView=false;floor.visible=!active&&!solo},
  canFocus:()=>!moving&&!solo&&!exploring&&!editor.active
 }):null;
 if(ride)for(const g of spec.groups)for(const a of g.actions)for(const ref of a.refs){
  check(!ride.has(parts.get(ref)),g.name+' 与缆车共用零件 #'+ref);
 }
 const programs=typeof setProgram==='function'?installPrograms(setProgram,{
  spec,parts,unit,room,owner,model,camera,canvas,controls,still,check,clearHighlight,
  refresh(){editor.pose();updatePanel();render()},
  ready:()=>!!editor&&!moving&&!editor.active
 },ride):null;
 const updateCable=()=>{crane?.();ride?.visibility();programs?.visibility()};

 function place(){
  ride?.link(!solo&&['station','track','cabin'].every(key=>!room.get(key).open&&!room.get(key).at));
  programs?.sync(solo,editor);
  for(const j of joints){
   const f=smooth(j.at),node=j.node;
   if(j.pin){
    node.rotation.z=f*j.angle;
    node.position.copy(j.pin).applyQuaternion(node.quaternion).negate().add(j.pin);
   }else{
    // Slide drawers along their rails. Lift stud-mounted sections first.
    const lateral=j.mode==='slide'?f:smooth((j.at-.32)/.68);
    node.position.copy(j.delta).multiplyScalar(lateral);
    node.position.y=j.delta.y*smooth(j.at/.84);
   }
   if(j.freeOffset)node.position.add(j.freeOffset);
   if(j===boat&&j.rotationPivot)j.rotationPivot.rotation.y=j.freeAngle||0;
   if(j.guide){
    const line=j.guide,attr=line.geometry.attributes.position;
    line.visible=!solo&&f>.02;
    if(line.visible){
     attr.setXYZ(1,attr.getX(0)+node.position.x,attr.getY(0)+node.position.y,attr.getZ(0)+node.position.z);
     attr.needsUpdate=true;
     const distances=line.geometry.attributes.lineDistance;
     distances.setX(1,node.position.length());distances.needsUpdate=true;
    }
   }
  }
  model.updateMatrixWorld(true);
 }

 // Fit the projected part bounds, including the balloon and the overhanging
 // signs. The panel occupies its own screen margin without changing ray picking.
 function viewport(){
  const side=panel?.open&&(!compact.matches||(editor?.active&&innerWidth>=650))?panel.getBoundingClientRect().right+12:0;
  const top=panel&&compact.matches&&innerHeight>530?52:0;
  camera.setViewOffset(innerWidth,innerHeight,-side/2,-top/2,innerWidth,innerHeight);
  return {side,top};
 }
 function fit(direction){
  const {side,top}=viewport();
  const z=direction.normalize(),x=V(0,1,0).cross(z).normalize(),y=z.clone().cross(x);
  const tangent=Math.tan(camera.fov*Math.PI/360);
  const dx=tangent*camera.aspect*(1-side/innerWidth)*.91;
  const heightFill=solo ? .72 : !panel ? (innerHeight<530 ? .75 : .84) : compact.matches ? (innerHeight<530 ? .65 : .71) : .81;
  const dy=tangent*heightFill;
  let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity,front=-Infinity,back=Infinity;
  const p=V();
  for(const j of sections){
   if(!j.shown)continue;
   for(const piece of j.pieces){
    if(!piece.visible)continue;
    const matrix=piece.matrixWorld,box=piece.geometry.boundingBox;
    for(let a=0;a<8;a++){
     p.set(a&1?box.max.x:box.min.x,a&2?box.max.y:box.min.y,a&4?box.max.z:box.min.z).applyMatrix4(matrix);
     const u=p.dot(x),v=p.dot(y),d=p.dot(z);
     l=Math.min(l,u-dx*d);r=Math.max(r,u+dx*d);
     b=Math.min(b,v-dy*d);t=Math.max(t,v+dy*d);
     front=Math.max(front,d);back=Math.min(back,d);
    }
   }
  }
  if(!Number.isFinite(l))return {at:controls.target.clone(),eye:camera.position.clone()};
  const distance=Math.max((r-l)/(2*dx),(t-b)/(2*dy),front+1);
  const mid=(front+back)/2;
  const at=x.multiplyScalar((l+r)/2).addScaledVector(y,(t+b)/2).addScaledVector(z,mid);
  return {at,eye:at.clone().addScaledVector(z,distance-mid)};
 }
 function focusPieces(pieces){
  const bounds=new T.Box3();
  for(const p of pieces)bounds.expandByObject(p);
  if(bounds.isEmpty())return;
  const {side}=viewport(),at=bounds.getCenter(V());
  const half=Math.tan(camera.fov*Math.PI/360)*Math.min(1,camera.aspect*(1-side/innerWidth));
  const distance=bounds.getSize(V()).length()*.72/half;
  follows=false;animatingView=false;
  aim({at,eye:at.clone().addScaledVector(direction(),Math.max(1.25,distance))});
  render();
 }
 function direction(){
  return camera.position.clone().sub(controls.target).normalize();
 }
 function front(){return V(...(spec.front||spec.view))}
 const soloAngle=j=>V(...(j.soloView||[.45,1.25,1]));
 function aim(pose){
  controls.target.copy(pose.at);camera.position.copy(pose.eye);
  // All callers render once after updating both the camera and the joints.
  controls.removeEventListener('change',render);
  try{controls.update()}finally{controls.addEventListener('change',render)}
 }
 function panorama(){
  cancelAnimationFrame(frame);frame=0;moving=false;
  selected=solo=null;
  for(const j of joints){j.requested=j.open=false;j.at=0}
  if(boat){boat.freeOffset.set(0,0,0);boat.freeAngle=0}
  boatDragState=null;
  editor?.reset();
  visibility();place();updatePanel();
  clearHighlight();animatingView=false;follows=true;
  model.updateMatrixWorld(true);
  aim(fit(front()));render();
 }
 function resize(){
  if(exploring)return;
  animatingView=false;
  viewport();
  if(firstView){firstView=false;panorama();return}
  else if(follows)aim(fit(direction()));
  render();
 }

 // Transition from the current pose so a second click can reverse a move.
 // Stagger only moving dependencies. Reverse their order on reassembly.
 function transition(forceFit=false,newDirection=null){
  clearHighlight();
  cancelAnimationFrame(frame);
  const initial=joints.map(j=>j.at),start=performance.now();
  const changed=joints.filter(j=>j.at!==Number(j.open));
  function stage(j){
   const before=changed.filter(k=>j.open===k.open&&(j.open?j.clearance.has(k):k.clearance.has(j)));
   return before.length?1+Math.max(...before.map(stage)):0;
  }
  const stages=joints.map(stage),last=Math.max(...stages);
  const stagger=.78;
  const from={eye:camera.position.clone(),at:controls.target.clone()};
  if(forceFit)follows=true;
  animatingView=follows;
  for(const j of joints)j.at=Number(j.open);
  place();
  const to=follows?fit(newDirection||direction()):null;
  const duration=still.matches?0:680+last*390;
  moving=true;canvas.style.cursor='';
  function tick(now){
   const a=duration?Math.min(1,Math.max(0,(now-start)/duration)):1;
   for(let i=0;i<joints.length;i++){
    const j=joints[i];
    let f=a===1?1:a*(1+last*stagger)-stages[i]*stagger;
    f=Math.max(0,Math.min(1,f));
    j.at=f===1?Number(j.open):initial[i]+f*(Number(j.open)-initial[i]);
   }
   place();
   if(animatingView&&to){
    const f=smooth(a);
    // Swing around the model instead of crossing through it from the rear.
    const orbit=new T.Spherical().setFromVector3(from.eye.clone().sub(from.at));
    const b=new T.Spherical().setFromVector3(to.eye.clone().sub(to.at));
    const theta=b.theta-orbit.theta;
    orbit.theta+=Math.atan2(Math.sin(theta),Math.cos(theta))*f;
    orbit.phi+=(b.phi-orbit.phi)*f;orbit.radius+=(b.radius-orbit.radius)*f;
    const at=V().lerpVectors(from.at,to.at,f);
    aim({eye:V().setFromSpherical(orbit).add(at),at});
   }
   render();
   if(a<1)frame=requestAnimationFrame(tick);
   else{moving=false;animatingView=false;document.body.dataset.dockPose='ready'}
  }
  document.body.dataset.dockPose='moving';
  tick(start);
 }

 function updatePanel(){
  document.body.dataset.dockOpen=joints.filter(j=>j.open).map(j=>j.id).join(',');
  document.body.dataset.dockSolo=solo?.id||'';
  if(!panel)return;
  const n=joints.filter(j=>j.open).length;
  $('#dock-count').textContent=solo?'单独查看':n+' / '+joints.length;
  $('#dock-open').disabled=!solo&&n===joints.length;
  const placed=boat&&(boat.freeAngle!==0||boat.freeOffset.lengthSq()>0);
  $('#dock-reset').disabled=!solo&&!n&&!placed&&!editor?.moved();
  $('#dock-back').hidden=!solo;
  $('#dock-solo').hidden=!selected;
  $('#dock-solo').textContent=solo?'返回'+spec.title:'单独查看';
  for(const j of joints){
   j.button.setAttribute('aria-pressed',String(solo?j===selected:j.open));
   j.button.classList.toggle('active',j===selected);
   j.button.title=j.name+' · '+j.count+' 件 · '+source(j);
   j.button.classList.toggle('linked',!solo&&j.open&&!j.requested);
  }
  const j=selected;
  $('#dock-name').textContent=j?j.name+(solo?'':j.open?(j.pin?' · 已翻开':j.mode==='slide'?' · 已移出':' · 已拆开'):' · 在位'):'整座'+spec.title;
  $('#dock-source').textContent=j?j.count+' 件 · '+source(j):spec.overviewText;
  $('#dock-description').textContent=solo?'点其他名称切换部位，按 Esc 返回。':j?j.description:'上层会随下层移动。挡住出口的结构会自动让开，再次点击即可装回。';
  $('.dock-hint').textContent=editor?.billboardHint()||(solo?'单独查看时保留原有拆装进度。':'左键点模型或下方名称即可拆装。');
 }
 function visibility(){
  for(const j of sections){
   j.shown=!solo||j===solo;
   for(const p of j.pieces)p.visible=j.shown;
  }
  floor.visible=!solo;
  updateCable?.();
 }
 function isolate(j){
  ride?.leaveView();
  if(j)selected=j;
  solo=j;
  visibility();updatePanel();
  if(panel&&compact.matches)panel.open=false;
  transition(true,solo?soloAngle(j):front());
 }
 function toggle(j){
  ride?.leaveView();
  if(solo){isolate(j);return}
  selected=j;
  j.requested=!j.open;
  // Closing a support also reseats rooms that need it out of the way.
  if(!j.requested)for(const k of joints)if(k.clearance.has(j))k.requested=false;
  for(const k of joints)k.open=k.requested||joints.some(q=>q.requested&&q.clearance.has(k));
  updatePanel();
  if(panel&&compact.matches)panel.open=false;
  transition();
 }
 function all(open){
  selected=solo=null;
  for(const j of joints)j.requested=j.open=open;
  if(boat){boat.freeOffset.set(0,0,0);boat.freeAngle=0}
  boatDragState=null;
  editor?.reset();
  visibility();updatePanel();
  if(panel&&compact.matches)panel.open=false;
  transition(true,front());
 }
 if(panel){
  $('#dock-open').onclick=()=>all(true);
  $('#dock-reset').onclick=()=>all(false);
  $('#dock-solo').onclick=()=>isolate(solo?null:selected);
  $('#dock-back').onclick=()=>isolate(null);
 }
 window.addEventListener('keydown',e=>{
  if(exploring||e.key!=='Escape')return;
  cancelTap();
  if(editor.active){editor.escape();return}
  if(solo)isolate(null);
  else if(compact.matches&&panel?.open)panel.open=false;
  else all(false);
 });

 // The decal is a child of its brick. Include both in picking, with fixed
 // piers and walls occluding anything behind them. Never tint a shared material.
 const ray=new T.Raycaster(),pointer=new T.Vector2(),box=new T.Box3();
 const tinted=new Map(),originals=new Map();
 editor=installMechanisms({model,camera,parts,unit,render,controls,updatePanel,clearHighlight,billboard:spec.billboard,updateCable,ride,programs});
 ride?.bindPlayer(editor);
 if(panel){
  installMechanismEditor({model,camera,parts,owner,unit,panel,render,controls,focusPieces,visibility,resize,
   updatePanel,clearHighlight,updateCable,ready:()=>!moving,set:spec.set,title:spec.title,initialGroups:spec.groups},editor);
 }else{
  check(spec.groups.every(g=>g.actions.every(a=>a.refs.every(k=>parts.has(k)))),'机关零件编号异常');
  editor.setGroups(spec.groups);
 }
 function rayHit(e){
  const r=canvas.getBoundingClientRect();
  pointer.set(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height);
  ray.setFromCamera(pointer,camera);
  let nearest=Infinity,hit=null;
  let mechanismNearest=Infinity,mechanismHit=null;
  for(const j of sections){
   if(!j.shown)continue;
   // A rotated prop or a freely dragged boat may extend beyond its original room.
   for(const p of j.pieces){
    if(!p.visible||!ray.ray.intersectsBox(box.copy(p.geometry.boundingBox).applyMatrix4(p.matrixWorld).expandByScalar(.01)))continue;
    const h=ray.intersectObject(p,true)[0];
    if(!h)continue;
    const candidate={part:p,section:j,point:h.point};
    if(h.distance<nearest){nearest=h.distance;hit=candidate}
    // Door panels and frames can occupy the same screen pixels. Prefer a
    // bound mechanism part when it is in the same depth band as the visible
    // surface, so an enclosing room does not steal the highlight.
    if(!editor.active&&editor.actionFor(p)&&h.distance<mechanismNearest){
     mechanismNearest=h.distance;mechanismHit=candidate;
    }
   }
  }
  const mechanismEpsilon=unit*1.5;
  return mechanismHit&&(!hit||mechanismNearest<=nearest+mechanismEpsilon)?mechanismHit:hit;
 }
 function showLabel(e,message){
  label.hidden=!message;
  if(!message)return;
  label.textContent=message;
  label.style.left=Math.max(6,Math.min(innerWidth-label.offsetWidth-8,e.clientX+15))+'px';
  label.style.top=Math.max(6,e.clientY-38)+'px';
 }
 function highlight(j){
  if(j===hot)return;
  if(hot){
   hot.button?.classList.remove('hovered');
   for(const [p,m] of originals)p.material=m;
   originals.clear();
  }
  hot=j;
  if(j){
   j.button?.classList.add('hovered');
   for(const p of j.pieces){
    const m=p.material;
    if(!m.emissive)continue;
    if(!tinted.has(m)){
     const t=m.clone();
     t.emissive.setHex(0x6ee7c2);
     t.color.lerp(t.emissive,.58);
     t.emissiveIntensity=.34;
     t.opacity=1;t.transparent=false;t.depthWrite=true;
     tinted.set(m,t);
    }
    originals.set(p,m);p.material=tinted.get(m);
   }
  }
  render();
 }
 function clearHighlight(){
  cancelAnimationFrame(hoverPoint);hoverPoint=null;
  label.hidden=true;canvas.style.cursor='';
  mechanismHot=null;editor?.clearActionHighlight();
  highlight(null);if(editor?.active)editor.blur();
 }
 if(panel)for(const j of joints){
  j.button.textContent=j.name;
  j.button.onclick=()=>toggle(j);
  j.button.onpointerenter=e=>{if(!solo&&!moving&&e.pointerType==='mouse')highlight(j)};
  j.button.onpointerleave=clearHighlight;
 }
 // Only the model's click-to-play gestures need to wait for a second click.
 // Editing and dragging must still respond on the first pointer event.
 let pendingTap=null;
 function cancelTap(){
  clearTimeout(pendingTap?.timer);
  pendingTap=null;
 }
 function commitTap(){
  const tap=pendingTap;
  cancelTap();
  if(!tap||editor.active||(exploring&&!tap.action))return;
  if(tap.action)editor.play(tap.action,tap.part);
  else if(compact.matches&&panel?.open)panel.open=false;
  else if(!solo&&tap.joint)toggle(tap.joint);
 }
 function queueTap(e,hit){
  const action=hit&&editor.actionFor(hit.part);
  if(exploring&&!action)return;
  const joint=hit&&hit.section!==base?hit.section:null;
  if(!action&&!joint&&!panel?.open)return;
  if(action?.billboard&&action.actions.some(a=>a.frame))return;
  pendingTap={action,joint,part:hit?.part,x:e.clientX,y:e.clientY,timer:setTimeout(commitTap,330)};
 }
 panel?.addEventListener('pointerdown',cancelTap,true);
 canvas.addEventListener('dblclick',e=>{
  if(exploring||e.button!==0||editor.active||editor.dragging||boatDragState)return;
  e.preventDefault();
  cancelTap();panorama();
 });
 // Exploration can also feed these handlers a point relative to the reticle.
 function pointerDown(e){
  if(pendingTap){
   if(e.button===0&&Math.hypot(pendingTap.x-e.clientX,pendingTap.y-e.clientY)<=6)cancelTap();
   else commitTap();
  }
  if(editor?.active&&e.pointerType==='mouse'&&e.button===0){
   editor.pointerDown(e);
  }
  if(!editor.active&&e.button===0&&!moving){
   const hit=rayHit(e);
   if(hit){
    clearHighlight();
    if(editor?.dragStart(hit,e)){
     mechanismHot=editor.actionFor(hit.part);
     if(!document.pointerLockElement&&canvas.setPointerCapture)canvas.setPointerCapture(e.pointerId);
     down=null;e.preventDefault();return;
    }
    if(e.pointerType==='mouse'&&boat&&hit.section===boat&&!editor.actionFor(hit.part)){
     const plane=new T.Plane(V(0,1,0),-hit.point.y);
     boatDragState={id:e.pointerId,plane,start:hit.point.clone(),origin:boat.freeOffset.clone(),moved:false};
    }
   }
  }
  turning=e.pointerType==='touch'?e.isPrimary:e.button===1&&!e.ctrlKey&&!e.shiftKey&&!e.metaKey;
  clearHighlight();
  down=e.isPrimary&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;
 }
 function pointerMove(e){
  if(!editor?.active&&editor?.dragMove(e))return;
  if(editor?.active&&e.pointerType==='mouse'&&editor.pointerMove(e))return;
  if(boatDragState&&boatDragState.id===e.pointerId&&e.buttons){
   if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<=5)return;
   down=null;boatDragState.moved=true;canvas.style.cursor='grabbing';
   const r=canvas.getBoundingClientRect();
   pointer.set(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height);
   ray.setFromCamera(pointer,camera);
   const point=ray.ray.intersectPlane(boatDragState.plane,V());
   if(point){boat.freeOffset.copy(boatDragState.origin).add(point).sub(boatDragState.start);place();render()}
   return;
  }
  if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>5)down=null;
  if(e.buttons||e.pointerType!=='mouse'||moving||(solo&&!editor))return;
  hoverAt(e);
 }
 function hoverAt(e){
  cancelAnimationFrame(hoverPoint);
  hoverPoint=requestAnimationFrame(()=>{
   const h=rayHit(e);
   if(editor?.active){
    canvas.style.cursor=editor.picking?'crosshair':h?'pointer':'';
    showLabel(e,editor.hover(h));return;
   }
   const action=h&&editor?.actionFor(h.part);
   if(action?.billboard&&action.actions.some(a=>a.frame)){
    clearHighlight();
    return;
   }
   const adLabel=action&&editor.adLabel(action,h.part);
   const j=h&&!action&&!solo&&h.section!==base&&(!exploring||h.section===boat)?h.section:null;
   if(action){
    // Clear the module tint before applying the mechanism tint. Both layers
    // can contain the same mesh, and restoring the module material afterward
    // would otherwise erase the mechanism highlight until the next click.
    const hadModuleHighlight=!!hot;
    if(hadModuleHighlight)highlight(null);
    const target=adLabel?h.part:action;
    if(hadModuleHighlight||target!==mechanismHot){
     mechanismHot=target;editor.highlightAction(action,adLabel?h.part:null);
    }
   }else{
    if(mechanismHot!==null){mechanismHot=null;editor?.clearActionHighlight()}
    highlight(j);
   }
   canvas.style.cursor=action?.draggable||boat&&j===boat?'grab':action||j?'pointer':'';
   if(adLabel){showLabel(e,adLabel);return}
   showLabel(e,action? action.name+' · '+(action.draggable?'按住拖动':action.playbackMode==='once'?'点击播放':action.open?'合上':'点击操作'):
    boat&&j===boat?'乌篷船 · 拖动摆放，按住船身滚轮转向':
    j?j.name+' · '+(j.pin?(j.open?'合上':'翻开'):j.open?'装回':j.mode==='slide'?'移出':'拆开'):'');
  });
 }
 canvas.addEventListener('pointerdown',pointerDown,true);
 canvas.addEventListener('pointermove',pointerMove);
 canvas.addEventListener('wheel',e=>{
  if(!boatDragState||!boat||moving)return;
  boatDragState.moved=true;down=null;
  boat.freeAngle=(boat.freeAngle||0)+e.deltaY*.012;
  place();updatePanel();render();e.preventDefault();e.stopImmediatePropagation();
 },{capture:true,passive:false});
 function pointerUp(e){
  if(!editor?.active&&editor?.dragEnd(e)){
   if(canvas.releasePointerCapture&&canvas.hasPointerCapture?.(e.pointerId))canvas.releasePointerCapture(e.pointerId);
   down=null;return;
  }
  if(editor?.active&&e.pointerType==='mouse'&&editor.pointerUp(e)){down=null;return;}
  if(boatDragState&&boatDragState.id===e.pointerId){
   const moved=boatDragState.moved;
   boatDragState=null;canvas.style.cursor='';
   if(moved){down=null;return}
  }
  const tap=down;down=null;turning=false;
  if(!tap||tap.id!==e.pointerId||e.button!==0||Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>5)return;
  const hit=rayHit(e);
  if(editor?.active){editor.pick(hit,e);return}
  if(!exploring&&panel&&e.shiftKey){
   if(hit)showLabel(e,'零件 #'+hit.part.userData.ref+' · '+hit.part.userData.part+' · '+(hit.section===base?'固定部分':hit.section.name));
   return;
  }
  queueTap(e,hit);
 }
 canvas.addEventListener('pointerup',pointerUp);
 canvas.addEventListener('pointerleave',()=>{if(!boatDragState&&!editor?.dragging)clearHighlight()});
 canvas.addEventListener('pointercancel',e=>{
  if(!editor?.active)editor?.dragCancel();
  if(canvas.releasePointerCapture&&canvas.hasPointerCapture?.(e.pointerId))canvas.releasePointerCapture(e.pointerId);
  cancelTap();boatDragState=null;down=null;turning=false;clearHighlight();
 });
 // Some embedded browsers deliver mouse events without PointerEvent metadata.
 // Keep a small fallback so continuous mechanisms still follow a held left button.
 canvas.addEventListener('mousedown',e=>{
  if(editor?.active||e.button!==0||boatDragState||moving||editor?.dragging)return;
  const hit=rayHit(e);
  if(hit&&editor?.dragStart(hit,e)){
   mechanismHot=editor.actionFor(hit.part);down=null;e.preventDefault();
  }
 },true);
 canvas.addEventListener('mousemove',e=>{
  if(editor?.dragging&&editor.dragMove(e)){e.preventDefault();return}
 },true);
 canvas.addEventListener('mouseup',e=>{
  if(editor?.dragEnd(e)){down=null;e.preventDefault()}
 },true);
 controls.addEventListener('start',()=>{
  clearHighlight();animatingView=false;
  if(boatDragState)return;
  if(!turning&&!down)follows=false;
 });
 panel?.addEventListener('toggle',()=>{if(!compact.matches||editor?.active)resize()});
 if(panel)compact.addEventListener('change',()=>{if(!exploring){panel.open=!compact.matches;resize()}});
 visibility();place();updatePanel();document.body.dataset.dockPose='ready';
 function endGesture(){
  cancelTap();down=boatDragState=null;turning=false;
  editor.dragCancel();clearHighlight();
 }
 return {resize,unit,panorama,clearHighlight,endGesture,pointerDown,pointerMove,pointerUp,
  get dragging(){return editor.dragging||!!boatDragState},
  aimAt(point){if(!down&&!editor.dragging&&!boatDragState&&(boat||ride||programs||editor.byPart.size))hoverAt(point)},
  tap:e=>queueTap(e,rayHit(e)),
  ready:()=>!moving&&!solo&&!editor.active&&!editor.dragging&&!boatDragState,
  setExploring(next){endGesture();ride?.leaveView();exploring=next},
  movable:p=>editor.byPart.has(p)||ride?.has(p)||programs?.has(p)||!!boat&&owner.get(p)===boat};
}
