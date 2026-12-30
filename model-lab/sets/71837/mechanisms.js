// 71837, book 2, steps 474–521 and 930. All distances are assembled studs.
function installSetMechanisms(ctx){
 const {parts,unit,room,transmission,model,camera,canvas}=ctx;
 // Signed travel from the imported pose. At -2 the clip seats and the
 // rear nut clears the thread. The front nut then has 2 studs of free slide.
 // 1917/1918 reach plate 1994 at 5.8132 studs. Leave a small
 // running clearance. The independent platform removal offset stays intact.
 const lead=-4,limit=5.800,dock=-2,inside=dock-2;
 const axis=V(1,0,1).normalize(),direction=axis.toArray();
 const modules=['platform','mech'];
 const carriage=modules.flatMap(id=>room.get(id).pieces.map(p=>Number(p.userData.ref)));
 // Steps 484–492 form the sliding stair. Step 499 slides it under
 // the rear nut and deck (493–505), which carry the feet and the mech.
 const stair=carriage.filter(id=>id>=1909&&id<=1932);
 const rim=[1998,1999,2000,2004],hub=2005;
 const edge=[1917,1918,1920,1923,1927,1930,1932,1963,1964,1965,1969,1970,1971,1972,1977,1978];
 // The two screw meshes start at the bottom of the thread. The centre of
 // the cross bore in each end face is (y=.72965, z=.00340) in local studs.
 // Preserve the small differences in imported axle heights at rest.
 const shafts=[
  [[1902,1903,1904],1904],[[1905],1905],[[1906],1906],[[1907],1907],[[1908],1908],
  [[1996,1997,...rim,2002,hub],2004]
 ].map(([refs,id])=>{
  const part=parts.get(id),pivot=part.position.clone().divideScalar(unit);
  if(id===1905||id===1907)pivot.add(V(0,.72965,.0034).applyQuaternion(part.quaternion));
  return {refs,pivot:pivot.toArray()};
 });
 const control=id=>(ctx.ui||document).getElementById('s71837-'+id);
 // II p252–256: the 45 loose refs form 13 visible armor components.
 // A click on any member moves that full assembly between its source and
 // fitted refs. The source and fitted copy are mutually exclusive visually.
 const armorComponents=[
  {id:'shoulder-a',name:'肩甲 A',sources:[1040,1041,1042,1043,1044,1045,1046,1047,1048],targets:[3267,3268,3269,3270,3271,3272,3273,3274,3275]},
  {id:'shoulder-b',name:'肩甲 B',sources:[1386,1387,1388,1389,1390,1391,1392,1393,1394],targets:[3276,3277,3278,3279,3280,3281,3282,3283,3284]},
  {id:'white-leg-a',name:'白色腿甲 A',sources:[694,1445],targets:[3285,3288]},
  {id:'white-leg-b',name:'白色腿甲 B',sources:[1431,1444],targets:[3286,3287]},
  {id:'chest-side',name:'胸侧甲',sources:[1244,1245,1246],targets:[3289,3290,3291]},
  {id:'hip-a',name:'髋甲 A',sources:[1257,1258,1259,1260],targets:[3292,3293,3294,3295]},
  {id:'hip-b',name:'髋甲 B',sources:[1261,1262,1263,1264],targets:[3298,3299,3300,3301]},
  {id:'waist-a',name:'腰部小甲 A',sources:[1250,1251],targets:[3296,3297]},
  {id:'waist-b',name:'腰部小甲 B',sources:[1252,1253],targets:[3302,3303]},
  {id:'leg-panel-a',name:'腿部饰板 A',sources:[1384,1443],targets:[3304,3311]},
  {id:'leg-panel-b',name:'腿部饰板 B',sources:[1385,1442],targets:[3310,3305]},
  {id:'arm-panel-a',name:'臂甲 A',sources:[1440,1441],targets:[3306,3307]},
  {id:'arm-panel-b',name:'臂甲 B',sources:[1437,1438],targets:[3308,3309]}
 ];
 const armorSources=armorComponents.flatMap(c=>c.sources),armorTargets=armorComponents.flatMap(c=>c.targets),armorTargetSet=new Set(armorTargets);
 const deck=carriage.filter(id=>id>=1933&&!armorTargetSet.has(id));
 const platformRefs=carriage.filter(id=>!armorTargetSet.has(id));
 ctx.check(stair.length===24&&deck.length+armorTargets.filter(id=>carriage.includes(id)).length===276,'平台上下层零件归属异常');
 ctx.check(armorComponents.length===13&&new Set(armorSources).size===45&&new Set(armorTargets).size===45,'M1 护甲总成数量或映射异常');
 const armorBySource=new Map(),armorByTarget=new Map(),armorInstalled=new Set();
 for(const component of armorComponents){
  ctx.check(component.sources.length===component.targets.length,component.name+' 配对数量不一致');
  component.sources.forEach((id,i)=>{
   const source=parts.get(id),target=parts.get(component.targets[i]);
   ctx.check(source&&target&&source.userData.part===target.userData.part,component.name+' 来源／目标零件型号不匹配');
   armorBySource.set(id,component);armorByTarget.set(component.targets[i],component);
  });
 }
 const armorStatus=control('armor-status');
 const armorRest=new Map(),armorTargetRest=new Map();
 function partPose(part){
  model.updateMatrixWorld(true);
  const relative=model.matrixWorld.clone().invert().multiply(part.matrixWorld);
  const position=V(),quaternion=new T.Quaternion(),scale=V();relative.decompose(position,quaternion,scale);
  return {position:position.divideScalar(unit),quaternion};
 }
 for(const id of armorSources)armorRest.set(id,partPose(parts.get(id)));
 for(const id of armorTargets)armorTargetRest.set(id,partPose(parts.get(id)));
 let armorGroup,armorFrame=0,armorMoving=null;
 const armorEase=t=>t*t*(3-2*t);
 function armorLocked(){return armorInstalled.size===armorComponents.length}
 function armorDisplay(){
  const total=armorInstalled.size;
  armorStatus.textContent=armorLocked()?'装配完成 · 场景复原后可拆':armorMoving?`正在装配 ${armorMoving.component.name} · ${total} / ${armorComponents.length}`:`已装 ${total} / ${armorComponents.length} 组 · 点击高亮护甲总成`;
 }
 function armorApplyVisibility(){
  for(const component of armorComponents){
   const installed=armorInstalled.has(component.id),moving=armorMoving?.component===component;
   for(const id of component.sources){const owner=ctx.owner.get(parts.get(id));parts.get(id).visible=(owner?owner.shown:true)&&(!installed||moving)}
   for(const id of component.targets){const owner=ctx.owner.get(parts.get(id));parts.get(id).visible=(owner?owner.shown:true)&&installed&&!moving}
  }
 }
 function armorEnableOccludedPicking(){
  // Armor pieces are sometimes behind fixed shop walls in the original pose.
  // Keep their geometry and appearance in place, but let their actual ray hits
  // win the mechanism hit test when the ray also crosses nearby architecture.
  const reach=8*unit;
  for(const id of [...armorSources,...armorTargets]){
   const part=parts.get(id),raycast=part.raycast;
   part.raycast=function(raycaster,hits){
    const start=hits.length;raycast.call(this,raycaster,hits);
    for(let i=start;i<hits.length;i++)hits[i].distance=Math.max(0,hits[i].distance-reach);
   };
  }
 }
 function armorSnap(){armorApplyVisibility();armorDisplay()}
 function armorCancelMove(){
  if(armorFrame)cancelAnimationFrame(armorFrame);
  armorFrame=0;armorMoving=null;armorSnap();
 }
 function armorPose(motion){
  const platformTravel=Math.max(dock,distance);
  if(platformTravel)motion.translate(armorTargets,direction,platformTravel);
  if(!armorMoving)return;
  const {component,items,t}=armorMoving,eased=armorEase(t);
  for(const item of items){
   const desired=item.from.clone().lerp(item.to,eased),delta=desired.sub(item.base.position);
   if(delta.lengthSq())motion.translate([item.sourceId],delta.clone().normalize().toArray(),delta.length());
   const rotation=new T.Quaternion().slerpQuaternions(item.fromRotation,item.toRotation,eased);
   const angle=2*Math.acos(T.MathUtils.clamp(rotation.w,-1,1)),axis=V(rotation.x,rotation.y,rotation.z),axisLength=axis.length();
   if(angle>1e-7&&axisLength>1e-8)motion.rotate([item.sourceId],item.base.position.toArray(),axis.divideScalar(axisLength).toArray(),T.MathUtils.radToDeg(angle));
  }
 }
 function armorStartMove(component,install){
  if(!component||armorMoving||armorLocked()||install===armorInstalled.has(component.id))return;
  const platformOffset=axis.clone().multiplyScalar(Math.max(dock,distance));
  const items=component.sources.map((sourceId,i)=>{
   const targetId=component.targets[i],base=armorRest.get(sourceId),target=partPose(parts.get(targetId));
   const current=partPose(parts.get(sourceId));
   const from=install?current.position.clone():target.position.clone();
   const to=install?target.position.clone():current.position.clone();
   const fromQ=install?current.quaternion.clone():target.quaternion.clone(),toQ=install?target.quaternion.clone():current.quaternion.clone();
   return {sourceId,base,from,to,fromRotation:fromQ.clone().multiply(base.quaternion.clone().invert()),toRotation:toQ.clone().multiply(base.quaternion.clone().invert())};
  });
  armorMoving={component,install,items,t:0};armorApplyVisibility();armorDisplay();ctx.refresh();
  const started=performance.now(),duration=720;
  const tick=now=>{
   if(!armorMoving||armorMoving.component!==component)return;
   armorMoving.t=Math.min(1,(now-started)/duration);
   if(armorMoving.t>=1){
    armorFrame=0;armorMoving=null;
    if(install)armorInstalled.add(component.id);else armorInstalled.delete(component.id);
    armorApplyVisibility();armorDisplay();ctx.refresh();return;
   }
   armorFrame=requestAnimationFrame(tick);ctx.refresh();
  };
  armorFrame=requestAnimationFrame(tick);
 }
 function armorClickSource(sourceId){
  const component=armorBySource.get(sourceId);
  if(!armorGroup?.joined||!ctx.ready()||!component||armorLocked()||armorMoving||armorInstalled.has(component.id))return;
  armorStartMove(component,true);
 }
 function armorClickTarget(targetId){
  const component=armorByTarget.get(targetId);
  if(!armorGroup?.joined||!ctx.ready()||!component||armorLocked()||armorMoving||!armorInstalled.has(component.id))return false;
  armorStartMove(component,false);return true;
 }
 function armorSceneReset(){
  armorCancelMove();armorInstalled.clear();armorSnap();ctx.refresh();
 }
 armorGroup=ctx.register({name:'机甲护甲总成装配',modules:[],refs:[...armorSources,...armorTargets],triggers:[...armorSources,...armorTargets],
  get moved(){return armorInstalled.size>0||!!armorMoving},
  pose:armorPose,play(_part){const id=Number(_part?.userData?.ref);if(armorBySource.has(id))armorClickSource(id);else if(armorByTarget.has(id))armorClickTarget(id)},
  // Module detach calls reset too. Keep every completed component in place.
  // The explicit scene reset control below is the only in-session reset path.
  reset(){armorCancelMove()},link:armorSnap,visibility:armorSnap
 });
 armorEnableOccludedPicking();
 document.getElementById('dock-reset')?.addEventListener('click',armorSceneReset);
 armorSnap();
 const guardRefs=[3206,3207,3208,3209,3210,3211,3212,3213,3214];
 const guardPivot=V(3.658,25.225,2.248),guardAxis=V(1,0,-1).normalize().toArray();
 const guardSlider=control('guard-angle'),guardStatus=control('guard-status');
 let guardAngle=0;
 const slider=control('travel'),status=control('status'),hint=control('hint');
 const home=control('home'),out=control('out'),pause=control('pause');
 const phase=control('phase'),stopAtDock=control('dock');
 const usage=hint.textContent;
 let distance=0,run=null;
 const group=ctx.register({
  name:'水面螺杆平台',modules,refs:[...shafts.flatMap(s=>s.refs),...platformRefs],
  triggers:[...rim,hub,...edge,...guardRefs],
  get moved(){return distance!==0||!!run},
  pose(motion){
   const degrees=transmission.turn(distance,lead);
   for(const s of shafts)motion.rotate(s.refs,s.pivot,direction,degrees);
   motion.translate(stair,direction,distance);
   const carrierTravel=Math.max(dock,distance);
   motion.translate(deck,direction,carrierTravel);
   if(guardAngle)motion.rotate(guardRefs,guardPivot.toArray(),guardAxis,guardAngle);
  },
  play(part){if(armorMoving)return;const ref=Number(part?.userData?.ref);if(guardRefs.includes(ref)){guardSet(guardAngle===-60?0:-60);return}if(armorByTarget.has(ref)){armorClickTarget(ref);return}go((run?run.to===limit:distance===limit)?inside:limit)},
  startDrag(hit,event,ray){if(guardRefs.includes(Number(hit.part.userData.ref)))return guardStartDrag(hit,event,ray);return startDrag(hit,event,ray)},
  reset(){stop();distance=0;guardAngle=0;display();guardDisplay()},
  link(){display();guardDisplay()}
 });
 function guardDisplay(){
  if(!guardSlider)return;
  const ok=group.joined;guardSlider.disabled=!ok;guardSlider.value=guardAngle;
  control('guard-home').disabled=control('guard-open').disabled=!ok;
  guardStatus.textContent=ok?guardAngle.toFixed(1)+'°':'已脱开';
 }
 function guardSet(value){
  if(!group.joined||!ctx.ready())return;
  guardAngle=T.MathUtils.clamp(Number(value),-60,0);guardDisplay();ctx.refresh();
 }
 function guardStartDrag(hit,event,ray){
  if(!group.joined||!ctx.ready())return null;
  stop();display();
  const carrierTravel=Math.max(dock,distance),pivot=guardPivot.clone().add(axis.clone().multiplyScalar(carrierTravel)).multiplyScalar(unit);
  const worldPivot=model.localToWorld(pivot.clone()),along=V(...guardAxis).transformDirection(model.matrixWorld);
  const plane=new T.Plane().setFromNormalAndCoplanarPoint(along,worldPivot),first=ray.ray.intersectPlane(plane,V());
  if(!first)return null;
  const initial=first.sub(worldPivot).projectOnPlane(along);
  if(initial.length()<unit*.03)return null;
  const start=guardAngle;
  let dragged=false;
  return {move(next,nextRay){
   if(!dragged&&Math.hypot(next.clientX-event.clientX,next.clientY-event.clientY)<5)return;
   dragged=true;
   const point=nextRay.ray.intersectPlane(plane,V());if(!point)return;
   const radial=point.sub(worldPivot).projectOnPlane(along);if(radial.length()<unit*.03)return;
   const delta=T.MathUtils.radToDeg(Math.atan2(along.dot(V().crossVectors(initial,radial)),initial.dot(radial)));
   guardSet(start+delta);
  },end(){if(!dragged)guardSet(start===-60?0:-60)}};
 }
 function display(){
  const ok=group.joined;
  slider.disabled=!ok;
  slider.value=distance;
  status.textContent=ok?distance.toFixed(3)+' 格 · '+Number(transmission.turn(distance,lead).toFixed(2))+'°':'已脱开';
  hint.textContent=ok?usage:'退出单独查看，装回平台和机甲后可操作。';
  const extension=Math.max(0,dock-distance);
  phase.textContent=!ok?'':extension>0?'上层已停 · 楼梯伸出 '+extension.toFixed(3)+' 格':
   distance===dock?'上层已停 · 继续回厂伸出楼梯':distance<=-1.584?'卡扣接合中':
   distance===0?'装配原位':distance===limit?'外送到位':'上下层同步移动';
  const target=run?run.to:distance;
  home.disabled=!ok||target===inside;
  stopAtDock.disabled=!ok||target===dock;
  out.disabled=!ok||(run?run.to===limit:distance===limit);
  pause.disabled=!run;
 }
 function stop(){
  if(run)cancelAnimationFrame(run.frame);
  run=null;
 }
 function set(d){
  if(armorMoving){display();return;}
  distance=T.MathUtils.clamp(d,inside,limit);
  display();ctx.refresh();
 }
 function go(to){
  if(!group.joined||!ctx.ready()||armorMoving)return;
  stop();ctx.clearHighlight();
  const start=performance.now(),from=distance;
  if(ctx.still.matches||from===to){set(to);return}
  const duration=Math.max(280,Math.abs(to-from)*430);
  function tick(now){
   const t=T.MathUtils.clamp((now-start)/duration,0,1);
   if(t===1){run=null;set(to);return}
   run.frame=requestAnimationFrame(tick);
   set(from+(to-from)*t*t*(3-2*t));
  }
  run={to,frame:requestAnimationFrame(tick)};
  display();ctx.refresh();
 }
 if(guardSlider){
  guardSlider.min=-60;guardSlider.max=0;guardSlider.step=.1;
  guardSlider.oninput=()=>guardSet(guardSlider.valueAsNumber);
  control('guard-home').onclick=()=>guardSet(0);control('guard-open').onclick=()=>guardSet(-60);
  guardDisplay();
 }
 function startDrag(hit,event,ray){
  const id=Number(hit.part.userData.ref);
  if(armorMoving)return null;
  // Leave the centre cap to the player's tap / double-click handler.
  if(id===hub||!group.joined||!ctx.ready())return null;
  stop();display();
  const along=axis.clone().transformDirection(model.matrixWorld);
  if(edge.includes(id)){
   const start=distance,origin=hit.point.clone();
   const initial=ctx.axisLineParam(ray,origin,along);
   return {move(e,r){
    if(Math.abs(r.direction.dot(along))>.9999)return;
    set(start+(ctx.axisLineParam(r,origin,along)-initial)/unit);
   }};
  }
  const centre=hit.part.getWorldPosition(V());
  const radial=p=>p.clone().sub(centre).projectOnPlane(along);
  const prev=radial(hit.point);
  if(prev.length()<unit*.12)return null;
  // A wheel seen edge-on has no reliable ray/plane intersection.
  if(Math.abs(ray.direction.dot(along))<.12){
   const at=hit.point.clone().project(camera);
   const tip=hit.point.clone().add(V().crossVectors(along,prev)).project(camera);
   const rect=canvas.getBoundingClientRect();
   const tangent=new T.Vector2((tip.x-at.x)*rect.width,(at.y-tip.y)*rect.height).multiplyScalar(.5);
   if(tangent.length()<1)tangent.set(1,0);
   const scale=Math.max(18,tangent.length());
   tangent.normalize();
   let x=event.clientX,y=event.clientY;
   return {move(e){
    const radians=((e.clientX-x)*tangent.x+(e.clientY-y)*tangent.y)/scale;
    x=e.clientX;y=e.clientY;
    turn(radians);
   }};
  }
  const plane=new T.Plane().setFromNormalAndCoplanarPoint(along,hit.point);
  return {move(e,r){
   const point=r.intersectPlane(plane,V());
   if(!point)return;
   const next=radial(point);
   if(next.length()<unit*.1)return;
   // Signed increments preserve direction across the ±180° seam and at stops.
   turn(Math.atan2(along.dot(V().crossVectors(prev,next)),prev.dot(next)));
   prev.copy(next);
  }};
 }
 function turn(radians){
  set(distance+transmission.travel(T.MathUtils.radToDeg(radians),lead));
 }
 slider.min=inside;
 slider.max=limit;
 slider.oninput=()=>{
  if(!group.joined||!ctx.ready()){display();return}
  stop();set(slider.valueAsNumber);
 };
 out.onclick=()=>go(limit);
 home.onclick=()=>go(inside);
 stopAtDock.onclick=()=>go(dock);
 pause.onclick=()=>{stop();display();ctx.refresh()};
 display();
 // The storage-yard crane uses one program for both inputs. Keeping the
 // carriage, handwheel and chain in one owner prevents overlapping transforms
 // when the S2 hoist is used while the S1 carriage is moving.
 const craneSlider=control('crane-travel'),craneStatus=control('crane-status'),cranePhase=control('crane-phase');
 const hoistSlider=control('hoist-travel'),hoistStatus=control('hoist-status'),hoistPhase=control('hoist-phase');
 const craneHome=control('crane-home'),craneOut=control('crane-out'),cranePause=control('crane-pause');
 const hoistHome=control('hoist-home'),hoistOut=control('hoist-out'),hoistPause=control('hoist-pause');
 const craneUsage=craneStatus?.textContent||'';
 const A=V(-2,25.083,-12.014),B0=V(-2,23.161,-9.503),C0=V(-2,25.100,-6.004);
 const xAxis=[1,0,0],zAxis=[0,0,1],craneMin=0,craneMax=90,rodLength=4.00002;
 const crank=[1326,1327,1328,1329,1333,1334,1335,1369];
 const rod=[1354];
 const carriageRefs=[...Array.from({length:12},(_,i)=>1342+i),...Array.from({length:14},(_,i)=>1355+i),1370,1371,1375,1376];
 // Take each shaft's centre from the assembled mesh. The carrier frame
 // already applies dz, so adding dz here would move the reel pivot twice.
 const drive=[
  [[1377,1378,1379,1380,1381,1382],1380,xAxis,1],
  [[1330,1331],1330,xAxis,-12/20],
  [[1372,1373,1374],1372,zAxis,1],
  [[1376],1372,zAxis,1],
  [[1363,1365],1363,zAxis,-1],
  [[1364,1366,1367,1368],1364,zAxis,1],
  [[1342,1343,1345,1346,1347,1357],1342,xAxis,1]
 ].map(([refs,axle,axis,ratio])=>({
  refs,pivot:parts.get(axle).position.clone().divideScalar(unit).toArray(),axis,ratio
 }));
 const hoistWheel=drive.flatMap(s=>s.refs);
 // Measured first link radius and estimated radial build per turn.
 const radius=.825,rise=.38/(2*Math.PI);
 const wind=prepareChain(parts.get(1370));
 function arc(r){return (r*Math.hypot(r,rise)+rise*rise*Math.asinh(r/rise))/(2*rise)}
 function hoistPose(lift){
  // Invert arc length on the spiral. On the +Z side of the reel,
  // negative X rotation winds the chain upward.
  let r=Math.sqrt(radius*radius+2*rise*lift);
  for(let i=0;i<2;i++)r-=(arc(r)-arc(radius)-lift)*rise/Math.hypot(r,rise);
  const offset=r-radius,angle=offset/rise;
  return {lift,offset,angle,inputAngle:-T.MathUtils.radToDeg(angle)};
 }
 function prepareChain(mesh){
  // 30104 is indexed with split vertices. Weld for connectivity only,
  // keeping the original faces, material and picking ref on one mesh.
  const geometry=mesh.geometry=mesh.geometry.clone();
  const pos=geometry.attributes.position,rest=pos.array.slice(),index=geometry.index.array;
  const parent=Array.from({length:pos.count},(_,i)=>i),seen=new Map();
  function root(i){
   while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
   return i;
  }
  for(let i=0;i<pos.count;i++){
   const key=V().fromBufferAttribute(pos,i).toArray().map(x=>Math.round(x*1e6)).join(',');
   if(seen.has(key))parent[i]=seen.get(key);
   else seen.set(key,i);
  }
  for(let i=0;i<index.length;i+=3){
   const a=root(index[i]);
   parent[root(index[i+1])]=a;parent[root(index[i+2])]=a;
  }
  const groups=new Map();
  for(let i=0;i<pos.count;i++){
   const id=root(i);
   if(!groups.has(id))groups.set(id,{vertices:[],box:new T.Box3()});
   const link=groups.get(id);
   link.vertices.push(i);link.box.expandByPoint(V().fromBufferAttribute(pos,i));
  }
  ctx.check(groups.size===25,'吊链端头或链节数量异常');
  const links=[...groups.values()].sort((a,b)=>a.box.min.z-b.box.min.z);
  // Local +Z points down, local +Y points towards the front of the reel.
  const top=links[0].box.getCenter(V()).z;
  const axleY=parts.get(1342).position.z-mesh.position.z;
  for(const link of links){
   link.z=link.box.getCenter(V()).z;
   link.s=(link.z-top)/unit;
   link.wrap=hoistPose(link.s);
  }
  let previous=0;
  return h=>{
   if(previous===h.lift)return;
   previous=h.lift;
   pos.array.set(rest);
   // The straight tail and hook translate together. Each wound link is
   // a rigid rotation from its original vertices, including both end caps.
   for(const {vertices,z,s,wrap} of links){
    if(s>=h.lift)break;
    const angle=h.angle-wrap.angle,c=Math.cos(angle),sn=Math.sin(angle);
    for(const i of vertices){
     const y=rest[i*3+1]-axleY+wrap.offset*unit,dz=rest[i*3+2]-z;
     pos.setY(i,axleY-h.offset*unit+c*y+sn*dz);
     pos.setZ(i,top+h.lift*unit-sn*y+c*dz);
    }
   }
   pos.needsUpdate=true;
   geometry.computeBoundingBox();geometry.computeBoundingSphere();
  };
 }
 const storage=room.get('storage');
 ctx.check(storage&&storage.pieces.length===336,'零件库模块缺失');
 const storageRefs=new Set(storage.pieces.map(p=>Number(p.userData.ref)));
 ctx.check([...crank,...rod,...carriageRefs,...hoistWheel].every(id=>storageRefs.has(id)),'吊车滑架零件归属异常');
 const craneRefs=[...new Set([...crank,...rod,...carriageRefs,...hoistWheel])];
 const craneGroup=ctx.register({
  name:'零件库吊车滑架与吊链',modules:['storage'],refs:craneRefs,
  triggers:[...crank,...carriageRefs,...hoistWheel],
  get moved(){return craneAngle!==0||hoistDistance!==0||!!craneRun||!!hoistRun},
  pose(motion){
   const k=cranePose(craneAngle);
   motion.rotate(crank,A.toArray(),xAxis,craneAngle);
   motion.translate(carriageRefs,zAxis,k.dz);
   // Translate first and rotate second. The post-multiplied frame then
   // carries the rod from B0 to B while preserving its rigid length.
   motion.translate(rod,[0,1,0],k.db.y);
   motion.translate(rod,zAxis,k.db.z);
   motion.rotate(rod,B0.toArray(),xAxis,k.rodAngle);
   const h=hoistPose(hoistDistance);
   for(const shaft of drive)motion.rotate(shaft.refs,shaft.pivot,shaft.axis,h.inputAngle*shaft.ratio);
   wind(h);
   motion.translate([1370,1371],[0,1,0],h.lift);
   motion.translate([1370,1371],zAxis,h.offset);
  },
  play(){craneGo(craneAngle===craneMax?craneMin:craneMax)},
  startDrag:startCraneDrag,
  reset(){craneStop();hoistStop();craneAngle=0;hoistDistance=0;wind(hoistPose(0));craneDisplay();hoistDisplay()},
  link(){craneDisplay();hoistDisplay()}
 });
 let craneAngle=0,craneRun=null,hoistDistance=0,hoistRun=null;
 function cranePose(degrees){
  const q=new T.Quaternion().setFromAxisAngle(V(...xAxis),T.MathUtils.degToRad(degrees));
  const B=B0.clone().sub(A).applyQuaternion(q).add(A);
  const dy=C0.y-B.y,inside=rodLength*rodLength-dy*dy;
  if(inside<0)return {B,C:C0.clone(),dz:0,db:B.clone().sub(B0),rodAngle:0};
  const C=V(C0.x,C0.y,B.z+Math.sqrt(inside));
  const v0=C0.clone().sub(B0),v1=C.clone().sub(B);
  const cross=v0.y*v1.z-v0.z*v1.y,dot=v0.y*v1.y+v0.z*v1.z;
  return {B,C,dz:C.z-C0.z,db:B.clone().sub(B0),rodAngle:T.MathUtils.radToDeg(Math.atan2(cross,dot))};
 }
 function craneDisplay(){
  if(!craneSlider)return;
  const ok=craneGroup.joined;
  craneSlider.disabled=!ok;
  craneSlider.value=craneAngle;
  const k=cranePose(craneAngle);
  craneStatus.textContent=ok?craneAngle.toFixed(1)+'° · 滑架 '+k.dz.toFixed(3)+' 格':'已脱开';
  cranePhase.textContent=!ok?'':craneAngle===0?'收回到位':craneAngle===craneMax?'滑架伸出到位':'曲柄连杆联动';
  craneHome.disabled=!ok||craneAngle===craneMin;
  craneOut.disabled=!ok||craneAngle===craneMax;
  cranePause.disabled=!craneRun;
  craneStatus.setAttribute('aria-label',craneUsage);
 }
 function hoistDisplay(){
  if(!hoistSlider)return;
  const ok=craneGroup.joined,h=hoistPose(hoistDistance);
  hoistSlider.disabled=!ok;hoistSlider.value=hoistDistance;
  hoistStatus.textContent=ok?hoistDistance.toFixed(2)+' 格 · '+h.inputAngle.toFixed(1)+'°':'已脱开';
  hoistPhase.textContent=!ok?'':hoistDistance===0?'吊钩下放到位':hoistDistance===12?'吊钩收回到位':'吊链卷放中';
  hoistHome.disabled=!ok||hoistDistance===0;hoistOut.disabled=!ok||hoistDistance===12;hoistPause.disabled=!hoistRun;
 }
 function craneStop(){if(craneRun)cancelAnimationFrame(craneRun.frame);craneRun=null}
 function hoistStop(){if(hoistRun)cancelAnimationFrame(hoistRun.frame);hoistRun=null}
 function craneSet(value){
  craneAngle=T.MathUtils.clamp(Number(value),craneMin,craneMax);
  craneDisplay();ctx.refresh();
 }
 function craneGo(to){
  if(!craneGroup.joined||!ctx.ready())return;
  craneStop();ctx.clearHighlight();
  const from=craneAngle;
  if(ctx.still.matches||from===to){craneSet(to);return}
  const start=performance.now(),duration=Math.max(260,Math.abs(to-from)*8);
  function tick(now){
   const t=T.MathUtils.clamp((now-start)/duration,0,1),s=t*t*(3-2*t);
   if(t===1){craneRun=null;craneSet(to);return}
   craneRun.frame=requestAnimationFrame(tick);
   craneSet(from+(to-from)*s);
  }
  craneRun={to,frame:requestAnimationFrame(tick)};craneDisplay();ctx.refresh();
 }
 function hoistSet(value){hoistDistance=T.MathUtils.clamp(Number(value),0,12);hoistDisplay();ctx.refresh()}
 function hoistGo(to){
  if(!craneGroup.joined||!ctx.ready())return;
  hoistStop();ctx.clearHighlight();
  const from=hoistDistance;
  if(ctx.still.matches||from===to){hoistSet(to);return}
  const start=performance.now(),duration=Math.max(260,Math.abs(to-from)*90);
  function tick(now){
   const t=T.MathUtils.clamp((now-start)/duration,0,1),s=t*t*(3-2*t);
   if(t===1){hoistRun=null;hoistSet(to);return}
   hoistRun.frame=requestAnimationFrame(tick);hoistSet(from+(to-from)*s);
  }
  hoistRun={to,frame:requestAnimationFrame(tick)};hoistDisplay();ctx.refresh();
 }
 function startCraneDrag(hit,event,ray){
  const id=Number(hit.part.userData.ref);
  if(!craneGroup.joined||!ctx.ready())return null;
  craneStop();craneDisplay();
  const along=V(...xAxis).transformDirection(model.matrixWorld).normalize();
  if(!crank.includes(id)&&!carriageRefs.includes(id)&&!hoistWheel.includes(id))return null;
  if(hoistWheel.includes(id)){
   hoistStop();hoistDisplay();
   let x=event.clientX;
   return {move(e){
    const angle=Math.max(0,hoistPose(hoistDistance).angle+T.MathUtils.degToRad(e.clientX-x));
    x=e.clientX;
    hoistSet(arc(radius+rise*angle)-arc(radius));
   }};
  }
  if(carriageRefs.includes(id)){
   let x=event.clientX,y=event.clientY;
   const origin=hit.point.clone(),initial=ctx.axisLineParam(ray,origin,V(...zAxis).transformDirection(model.matrixWorld).normalize());
   const axis=V(...zAxis).transformDirection(model.matrixWorld).normalize();
   return {move(e,r){
    const dx=e.clientX-x,dy=e.clientY-y;
    x=e.clientX;y=e.clientY;
    if(Math.abs(dx)+Math.abs(dy)>0){
     craneSet(craneAngle-dy*.7+dx*.15);
     return;
    }
    if(Math.abs(r.direction.dot(axis))>.9999)return;
    const next=ctx.axisLineParam(r,origin,axis);
    const target=craneInverse(next-initial+cranePose(craneAngle).dz);
    craneSet(target);
   }};
  }
  const centre=hit.part.getWorldPosition(V());
  let x=event.clientX,y=event.clientY;
  const radial=p=>p.clone().sub(centre).projectOnPlane(along);
  const prev=radial(hit.point);
  if(prev.length()<unit*.1)return null;
  const plane=new T.Plane().setFromNormalAndCoplanarPoint(along,hit.point);
  return {move(e,r){
   const dx=e.clientX-x,dy=e.clientY-y;
   x=e.clientX;y=e.clientY;
   if(Math.abs(dx)+Math.abs(dy)>0){
    craneSet(craneAngle+dx*.7-dy*.25);
    return;
   }
   const point=r.intersectPlane(plane,V());if(!point)return;
   const next=radial(point);if(next.length()<unit*.1)return;
   craneSet(craneAngle+T.MathUtils.radToDeg(Math.atan2(along.dot(V().crossVectors(prev,next)),prev.dot(next))));
   prev.copy(next);
  }};
 }
 function craneInverse(dz){
  let lo=craneMin,hi=craneMax;
  for(let i=0;i<28;i++){
   const mid=(lo+hi)/2,probe=cranePose(mid).dz;
   if(probe<dz)lo=mid;else hi=mid;
  }
  return T.MathUtils.clamp((lo+hi)/2,craneMin,craneMax);
 }
 if(craneSlider){
  craneSlider.min=craneMin;craneSlider.max=craneMax;craneSlider.step=.1;
  craneSlider.oninput=()=>{if(!craneGroup.joined||!ctx.ready()){craneDisplay();return}craneStop();craneSet(craneSlider.valueAsNumber)};
  craneHome.onclick=()=>craneGo(craneMin);craneOut.onclick=()=>craneGo(craneMax);
  cranePause.onclick=()=>{craneStop();craneDisplay();ctx.refresh()};
  craneDisplay();
 }
 if(hoistSlider){
  hoistSlider.min=0;hoistSlider.max=12;hoistSlider.step=.01;
  hoistSlider.oninput=()=>{if(!craneGroup.joined||!ctx.ready()){hoistDisplay();return}hoistStop();hoistSet(hoistSlider.valueAsNumber)};
  hoistHome.onclick=()=>hoistGo(0);hoistOut.onclick=()=>hoistGo(12);
  hoistPause.onclick=()=>{hoistStop();hoistDisplay();ctx.refresh()};
  hoistDisplay();
 }
 installRoofCrane(ctx,control);
 installRollerShutter(ctx,control);
}

// Book II, 617–628 and 802–856. All sub-axes are measured before slewing.
function installRoofCrane(ctx,control){
 const {parts,unit,model,room}=ctx;
 const {degToRad:rad,radToDeg:deg,clamp}=T.MathUtils;
 const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
 const span=(a,b)=>Array.from({length:b-a+1},(_,i)=>i+a);
 const at=id=>parts.get(id).position.clone().divideScalar(unit);
 const handle=span(2384,2391),idler=[2378,2379],drive=span(3059,3062);
 const upper=[2947,...span(2951,3057)];
 const pitch=[2984,2985,2986,...span(2988,2991)],crank=[3010,3011,3012,3013,3015,3016];
 const rod=[3017,3018,3019],arm=[...span(3039,3043),...span(3046,3052)];
 const winch=[3022,3023,3024,3027,3028,3029,3032],branch=[2979,2980];
 const casing=[2947,2981,3020,3021,3053,3054,3055,3056];
 const refs=[...handle,...idler,...drive,...upper];
 ctx.check(refs.length===122,'屋顶吊机零件归属异常');
 const table=at(2947),axle=at(3012),hinge=at(3040).lerp(at(3041),.5);
 const pin=at(3013),end=at(3046),drum=at(3028),hook=at(3057);
 const fixed=[[handle,at(2384),1],[idler,at(2378),-1],[drive,at(3060),.6]];
 const pitchAxis=at(2985),branchAxis=at(2980);
 const axisAngle=(a,b)=>deg(Math.atan2(a.y*b.z-a.z*b.y,a.y*b.y+a.z*b.z));
 const AD=end.clone().sub(hinge),BD=end.clone().sub(pin);
 const elevation=deg(Math.atan2(AD.y,AD.z));
 function rotateX(point,centre,angle){
  return point.clone().sub(centre).applyAxisAngle(X,rad(angle)).add(centre);
 }
 function linkage(beta){
  const B=rotateX(pin,axle,beta),w=B.clone().sub(hinge);
  const d=Math.hypot(w.y,w.z),r=Math.hypot(AD.y,AD.z),l=Math.hypot(BD.y,BD.z);
  const a=(r*r-l*l+d*d)/(2*d),h2=r*r-a*a;
  if(h2<0)return null;
  // Keep the same signed intersection of the two circles through the peak.
  const h=Math.sqrt(h2),v=V(0,(a*w.y+h*w.z)/d,(a*w.z-h*w.y)/d);
  const link=hinge.clone().add(v).sub(B);
  return {shift:B.sub(pin),tilt:beta?axisAngle(AD,v):0,rod:beta?axisAngle(BD,link):0};
 }
 // Match crane-cable.js in the upper frame. Only the drum-to-first-guide
 // span varies. The other guides are rigidly mounted on the same boom.
 const guide=(id,y,z)=>V(0,y,z).applyQuaternion(parts.get(id).quaternion).add(at(id));
 const first=guide(3042,.68,-.34),tip=guide(3049,-.74,-1.1),eye=guide(3057,.54,0);
 const drumAxis=X.clone().applyQuaternion(parts.get(3028).quaternion).normalize();
 const circumference=2*Math.PI*.61;
 function feed(point){
  const side=point.clone().sub(drum).cross(drumAxis).normalize();
  return point.distanceTo(drum.clone().addScaledVector(side,.61));
 }
 const initialFeed=feed(first),initialDrop=tip.y-eye.y;
 function solve(state){
  const k=linkage(state.beta);
  if(!k)return null;
  const change=feed(rotateX(first,hinge,k.tilt))-initialFeed;
  const drop=initialDrop+state.rope-change;
  if(drop<1.10)return null;
  const head=rotateX(tip,hinge,k.tilt);
  const delta=head.clone().sub(tip).addScaledVector(Y,change-state.rope);
  return {...k,delta,head,drop};
 }
 const zero=()=>({yaw:0,beta:0,rope:0});
 let state=zero(),pose=solve(state),run=null,warning='';
 const sliders={yaw:control('c1-turn'),beta:control('c2-luff'),rope:control('c3-rope')};
 const pause=control('c-pause'),hint=control('crane-c-hint'),usage=hint.textContent;
 const group=ctx.register({
  name:'屋顶吊机',modules:['sky','modelRoof','crane'],refs,
  triggers:[...span(2388,2391),...casing,...pitch,...arm,...winch,3057],
  get moved(){return !!(state.yaw||state.beta||state.rope||run)},
  pose(m){
   const input=state.yaw*35/9,spin=-state.rope*360/circumference;
   for(const [ids,origin,k] of fixed)m.rotate(ids,origin.toArray(),X.toArray(),input*k);
   m.rotate(upper,table.toArray(),Y.toArray(),state.yaw);
   const turn=(ids,centre,angle)=>m.rotate(ids,centre.toArray(),X.toArray(),angle);
   turn(pitch,pitchAxis,-state.beta/.6);
   turn(crank,axle,state.beta);
   m.translate(rod,Y.toArray(),pose.shift.y);
   m.translate(rod,Z.toArray(),pose.shift.z);
   turn(rod,pin,pose.rod);
   turn(arm,hinge,pose.tilt);
   turn(winch,drum,spin);
   turn(branch,branchAxis,-spin*5/3);
   m.translate([3057],Y.toArray(),pose.delta.y);
   m.translate([3057],Z.toArray(),pose.delta.z);
  },
  startDrag,
  reset(){stop();state=zero();pose=solve(state);warning='';display()},
  link:display
 });
 function bearing(){
  const value=state.yaw-360*Math.floor(state.yaw/360);
  return value===0&&state.yaw>0?360:value;
 }
 function display(){
  for(const [key,el] of Object.entries(sliders)){
   el.disabled=!group.joined;
   el.value=key==='yaw'?bearing():state[key];
  }
  const yaw=Number(sliders.yaw.value);
  control('c1-status').textContent=yaw.toFixed(1)+'°';
  control('c2-status').textContent=state.beta.toFixed(1)+'° · 仰角 '+(elevation-pose.tilt).toFixed(1)+'°';
  control('c3-status').textContent=state.rope.toFixed(2)+' 格';
  for(const el of (ctx.ui||document).querySelectorAll('#s71837-crane-c button'))el.disabled=!group.joined;
  pause.disabled=!run;
  hint.textContent=group.joined?(warning||usage):'装回步道、模型店顶和吊机并退出单独查看后可操作。';
 }
 // Use current model-space boxes for high roof pieces. A vertical envelope
 // covers the hook and free span. Sample the swept path even for slider jumps.
 function obstacles(){
  const boxes=[],inv=model.matrixWorld.clone().invert();
  for(const id of ['sky','modelRoof','model','magicRoof','magic','mech']){
   for(const p of room.get(id).pieces){
    if(!p.visible)continue;
    const b=p.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(p.matrixWorld));
    if(b.max.y<35*unit)continue;
    b.min.divideScalar(unit);b.max.divideScalar(unit);boxes.push(b);
   }
  }
  return boxes;
 }
 function blocked(next,k,boxes){
  const toModel=p=>p.clone().sub(table).applyAxisAngle(Y,rad(next.yaw)).add(table);
  const top=toModel(k.head),bottom=toModel(hook.clone().add(k.delta));
  const box=new T.Box3().setFromPoints([top,bottom]);
  box.min.y-=2.6;box.expandByVector(V(.75,0,.75));
  const armLine=new T.Line3(toModel(hinge),top);
  const ray=new T.Ray(armLine.start,armLine.delta(V()).normalize());
  return boxes.some(b=>{
   if(b.intersectsBox(box))return true;
   if(b.max.y<hinge.y-1.5)return false;
   const hit=ray.intersectBox(b.clone().expandByScalar(1.5),V());
   return hit&&hit.distanceTo(armLine.start)<=armLine.distance();
  });
 }
 function set(key,target,boxes){
  const from=state[key],steps=Math.max(1,Math.ceil(Math.abs(target-from)/(key==='rope'?.25:1)));
  warning='';
  for(let i=1;i<=steps;i++){
   const next={...state,[key]:from+(target-from)*i/steps};
   const k=solve(next);
   if(!k||blocked(next,k,boxes)){
    warning=k?'接近屋面，请先收绳或抬臂。':'吊钩接近臂头，请先放绳。';
    stop();break;
   }
   state=next;pose=k;
  }
  display();ctx.refresh();
 }
 function stop(){if(run)cancelAnimationFrame(run.frame);run=null}
 function ready(){return group.joined&&ctx.ready()}
 function go(key,to){
  if(!ready())return;
  stop();ctx.clearHighlight();
  const from=state[key],boxes=obstacles();
  if(ctx.still.matches||from===to){set(key,to,boxes);return}
  const start=performance.now(),duration=Math.max(220,Math.abs(to-from)*({yaw:12,beta:15,rope:115})[key]);
  function tick(now){
   if(!ready()){stop();display();return}
   const t=clamp((now-start)/duration,0,1);
   run=t===1?null:{frame:requestAnimationFrame(tick)};
   set(key,from+(to-from)*t*t*(3-2*t),boxes);
  }
  run={frame:requestAnimationFrame(tick)};display();
 }
 function startDrag(hit,event,ray){
  if(!ready())return null;
  stop();display();
  const id=Number(hit.part.userData.ref),boxes=obstacles();
  const vertical=Y.clone().transformDirection(model.matrixWorld);
  const origin=hit.point.clone(),start=ctx.axisLineParam(ray,origin,vertical);
  const initial={...state},pointY=pose.head.y;
  if(id===3057||arm.includes(id)){
   const rising=initial.beta<=32;
   return {move(e,r){
    if(Math.abs(r.direction.dot(vertical))>.9999)return;
    const dy=(ctx.axisLineParam(r,origin,vertical)-start)/unit;
    if(id===3057){set('rope',clamp(initial.rope-dy,0,12),boxes);return}
    // Invert tip height only on the current side of the upper dead point.
    let lo=rising?0:32,hi=rising?32:150;
    for(let j=0;j<16;j++){
     const mid=(lo+hi)*.5,y=rotateX(tip,hinge,linkage(mid).tilt).y;
     if((y<pointY+dy)===rising)lo=mid;else hi=mid;
    }
    set('beta',(lo+hi)*.5,boxes);
   }};
  }
  const key=pitch.includes(id)?'beta':winch.includes(id)?'rope':'yaw';
  const gain=handle.includes(id)?9/35:key==='beta'?-.6:key==='rope'?-circumference/360:1;
  const axis=casing.includes(id)?vertical:X.clone().applyAxisAngle(Y,handle.includes(id)?0:rad(state.yaw)).transformDirection(model.matrixWorld);
  const centre=(casing.includes(id)?parts.get(2947):hit.part).getWorldPosition(V());
  const plane=new T.Plane().setFromNormalAndCoplanarPoint(axis,origin);
  const prev=origin.clone().sub(centre).projectOnPlane(axis);
  const screen=Math.abs(ray.direction.dot(axis))<.15||prev.length()<.15*unit;
  let x=event.clientX;
  return {move(e,r){
   let angle;
   if(screen){angle=(e.clientX-x)*Math.sign(gain);x=e.clientX}
   else{
    const p=r.intersectPlane(plane,V());
    if(!p)return;
    const next=p.sub(centre).projectOnPlane(axis);
    if(next.length()<.1*unit)return;
    angle=deg(Math.atan2(axis.dot(V().crossVectors(prev,next)),prev.dot(next)));
    prev.copy(next);
   }
   const value=state[key]+angle*gain;
   set(key,key==='yaw'?value:clamp(value,0,Number(sliders[key].max)),boxes);
  }};
 }
 for(const [key,el] of Object.entries(sliders))el.oninput=()=>{
  if(!ready()){display();return}
  stop();
  const target=el.valueAsNumber+(key==='yaw'?state.yaw-bearing():0);
  set(key,target,obstacles());
 };
 control('c1-home').onclick=()=>go('yaw',0);
 control('c1-out').onclick=()=>go('yaw',state.yaw+360);
 control('c2-home').onclick=()=>go('beta',0);
 control('c2-top').onclick=()=>go('beta',32);
 control('c2-out').onclick=()=>go('beta',150);
 control('c3-home').onclick=()=>go('rope',0);
 control('c3-out').onclick=()=>go('rope',12);
 pause.onclick=()=>{stop();display();ctx.refresh()};
 display();
}

// Book I, steps 161–172. 856 is captured by the drum. Each blue slat's
// local +Y runs from its upper hinge to its own pin, one pitch below it.
function installRollerShutter(ctx,control){
 const {parts,unit,model}=ctx;
 const {clamp,degToRad:rad,radToDeg:deg}=T.MathUtils;
 const range=(first,last)=>Array.from({length:last-first+1},(_,i)=>first+i);
 const ids=range(856,866),shaft=[...range(843,856),867,868,869,...range(873,877),879],idler=[885,886];
 const input=control('shutter-travel'),status=control('shutter-status'),home=control('shutter-home');
 const open=control('shutter-open'),pause=control('shutter-pause');
 const centre=id=>parts.get(id).position.clone().divideScalar(unit);
 const origin=centre(843),axis=[0,0,1],Z=V(...axis),rest=ids.map(centre);
 const heading=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
 const step=(p,a)=>V(p.x+Math.cos(a),p.y+Math.sin(a),p.z);
 const guide=rest.slice(3),entry=guide[0],arc=centre(674);
 const bearings=guide.map(p=>heading(arc,p));
 const radii=guide.map(p=>Math.hypot(p.x-arc.x,p.y-arc.y));
 // Preserve the measured pin positions in the two curved rails. Solve for
 // chord length, not arc length, so even the link straddling the lip fits.
 function rail(t){
  const i=Math.min(Math.floor(t),guide.length-2),f=t-i;
  const a=bearings[i]+f*(bearings[i+1]-bearings[i]);
  const r=radii[i]+f*(radii[i+1]-radii[i]);
  return V(arc.x+r*Math.cos(a),arc.y+r*Math.sin(a),entry.z);
 }
 // Contact angles in drum coordinates. The first blue link folds between
 // the pins. The next links wrap outside the 1.46-stud end discs, allowing
 // for the 0.20-stud hinge and a small clearance. Fit the first fold and
 // transition radius, then intersect successive unit chords with the rim.
 const contact=[0,rad(-75)];
 let pin=step(rest[0].clone().sub(origin),contact[1]);
 for(let i=2;i<ids.length;i++){
  const r=Math.hypot(pin.x,pin.y),rim=i===2?1.80:1.72;
  let a=Math.atan2(pin.y,pin.x)-Math.acos((rim*rim-r*r-1)/(2*r));
  while(a>contact[i-1])a-=2*Math.PI;
  contact.push(a);pin=step(pin,a);
 }
 function solve(degrees){
  const angle=rad(degrees);
  const pins=[rest[0].clone().sub(origin).applyAxisAngle(Z,angle).add(origin)];
  let railAt=null;
  for(let i=1;i<ids.length;i++){
   const p=pins[i-1];
   if(railAt===null&&p.distanceToSquared(entry)>1){
    // A taut free link points to the rail until the turning drum picks
    // it up. Ease out the tiny initial bend left by the imported pose.
    let a=heading(p,entry);
    if(i<3)a+=(heading(rest[i-1],rest[i])-heading(rest[i-1],entry))*Math.max(0,1-degrees/18);
    pins.push(step(p,Math.max(a,angle+contact[i])));
   }else{
    let lo=railAt??0,hi=lo+1.1;
    for(let j=0;j<18;j++){
     const mid=(lo+hi)/2;
     if(rail(mid).distanceToSquared(p)<1)lo=mid;else hi=mid;
    }
    railAt=(lo+hi)/2;
    pins.push(rail(railAt));
   }
  }
  return pins;
 }
 // Stop with the last pin still in both guides. No extra turn beyond it.
 let low=0,high=300;
 for(let n=0;n<17;n++){
  const mid=(low+high)/2;
  if(solve(mid).at(-1).y<entry.y)low=mid;else high=mid;
 }
 const limit=Math.floor(low*100)/100;
 let angle=0,pins=rest,run=null;
 const group=ctx.register({name:'蓝色卷帘',refs:[...shaft,...idler,...ids.slice(1)],triggers:[875,...ids],
  get moved(){return angle!==0||!!run},
  pose(m){
   if(!angle)return;
   m.rotate(shaft,origin.toArray(),axis,angle);
   m.rotate(idler,centre(886).toArray(),axis,-angle);
   for(let i=1;i<ids.length;i++){
    const shift=pins[i].clone().sub(rest[i]);
    const turn=heading(pins[i-1],pins[i])-heading(rest[i-1],rest[i]);
    m.translate([ids[i]],shift.toArray(),shift.length());
    m.rotate([ids[i]],rest[i].toArray(),axis,deg(turn));
   }
  },
  play(){go(angle===limit?0:limit)},startDrag,
  reset(){stop();angle=0;pins=rest;display()}
 });
 function display(){
  input.value=angle;
  const lift=Math.max(0,pins.at(-1).y-rest.at(-1).y);
  status.textContent=angle.toFixed(1)+'° · 提升 '+lift.toFixed(2)+' 格';
  home.disabled=!angle;open.disabled=angle===limit;pause.disabled=!run;
 }
 function stop(){if(run)cancelAnimationFrame(run.frame);run=null}
 function set(value){
  angle=clamp(value,0,limit);pins=angle?solve(angle):rest;
  display();ctx.refresh();
 }
 function go(target){
  if(!group.joined||!ctx.ready())return;
  stop();ctx.clearHighlight();
  const from=angle;
  if(ctx.still.matches||from===target){set(target);return}
  const start=performance.now(),duration=Math.max(300,Math.abs(target-from)*3400/limit);
  function tick(now){
   const t=clamp((now-start)/duration,0,1);
   if(t===1){run=null;set(target);return}
   run.frame=requestAnimationFrame(tick);set(from+(target-from)*t*t*(3-2*t));
  }
  run={frame:requestAnimationFrame(tick)};display();
 }
 function startDrag(hit,event,ray){
  if(!group.joined||!ctx.ready())return null;
  stop();display();
  let dragged=false;
  const along=Z.clone().transformDirection(model.matrixWorld);
  const hub=hit.part.getWorldPosition(V());
  const prev=hit.point.clone().sub(hub).projectOnPlane(along);
  if(Number(hit.part.userData.ref)!==875||Math.abs(ray.direction.dot(along))<.12||prev.length()<unit*.12){
   let y=event.clientY;
   return {move(e){const dy=y-e.clientY;y=e.clientY;if(Math.abs(dy)>.5)dragged=true;set(angle+dy*limit/180)},end(){if(!dragged)go(angle===limit?0:limit)}};
  }
  const plane=new T.Plane().setFromNormalAndCoplanarPoint(along,hit.point);
  return {move(e,r){
   const p=r.intersectPlane(plane,V());if(!p)return;
   const next=p.sub(hub).projectOnPlane(along);
   if(next.length()<unit*.1)return;
   const delta=deg(Math.atan2(along.dot(V().crossVectors(prev,next)),prev.dot(next)));
   if(Math.abs(delta)>.2)dragged=true;
   set(angle+delta);
   prev.copy(next);
  },end(){if(!dragged)go(angle===limit?0:limit)}};
 }
 input.max=limit;input.oninput=()=>{if(!ctx.ready()){display();return}stop();set(input.valueAsNumber)};
 home.onclick=()=>go(0);open.onclick=()=>go(limit);
 pause.onclick=()=>{stop();display();ctx.refresh()};display();
}

