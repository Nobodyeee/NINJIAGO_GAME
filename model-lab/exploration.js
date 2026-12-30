@WALKER_JS@

// Nearby bricks only. The builder has instanced batches, while the individual
// pages have movable meshes. Both use the same world-space collision grid.
function surveyStreet(districts,unit,assembly){
 const grid=new Map(),dynamic=[],boards=[],all=[],surfaces=new Map(),proxies=new Map();
 const cell=x=>Math.floor(x/4),key=(x,z)=>x*10000+z;
 const matrix=new T.Matrix4(),local=new T.Matrix4();
 const bounds=new T.Box3();
 function add(geometry,world,part,mesh,code,ref){
  const source=geometry.boundingBox;
  const box=source.clone().applyMatrix4(world);
  box.min.divideScalar(unit);box.max.divideScalar(unit);
  const board=part==='3811'||part==='3857'||part==='water';
  if(board)boards.push(box);
  bounds.union(box);
  const shape={box,geometry,code,ref,part,world:mesh?mesh.matrixWorld:world.clone()};
  all.push(shape);
  if(mesh&&assembly.movable(mesh)){
   surfaces.set(box,shape);
   dynamic.push({box,mesh,prev:mesh.matrixWorld.clone()});
   return;
  }
  if(part==='30134'){
   // The six treads are moulded into one piece. Slice in local coordinates
   // before applying the set rotation, including the extra tab at the top.
   for(let k=0;k<6;k++){
    const top=-5.8+1.2*k;
    const tread=new T.Box3(V(-2,top-1.4,k===5?-4:2-k),V(2,top,3-k));
    tread.min.multiplyScalar(unit);tread.max.multiplyScalar(unit);
    tread.applyMatrix4(world);tread.min.divideScalar(unit);tread.max.divideScalar(unit);
    index(tread);proxies.set(tread,shape);
   }
  }else if(part==='60596'&&box.max.y-box.min.y>5){
   // Leave the centre of a door frame open even after the door has moved.
   const axis=box.max.x-box.min.x>box.max.z-box.min.z?'x':'z';
   for(const [a,edge,opposite,thickness] of [[axis,'min','max',.37], [axis,'max','min',.37],
    ['y','min','max',.45],['y','max','min',.57]]){
    const strip=box.clone();
    strip[opposite][a]=box[edge][a]+(edge==='min'?1:-1)*thickness;
    index(strip);proxies.set(strip,shape);
   }
  }else{
   index(box);
   if(!board)surfaces.set(box,shape);else proxies.set(box,shape);
  }
 }
 function index(b){
  for(let x=cell(b.min.x);x<=cell(b.max.x);x++)for(let z=cell(b.min.z);z<=cell(b.max.z);z++){
   const k=key(x,z);if(!grid.has(k))grid.set(k,[]);
   grid.get(k).push(b);
  }
 }
 for(const [code,root] of districts){
  root.updateMatrixWorld(true);
  root.traverseVisible(o=>{
   if(!o.isMesh||o.userData.stickerPlane)return;
   if(o.isInstancedMesh){
    for(let i=0;i<o.count;i++){
     o.getMatrixAt(i,local);
     add(o.geometry,matrix.multiplyMatrices(o.matrixWorld,local),String(o.userData.parts[i].part),null,code,o.userData.parts[i].ref);
    }
   }else if(o.userData.part!=null)add(o.geometry,o.matrixWorld,String(o.userData.part),o,code,o.userData.ref);
  });
 }
 // Treat a water tile as one walkable surface. Its submerged plate and
 // studs need no extra collision or picking entries.
 const water=assembly?.water;
 if(water)for(let i=0;i<water.count;i++){
  water.getMatrixAt(i,local);
  add(water.geometry,matrix.multiplyMatrices(water.matrixWorld,local),'water',null);
 }
 function sync(){
  let changed=false;
  for(const {mesh,box,prev} of dynamic){
   if(prev.equals(mesh.matrixWorld))continue;
   prev.copy(mesh.matrixWorld);
   box.copy(mesh.geometry.boundingBox).applyMatrix4(prev);
   box.min.divideScalar(unit);box.max.divideScalar(unit);
   surfaces.get(box).vertices=null;
   changed=true;
  }
  return changed;
 }
 function nearby(x,z,r){
  const list=new Set();
  for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(z-r);j<=cell(z+r);j++){
   const bucket=grid.get(key(i,j));
   if(bucket)for(const b of bucket)if(overlaps(b,x,z,r))list.add(b);
  }
  for(const {box} of dynamic)if(overlaps(box,x,z,r))list.add(box);
  return [...list];
 }
 function overlaps(b,x,z,r){
  const dx=Math.max(0,b.min.x-x,x-b.max.x),dz=Math.max(0,b.min.z-z,z-b.max.z);
  return dx*dx+dz*dz<r*r;
 }
 // Only unpack bricks close enough to obstruct a step. A rotated rail or
 // curved facade can enclose a large empty area in its world bounding box.
 const query=new T.Box3(),triangle=new T.Triangle(),vertex=V();
 function touches(box,x,z,r,bottom,top){
  const shape=surfaces.get(box);
  if(!shape)return true; // manually split treads, door frames and baseplates
  query.min.set(x-r,bottom,z-r);query.max.set(x+r,top,z+r);
  if(!shape.vertices){
   const pos=shape.geometry.attributes.position;
   shape.vertices=new Float32Array(pos.count*3);
   for(let i=0;i<pos.count;i++){
    vertex.fromBufferAttribute(pos,i).applyMatrix4(shape.world).divideScalar(unit).toArray(shape.vertices,i*3);
   }
  }
  const v=shape.vertices,idx=shape.geometry.index?.array,n=idx?idx.length:v.length/3;
  for(let i=0;i<n;i+=3){
   const a=(idx?idx[i]:i)*3,b=(idx?idx[i+1]:i+1)*3,c=(idx?idx[i+2]:i+2)*3;
   if(Math.max(v[a+1],v[b+1],v[c+1])<bottom||Math.min(v[a+1],v[b+1],v[c+1])>top||
      Math.max(v[a],v[b],v[c])<x-r||Math.min(v[a],v[b],v[c])>x+r||
      Math.max(v[a+2],v[b+2],v[c+2])<z-r||Math.min(v[a+2],v[b+2],v[c+2])>z+r)continue;
   triangle.a.fromArray(v,a);triangle.b.fromArray(v,b);triangle.c.fromArray(v,c);
   if(query.intersectsTriangle(triangle))return true;
  }
  return false;
 }
 function onBoard(x,z){
  return boards.some(b=>x>=b.min.x&&x<=b.max.x&&z>=b.min.z&&z<=b.max.z);
 }
 const cast=new T.Ray(),contact=V();
 function cameraRoom(origin,back,distance){
  cast.set(origin,back);
  for(const b of nearby(origin.x,origin.z,distance+.5)){
   if(b.max.y<origin.y-distance||b.min.y>origin.y+distance)continue;
   if(cast.intersectBox(b,contact))distance=Math.min(distance,Math.max(0,origin.distanceTo(contact)-.4));
  }
  return distance;
 }
 function pick(e,canvas,camera){
  const r=canvas.getBoundingClientRect(),ray=new T.Raycaster();
  ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera);
  cast.copy(ray.ray);cast.origin.divideScalar(unit);
  // Narrow phase against real triangles even in the instanced street.
  const probe=new T.Mesh();probe.material.side=T.DoubleSide;
  let best=null;
  for(const {box,geometry,world} of all){
   if(!cast.intersectsBox(box))continue;
   probe.geometry=geometry;probe.matrixWorld.copy(world);
   const h=ray.intersectObject(probe,false)[0];
   if(h&&(!best||h.distance<best.distance))best=h;
  }
  probe.material.dispose();
  return best?.point.divideScalar(unit);
 }
 const source=box=>surfaces.get(box)||proxies.get(box);
 return {nearby,onBoard,bounds,cameraRoom,sync,pick,touches,source};
}
// Diagnostic only. The attempted move supplies the actual rejecting part, so
// a camera obstruction or a neighbouring display mesh cannot be mistaken for it.
function collisionView(scene,unit,radius,step){
 const panel=$('#collision-info'),hit=$('#collision-hit'),size=$('#collision-size');
 const layer=new T.Group(),body=new T.Box3Helper(new T.Box3(),0x30edff);
 layer.name='collision-view';layer.scale.setScalar(unit);
 const ring=new T.Mesh(new T.RingGeometry(radius-.025,radius,48),new T.MeshBasicMaterial({color:0x30edff,side:T.DoubleSide}));
 ring.rotation.x=-Math.PI/2;
 const blocker=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial({color:0xff3818,opacity:.45,side:T.DoubleSide}));
 const cube=blocker.geometry;
 blocker.matrixAutoUpdate=false;blocker.visible=false;
 for(const m of [body,ring,blocker]){
  Object.assign(m.material,{depthTest:false,depthWrite:false,transparent:true});
  m.renderOrder=m===blocker?100:101;layer.add(m);
 }
 const contact=V(),width=(2*radius).toFixed(2);
 let reason='',part=null,box=null;
 function clear(){blocker.visible=false;hit.textContent='';box=part=null;reason=''}
 return {
  show(){panel.hidden=false;scene.add(layer)},
  hide(){panel.hidden=true;clear();layer.removeFromParent();blocker.geometry=cube},
  clear,
  reject(feet,b,source,why){
   const changed=b!==box||reason!==why;
   contact.copy(feet);box=b;part=source;reason=why;
   return changed;
  },
  draw(feet,height,flying,close){
   if(reason&&((flying&&reason!=='无法落地')||contact.distanceToSquared(feet)>1))clear();
   const text=`宽 ${width} × 深 ${width} × 高 ${height.toFixed(2)} 格`;
   if(size.textContent!==text)size.textContent=text;
   const label=flying?'飞行中 · 暂停步行碰撞':`初筛半径 ${radius} 格 · 跨步上限 ${step} 格`;
   if($('#collision-step').textContent!==label)$('#collision-step').textContent=label;
   // Both tests are world-aligned. Do not rotate the box with the avatar.
   body.visible=ring.visible=!flying&&close<.96;
   body.box.min.set(feet.x-radius,feet.y,feet.z-radius);
   body.box.max.set(feet.x+radius,feet.y+height,feet.z+radius);
   ring.position.copy(feet);
   blocker.visible=!!box;
   if(box){
    if(part.box===box){
     blocker.geometry=part.geometry;
     blocker.matrix.makeScale(1/unit,1/unit,1/unit).multiply(part.world);
    }else{
     // A staircase tread or a frame strip has its own collision surface.
     blocker.geometry=cube;box.getCenter(blocker.position);box.getSize(blocker.scale);blocker.updateMatrix();
    }
    blocker.matrixWorldNeedsUpdate=true;
   }
   const desc=part?.code?` · ${part.code} #${part.ref}（${part.part}）`:part?' · 水面':'';
   const dims=box?`\n${part.box===box?'零件包围盒':'分段碰撞盒'} ${(box.max.x-box.min.x).toFixed(2)} × ${(box.max.z-box.min.z).toFixed(2)} × ${(box.max.y-box.min.y).toFixed(2)} 格`:'';
   const message=reason?'最近受阻 · '+reason+desc+dims:'';
   if(hit.textContent!==message)hit.textContent=message;
  }
 };
}
function installExploration({scene,camera,controls,renderer,render,skin,unit,districts,assembly,onExit,
 ready=assembly?.ready,panorama=assembly?.panorama}){
 const canvas=renderer.domElement,status=$('#explore-status');
 const enter=$('#explore-enter'),pick=$('#explore-pick'),view=$('#explore-view'),fly=$('#explore-fly');
 const keys=new Set(),feet=V(),heading=V(),back=V(),eye=V(),right=V(),forward=V();
 const stick=new T.Vector2(),pad=$('#explore-stick'),up=$('#explore-up'),down=$('#explore-down');
 // The bare 3626c head ends five studs above the soles, independent of headgear.
 const eyeHeight=4.2,standing=5.0,radius=.55,step=1.41,gravity=32;
 let diagnostic=null,showCollision=false;
 function toggleCollision(){
  showCollision=!showCollision;
  diagnostic??=collisionView(scene,unit,radius,step);
  if(showCollision)diagnostic.show();else diagnostic.hide();
  dirty=true;
 }
 function reject(box,why){
  if(showCollision&&diagnostic.reject(feet,box,street.source(box),why))dirty=true;
  return false;
 }
 const crouch=$('#explore-crouch');
 let height=standing,lowered=false,bend=0,duck=0,hand=0,pressId=null;
 const clamp=T.MathUtils.clamp;
 // Clear sections of each assembled street, in the unrotated baseplate frame.
 const starts={
  '70620':[-8,20.4,14.4,84], '70657':[3,2,12.6,-14],
  '71741':[.5,20.4,14.5,83], '71799':[8,20.4,-11,-90],
  '71837':[-5.3,1.8,11.6,0]
 };
 let walker,street,home,saved,active=false,picking=false,first=false,flying=false;
 let yaw=0,pitch=0,boom=10,vertical=0,grounded=true,phase=0,stride=0,turn=null;
 let eyeBase=0,viewProgress=0,tight=false;
 let raf=0,last=0,toast=0,stickId=null,startPointer=null,dirty=true;
 let look='free',lastMouseTime=-Infinity,lastMouseY=0,mouseBatch=null;
 const dragOffset=new T.Vector2();
 const locked=()=>active&&document.pointerLockElement===canvas;
 enter.disabled=false;
 canvas.tabIndex=0;
 $('#explore-interact').hidden=!assembly;
 function note(message,delay=2400){
  clearTimeout(toast);status.textContent=message;status.hidden=!message;
  if(delay&&message)toast=setTimeout(()=>{status.hidden=true},delay);
 }
 function setLook(mode){
  look=mode;
  lastMouseTime=-Infinity;lastMouseY=0;mouseBatch=null;
  document.body.toggleAttribute('data-look-locked',mode==='locked');
  $('#explore-look').textContent=mode==='locked'?'移动鼠标转向':mode==='denied'?'右键拖动转向':'光标自由';
  $('#explore-toggle').textContent=mode==='locked'?'显示光标':'恢复跟随';
  dragOffset.set(0,0);
 }
 function unlock(){
  setLook('free');
  if(document.pointerLockElement===canvas)document.exitPointerLock();
 }
 function lockFailed(){
  if(!active||look!=='pending')return;
  setLook('denied');
  note('浏览器未锁定鼠标。可按中键重试，或用右键拖动、方向键转向。',4200);
 }
 function lock(){
  // Request directly in the click / pointer gesture, before user activation expires.
  if(!active||look==='pending'||locked())return;
  setLook('pending');
  canvas.focus({preventScroll:true});
  try{
   const result=canvas.requestPointerLock();
   result?.catch(lockFailed);
  }catch{lockFailed()}
 }
 document.addEventListener('pointerlockerror',lockFailed);
 document.addEventListener('pointerlockchange',()=>{
  if(document.pointerLockElement===canvas){
   if(!active||look==='free'){unlock();return}
   assembly?.endGesture();
   setLook('locked');note('');dirty=true;
  }else if(active&&look==='locked'){
   // Browsers may consume Escape themselves. A middle click or blur has
   // already switched to free mode before asking the browser to unlock.
   if(document.hasFocus()&&!document.hidden)exit();
   else suspend();
  }
 });
 function suspend(){
  if(!active)return;
  release();unlock();
 }
 function aimPoint(){
  const r=canvas.getBoundingClientRect();
  return {clientX:r.left+r.width/2,clientY:r.top+r.height/2};
 }
 function aimEvent(e){
  // Locked events keep the coordinates of the entry button. Pick at the
  // reticle instead, accumulating relative movement only for a grabbed prop.
  const point=aimPoint();
  return {clientX:point.clientX+dragOffset.x,clientY:point.clientY+dragOffset.y,
   button:e.button,buttons:e.buttons,pointerId:e.pointerId,pointerType:e.pointerType,
   isPrimary:e.isPrimary,preventDefault:()=>e.preventDefault()};
 }
 function rotateView(dx,dy,scale){
  if(!dx&&!dy)return;
  yaw+=dx*scale;pitch=clamp(pitch-dy*scale,-1.35,1.35);dirty=true;
 }
 // A single bad relative Y on lock or cursor recentering can point the
 // camera straight up. Keep horizontal turns and the original sensitivity.
 function mouseLook({movementX:dx,movementY:dy,timeStamp}){
  if(!Number.isFinite(dx)||!Number.isFinite(dy)||(!dx&&!dy))return;
  const gap=timeStamp-lastMouseTime;
  const limit=gap<0||gap>100?64:clamp(Math.abs(lastMouseY)*4,112,256);
  lastMouseTime=timeStamp;
  lastMouseY=Math.abs(dy)>limit?0:dy;
  rotateView(dx,lastMouseY,.003);
 }
 function floorAt(x,z,low,high){
  let y=-Infinity;
  for(const b of street.nearby(x,z,radius)){
   if(b.max.y<=y||b.max.y>high+.002||b.max.y<low-.002)continue;
   if(supports(b,x,z))y=b.max.y;
  }
  return y;
 }
 function supports(b,x,z){
  // The flat surface is typically 0.2 stud below the tops of the studs.
  return street.touches(b,x,z,radius,b.max.y-.23,b.max.y+.01);
 }
 function clear(x,y,z,h=height,reason=''){
  const obstacle=street.nearby(x,z,radius).find(b=>b.min.y<y+h-.01&&b.max.y>y+.025&&
   street.touches(b,x,z,radius,y+.025,y+h-.01));
  if(obstacle&&reason)reject(obstacle,reason);
  return !obstacle;
 }
 function landing(point,range){
  // Search a small ring around the click, not a roof several storeys higher.
  let best=null,score=Infinity;
  for(let r=0;r<=range;r+=.5){
   if(r>score)break;
   const samples=r?Math.ceil(12*r):1;
   for(let i=0;i<samples;i++){
    const a=2*Math.PI*i/samples,x=point.x+r*Math.cos(a),z=point.z+r*Math.sin(a);
    if(!street.onBoard(x,z))continue;
    const y=floorAt(x,z,point.y-1.6,point.y+1.4);
    if(!Number.isFinite(y)||!clear(x,y,z,standing))continue;
    const cost=r+Math.abs(y-point.y)*1.5;
    if(cost<score){score=cost;best=V(x,y,z)}
   }
  }
  return best;
 }
 function defaultStart(sets){
  for(const [code,root] of sets){
   const [x,y,z,angle]=starts[code];
   const p=V(x,y,z).multiplyScalar(unit).applyMatrix4(root.matrixWorld).divideScalar(unit);
   const spot=landing(p,5);
   if(spot)return {spot,yaw:T.MathUtils.degToRad(angle)-root.rotation.y};
  }
  return null;
 }
 function setPick(next){
  startPointer=null;picking=next;
  document.body.toggleAttribute('data-picking-start',next);
  pick.textContent=next?'取消选点':'选起点';
  assembly?.endGesture();
  note(next?'点击可站立的路面、桥面或屋顶，按 Esc 取消。':'',0);
  if(!next&&!active)street=null;
 }
 function refresh(){
  document.body.dataset.exploring=first?'first':'third';
  document.body.dataset.travel=flying?'fly':'walk';
  view.textContent=first?'第一人称':'第三人称';
  view.setAttribute('aria-label',view.textContent+'，切换到'+(first?'第三人称':'第一人称'));
  fly.setAttribute('aria-pressed',String(flying));
  $('#explore-vertical').innerHTML=flying?'<b>空格 / C</b>升降':'<b>空格</b>跳跃　<b>C</b>下蹲 / 站立';
  crouch.setAttribute('aria-pressed',String(lowered));
  crouch.textContent=lowered?'站起':'下蹲';
  up.textContent=flying?'上升':'跳跃';down.hidden=!flying;
  dirty=true;
 }
 function project(dt=0,snap=false){
  // Compute both ends from the live pose, even when turning or walking
  // during the switch. Keep wall clearance independent of the blend.
  eye.copy(feet);eye.y=eyeBase+eyeHeight-(standing-height);
  forward.set(Math.sin(yaw),0,-Math.cos(yaw));
  right.set(Math.cos(yaw),0,Math.sin(yaw));
  back.copy(forward).multiplyScalar(-Math.cos(pitch-.21));
  back.y=-Math.sin(pitch-.21);
  back.addScaledVector(right,Math.min(.23,camera.aspect*.25)).normalize();
  const room=first&&viewProgress===1?boom:street.cameraRoom(eye,back,boom);
  // Use separate entry and exit thresholds so a wall never holds the
  // camera halfway through the player or makes it flicker at an edge.
  tight=room<(tight?5.8:5.1);
  const target=first||tight?1:0;
  const smooth=T.MathUtils.smoothstep;
  if(snap)viewProgress=target;
  else if(viewProgress!==target){
   // A second tap reverses from the current pose, including mid-stride.
   const step=Math.min(dt,.08)/(tight&&!first ? .23 : .48);
   viewProgress=target?Math.min(1,viewProgress+step):Math.max(0,viewProgress-step);
  }
  // Interpolate over the available space, not the part behind the wall.
  const close=smooth(viewProgress,0,1);
  const pull=room*(1-close);
  const tilt=pitch-.21*(1-close);
  heading.copy(forward).multiplyScalar(Math.cos(tilt));heading.y=Math.sin(tilt);
  const fov=61+13*close;
  if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
  walker.root.position.copy(feet).multiplyScalar(unit);
  walker.root.rotation.y=Math.PI-yaw;
  // Look out from the face instead of the centre of the neck stud.
  // On steps keep the eyes above the shoulders while the follow camera eases.
  eye.y+=close*(Math.max(0,feet.y-eyeBase)+.055*Math.abs(stride));
  const face=(.5+.23*smooth(-pitch,.1,1.15)+duck*.14)*close;
  walker.pose(stride,!grounded||flying,close,pitch,camera.aspect,pull,face+pull*back.dot(forward),duck,hand);
  camera.position.copy(eye).addScaledVector(back,pull).addScaledVector(forward,face).multiplyScalar(unit);
  camera.lookAt(eye.copy(camera.position).add(heading));
  camera.updateMatrixWorld();
  if(showCollision)diagnostic.draw(feet,height,flying,close);
  render();dirty=viewProgress!==target;
  if(locked())assembly?.aimAt(aimPoint());
 }
 function resize(snap=false){
  camera.clearViewOffset();camera.near=.025*unit;
  camera.updateProjectionMatrix();project(0,snap);
 }
 function reset(){
  diagnostic?.clear();
  tight=false;viewProgress=first?1:0;
  feet.copy(home.spot);eyeBase=feet.y;yaw=home.yaw;pitch=0;boom=10;
  flying=false;grounded=true;vertical=stride=phase=0;
  lowered=false;duck=bend=hand=0;height=standing;
  release();refresh();resize(true);
 }
 function begin(point,input=point){
  if(!ready()){note('请等当前操作完成后再进入探索。');return}
  const sets=districts();
  street=surveyStreet(sets,unit,assembly);
  if(point){
   const hit=street.pick(point,canvas,camera);
   const spot=hit&&landing(hit,2);
   if(!spot){street=null;note('这里没有足够的站立空间，请点选附近的平面。',0);return}
   const look=camera.getWorldDirection(V());
   home={spot,yaw:Math.atan2(look.x,-look.z)};
  }else home=defaultStart(sets);
  if(!home){street=null;setPick(true);return}
  active=true;setPick(false);
  assembly?.setExploring(true);
  saved={eye:camera.position.clone(),q:camera.quaternion.clone(),target:controls.target.clone(),
   enabled:controls.enabled,near:camera.near,fov:camera.fov,view:camera.view&&{...camera.view}};
  controls.enabled=false;
  if(!walker)walker=makeWalker(unit,skin);
  scene.add(walker.root);
  canvas.focus({preventScroll:true});
  const touch=input?.pointerType==='touch'||(!input?.pointerType&&matchMedia('(pointer:coarse)').matches);
  if(!touch)lock();
  first=false;reset();
  if(touch)note('左侧摇杆移动，拖动画面转向。',3000);
  last=performance.now();raf=requestAnimationFrame(frame);
 }
 function exit(){
  if(!active)return;
  cancelAnimationFrame(raf);raf=0;release();unlock();note('');
  if(showCollision)toggleCollision();
  active=false;street=null;walker.root.removeFromParent();
  delete document.body.dataset.exploring;delete document.body.dataset.travel;
  assembly?.setExploring(false);
  controls.enabled=saved.enabled;controls.target.copy(saved.target);
  camera.position.copy(saved.eye);camera.quaternion.copy(saved.q);
  camera.fov=saved.fov;camera.near=saved.near;camera.view=saved.view;
  camera.updateProjectionMatrix();
  if(assembly)assembly.resize();else render();
  onExit?.();
 }
 function switchView(){
  first=!first;refresh();
 }
 function toggleFly(){
  if(flying&&!clear(feet.x,feet.y,feet.z,standing,'无法落地')){
   note('这里空间不足，请先飞到空旷处。');return;
  }
  if(flying&&!street.onBoard(feet.x,feet.z)){
   note('请先飞回底板上方再降落。');return;
  }
  flying=!flying;vertical=0;grounded=false;lowered=false;
  refresh();note(flying?'飞行中 · 空格上升，C 下降':'已切换为步行',1400);
 }
 function toggleCrouch(){
  if(flying)return;
  if(lowered&&!clear(feet.x,feet.y,feet.z,standing,'站立空间不足')){
   note('上方空间不足，移到开阔处再站起。');return;
  }
  lowered=!lowered;refresh();
 }
 function animatePlayer(dt){
  if(bend!==Number(lowered)){
   if(!lowered&&!flying&&!clear(feet.x,feet.y,feet.z,standing)){
    lowered=true;refresh();
   }
   bend=clamp(bend+(lowered?1:-1)*dt/.29,0,1);
   duck=T.MathUtils.smoothstep(bend,0,1);
   height=standing-Math.max(0,1.4*(1-Math.cos(1.53*duck))-.4375*Math.sin(1.53*duck)+2.8*(1-Math.cos(.3*duck)));
   dirty=true;
  }
  if(hand>0&&(pressId===null||hand<.30)){
   hand+=Math.min(dt,.075);
   if(pressId!==null)hand=Math.min(hand,.30);
   if(hand>=.59)hand=0;
   dirty=true;
  }
 }
 function jump(){
  if(!flying&&grounded){grounded=false;vertical=12.8;dirty=true}
 }
 function advance(dx,dz,trace=false){
  const x=feet.x+dx,z=feet.z+dz,y=feet.y;
  if(!street.onBoard(x,z))return trace?reject(null,'底板边界'):false;
  let next=y;
  for(const b of street.nearby(x,z,radius)){
   if(b.max.y<=y+.025||b.min.y>=y+height-.01)continue;
   if(grounded&&b.max.y<=y+step&&supports(b,x,z))next=Math.max(next,b.max.y);
   else if(street.touches(b,x,z,radius,y+.025,y+height-.01)){
    return trace?reject(b,b.min.y>y+step?'上方受阻':'前方受阻'):false;
   }
  }
  if(next>y&&!clear(x,next,z,height,trace?'跨步后空间不足':''))return false;
  feet.set(x,next,z);return true;
 }
 function stepWalk(dx,dz,dt){
  if((dx||dz)&&!advance(dx,dz,showCollision)){
   // Preserve the tangential component against vertical and diagonal walls.
   const alongX=dx&&advance(dx,0);
   const alongZ=dz&&advance(0,dz);
   if(!alongX&&!alongZ){
    const a=(dx+dz)/2,b=(dx-dz)/2;
    if(Math.abs(a)>Math.abs(b)){
     if(!advance(a,a)&&b)advance(b,-b);
    }else if(b&&!advance(b,-b)&&a)advance(a,a);
   }
  }
  const y=feet.y;
  vertical-=gravity*dt;
  let next=y+vertical*dt;
  grounded=false;
  if(vertical>0){
   for(const b of street.nearby(feet.x,feet.z,radius)){
    if(b.min.y>=y+height-.01&&b.min.y<next+height&&street.touches(b,feet.x,feet.z,radius,y+height-.01,next+height)){
     if(showCollision)reject(b,'跳跃碰头');
     next=Math.max(y,b.min.y-height);vertical=0;
    }
   }
  }else{
   const floor=floorAt(feet.x,feet.z,next,y+.025);
   if(Number.isFinite(floor)){next=floor;grounded=true;vertical=0}
  }
  feet.y=next;
  if(feet.y<street.bounds.min.y-2)reset();
 }
 function simulate(dt){
  animatePlayer(dt);
  const held=code=>keys.has(code)?1:0;
  const forward=held('KeyW')-held('KeyS')-stick.y,side=held('KeyD')-held('KeyA')+stick.x;
  const lift=flying?held('Space')-held('KeyC'):0;
  const turnX=held('ArrowRight')-held('ArrowLeft'),turnY=held('ArrowUp')-held('ArrowDown');
  if(turnX||turnY){yaw+=turnX*dt*1.95;pitch=clamp(pitch+turnY*dt*1.5,-1.35,1.35);dirty=true}
  const speed=(flying?11:6.5*(1-.54*duck))*(held('ShiftLeft')||held('ShiftRight')?2:1);
  const dist=speed*dt/Math.max(1,Math.hypot(forward,side,lift));
  const dx=(Math.sin(yaw)*forward+Math.cos(yaw)*side)*dist;
  const dz=(-Math.cos(yaw)*forward+Math.sin(yaw)*side)*dist;
  const {x,y,z}=feet;
  if(flying){
   const {min,max}=street.bounds;
   feet.set(clamp(x+dx,min.x-14,max.x+14),clamp(y+lift*dist,.22,max.y+12),clamp(z+dz,min.z-14,max.z+14));
  }else if(dx||dz||!grounded||dirty){
   // Substeps keep a low frame rate from tunnelling through thin walls.
   const n=Math.max(1,Math.ceil(dt*100));
   for(let i=0;i<n;i++)stepWalk(dx/n,dz/n,dt/n);
  }
  const travel=Math.hypot(x-feet.x,z-feet.z);
  const old=stride;
  phase+=travel*2.35;
  stride=!grounded?(flying?0:.32):travel>.001?Math.sin(phase)*.52:0;
  if(travel||old!==stride||y!==feet.y){
   if(travel&&assembly&&!locked()&&canvas.style.cursor&&canvas.style.cursor!=='grabbing')assembly.clearHighlight();
   dirty=true;
  }
 }
 function frame(now){
  if(!active)return;
  const dt=clamp((now-last)/1000,0,.14);last=now;
  if(street.sync())dirty=true;
  simulate(dt);
  // Ease the eye over risers. Keep jumps, falls and flying in step with the body.
  if(eyeBase!==feet.y){
   const gap=feet.y-eyeBase;
   eyeBase=!grounded||Math.abs(gap)<.01?feet.y:feet.y-clamp(gap,-.8,.8)*Math.exp(-16*dt);
   dirty=true;
  }
  if(dirty)project(dt);
  raf=requestAnimationFrame(frame);
 }
 function release(){
  keys.clear();stick.set(0,0);pad.firstElementChild.style.transform='';
  pressId=null;
  if(turn&&canvas.hasPointerCapture(turn.id))canvas.releasePointerCapture(turn.id);
  stickId=null;turn=null;canvas.style.cursor='';
  if(active)assembly?.endGesture();
 }
 function action(fn){
  return e=>{fn(e);canvas.focus({preventScroll:true})};
 }
 enter.onclick=action(e=>begin(null,e));
 pick.onclick=action(()=>{if(picking||ready())setPick(!picking);else note('请先完成当前操作。')});
 view.onclick=action(switchView);fly.onclick=action(toggleFly);
 crouch.onclick=action(toggleCrouch);
 $('#explore-home').onclick=action(reset);
 $('#explore-exit').onclick=action(exit);
 window.addEventListener('blur',suspend);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()});
 window.addEventListener('pointerdown',e=>{
  if(picking&&e.target!==canvas&&!pick.contains(e.target))setPick(false);
  // The pointer can reappear over the toolbar. Accept the next middle
  // click there too, and suppress the browser's middle-button autoscroll.
  if(!active||e.button!==1)return;
  block(e);
  assembly?.endGesture();
  if(locked()||look==='pending')unlock();else lock();
 },true);
 for(const type of ['mousedown','mouseup','auxclick','pointerup']){
  window.addEventListener(type,e=>{if(active&&e.button===1)block(e)},true);
 }
 window.addEventListener('mousemove',e=>{
  if(!locked())return;
  block(e);
  const batch=mouseBatch;mouseBatch=null;
  if(look!=='locked'||assembly?.dragging)return;
  // Inspect the individual samples of a fast sweep when available. Consume
  // motion only here, never twice via both pointermove and mousemove.
  if(batch&&batch.timeStamp===e.timeStamp){
   for(const sample of batch.samples)mouseLook(sample);
  }else mouseLook(e);
 },true);
 window.addEventListener('keydown',e=>{
  if((!active&&!picking)||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.code==='Escape'){
   e.preventDefault();e.stopImmediatePropagation();
   if(picking)setPick(false);else exit();
   return;
  }
  if(!active)return;
  if(!['KeyW','KeyA','KeyS','KeyD','KeyC','KeyV','KeyF','KeyR','KeyB','Space','ShiftLeft','ShiftRight',
   'ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Delete'].includes(e.code))return;
  e.preventDefault();e.stopImmediatePropagation();keys.add(e.code);
  if(e.repeat)return;
  if(e.code==='KeyV')switchView();
  if(e.code==='KeyC')toggleCrouch();
  if(e.code==='KeyF')toggleFly();
  if(e.code==='KeyR')reset();
  if(e.code==='KeyB')toggleCollision();
  if(e.code==='Space')jump();
 },true);
 window.addEventListener('keyup',e=>keys.delete(e.code),true);
 // Capture exploration input before the assembly or builder can start a drag.
 const block=e=>{e.preventDefault();e.stopImmediatePropagation()};
 function onCanvas(type,handler){
  window.addEventListener(type,e=>{if(e.target===canvas&&(active||picking))handler(e)},{capture:true,passive:false});
 }
 onCanvas('pointerdown',e=>{
  if(picking){
   if(e.button===0){block(e);startPointer=e.pointerId;canvas.setPointerCapture(e.pointerId)}
   return;
  }
  if(e.button===0&&e.pointerType!=='touch'){
   pressId=e.pointerId;hand=.001;dirty=true;
  }
  if(locked()){
   block(e);
   dragOffset.set(0,0);
   if(e.button===0)assembly?.pointerDown(aimEvent(e));
   return;
  }
  if(e.button===0&&e.pointerType!=='touch')return;
  if(e.pointerType!=='touch'&&(look!=='denied'||e.button!==2)){block(e);return}
  if(turn){block(e);return}
  block(e);assembly?.clearHighlight();
  turn={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,touch:e.pointerType==='touch'};
  canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';
 });
 onCanvas('pointermove',e=>{
  if(picking){if(!e.buttons||startPointer===e.pointerId)block(e);return}
  if(locked()){
   e.stopImmediatePropagation();
   if(assembly?.dragging){
    dragOffset.x+=e.movementX;dragOffset.y+=e.movementY;
    assembly.pointerMove(aimEvent(e));
   }else if(e.pointerType==='mouse'){
    const samples=e.getCoalescedEvents?.();
    mouseBatch=samples?.length>1?{timeStamp:e.timeStamp,samples}:null;
   }
   return;
  }
  if(!turn||turn.id!==e.pointerId)return;
  block(e);
  const dx=e.clientX-turn.x,dy=e.clientY-turn.y;
  if(!turn.moved&&Math.hypot(dx,dy)<3)return;
  turn.moved=true;turn.x=e.clientX;turn.y=e.clientY;
  const scale=3.1/Math.max(360,Math.min(canvas.clientHeight,canvas.clientWidth));
  rotateView(dx,dy,scale);
 });
 function endTurn(e){
  if(picking&&startPointer===e.pointerId){
   block(e);startPointer=null;
   if(e.type==='pointerup')begin(e);
   return;
  }
  if(locked()){
   block(e);
   if(e.type==='pointercancel')assembly?.endGesture();
   else if(e.button===0)assembly?.pointerUp(aimEvent(e));
   dragOffset.set(0,0);
   assembly?.aimAt(aimPoint());
   return;
  }
  if(!turn||turn.id!==e.pointerId)return;
  const tap=turn.touch&&!turn.moved&&e.type==='pointerup';
  block(e);turn=null;canvas.style.cursor='';
  if(tap){hand=.001;dirty=true;assembly?.tap(e)}
 }
 // Release even when the free cursor has left the canvas during a hold.
 for(const type of ['pointerup','pointercancel'])window.addEventListener(type,e=>{
  if(e.pointerId===pressId){pressId=null;dirty=true}
 },true);
 onCanvas('pointerup',endTurn);onCanvas('pointercancel',endTurn);
 onCanvas('contextmenu',e=>{if(active)block(e)});
 onCanvas('mousedown',e=>{if(picking||turn||locked())block(e)});
 onCanvas('mouseup',e=>{if(locked())block(e)});
 onCanvas('wheel',e=>{
  if(!active||(e.buttons&1))return;
  block(e);
  if(!first){boom=clamp(boom+Math.sign(e.deltaY),7,17);dirty=true}
 });
 onCanvas('dblclick',e=>{
  block(e);
  if(!active||e.button!==0)return;
  exit();if(!document.body.hasAttribute('data-home'))panorama();
 });
 function dragStick(e){
  if(e.pointerId!==stickId)return;
  const r=pad.getBoundingClientRect();
  stick.set((e.clientX-r.left-r.width/2)/31,(e.clientY-r.top-r.height/2)/31).clampLength(0,1);
  pad.firstElementChild.style.transform='translate('+stick.x*31+'px,'+stick.y*31+'px)';
 }
 pad.onpointerdown=e=>{stickId=e.pointerId;pad.setPointerCapture(e.pointerId);dragStick(e)};
 pad.onpointermove=dragStick;
 pad.onlostpointercapture=()=>{stickId=null;stick.set(0,0);pad.firstElementChild.style.transform=''};
 for(const [button,code] of [[up,'Space'],[down,'KeyC']]){
  button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);keys.add(code);if(button===up)jump()};
  button.onlostpointercapture=()=>keys.delete(code);
 }
 return {get active(){return active},get picking(){return picking},resize,
  start:e=>begin(null,e),stop(){if(picking)setPick(false);exit()}};
}
