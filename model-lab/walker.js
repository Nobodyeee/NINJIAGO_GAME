// Everything below the viewer boundary is measured in studs. Keep the original
// limb origins from the imported figure, independently of the street geometry.
const touchScreen=matchMedia('(pointer:coarse)').matches;
const skinKey='ninjago.skin';
function chosenSkin(){
 let id;
 try{id=parent.ninjagoSkin}catch{}
 try{id??=localStorage.getItem(skinKey)}catch{}
 return id||'default';
}
function chooseSkin(id){
 try{parent.ninjagoSkin=id}catch{}
 try{localStorage.setItem(skinKey,id)}catch{}
}
// All six play views reuse the one figure archive already in the gallery.
async function readModel(code){
 const tag=document.getElementById('data');
 let buffer;
 if(tag?.textContent){
  // Standalone exports carry their own gzipped GLB.
  const raw=atob(tag.textContent),bytes=new Uint8Array(raw.length);
  tag.remove();
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  buffer=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 }else buffer=await parent.districtModel(code,Uint8Array);
 return (await new GLTFLoader().parseAsync(buffer,'')).scene;
}
async function loadPlayerSkin(){
 const id=chosenSkin();
 if(id==='default'||parent===window)return null;
 try{
  if(!parent.districtModel)return null;
  const figures=await readModel('figures');
  const actor=figures.children.find(g=>g.children[0]?.userData.figure===id);
  return actor?.removeFromParent()||null;
 }catch(error){console.warn('未能读取皮肤，使用默认人仔',error);return null}
}
// The source collection mixes pre-posed, short, seated and fused limbs. Use
// the same articulated joints for each outfit, with its own left/right colours.
function outfit(actor){
 const parts=actor.children,id=parts[0].userData.figure;
 const find=re=>parts.find(o=>re.test(o.userData.part));
 const hips=find(/^(bl_)?(73200|3815|41879|970c|21019)/),torso=find(/^(bl_)?973/);
 const origin=hips.position.clone().add(V(0,-2*.32,0));
 const offset=m=>m.position.clone().sub(origin).divideScalar(.32);
 const face=parts.find(o=>/^(bl_)?3626/.test(o.userData.part)&&Math.abs(offset(o).x)<.3);
 const colors={973:torso,3818:find(/^3818/)||torso,3819:find(/^3819/)||torso,
  '3815b':hips,'3816c':find(/^3816/)||hips,'3817c':find(/^3817/)||hips};
 const hands=parts.filter(o=>o.userData.part==='3820').sort((a,b)=>a.position.y-b.position.y);
 const color=(part,x)=>{
  const piece=part==='3820'?hands.find(o=>(o.position.x<origin.x)===(x<0))||face:colors[part];
  return piece.material.color.getHex();
 };
 // Headgear, shoulder armour and back fittings are centred on the torso.
 // Exclude loose tools, props, display bases and the spare mask in 70657-02.
 const wear=parts.filter(m=>{
  const p=offset(m);
  if(/^(bl_)?973/.test(m.userData.part))return false;
  if(p.y>2.2&&Math.abs(p.x)<.2&&Math.abs(p.z)<.3)return true;
  return (id==='70620-06'||id==='70657-13')&&Math.abs(p.x)<.1&&Math.abs(p.z+1.05)<.05;
 });
 return {id,offset,color,wear,eyes:offset(face).y-.57};
}
const limbData=@PLAYER_DATA@,limbGeometry=new Map();
function makeWalker(unit,actor=null,preview=false){
 const skin=actor&&outfit(actor);
 const root=new T.Group(),body=new T.Group(),head=new T.Group(),arms=[],legs=[];
 root.userData.skin=skin?.id||'default';
 root.name='street-walker';root.scale.setScalar(unit);root.add(body);
 head.name='walker-head';body.add(head);
 const paint=new Map(),headPaint=new Map(),armPaint=new Map();
 function material(color,palette=paint){
  if(!palette.has(color))palette.set(color,new T.MeshStandardMaterial({color,roughness:.54,flatShading:true,side:T.DoubleSide}));
  return palette.get(color);
 }
 function fade(palette,alpha){
  for(const m of palette.values()){
   if(m.opacity===alpha)continue;
   m.visible=alpha>0;
   m.opacity=alpha;
   if(m.transparent!==(alpha<1)){m.transparent=alpha<1;m.needsUpdate=true}
  }
 }
 const colors={973:0xd04b21,3818:0xe86322,3819:0xe86322,3820:0xffc225,
  '3815b':0x13293b,'3816c':0x204562,'3817c':0x204562,'3626c':0xffc225,20597:0x39231e};
 for(const piece of limbData){
  const [part,pivot,vertices,indices]=piece;
  const isHead=part==='3626c'||part==='20597';
  if(isHead&&skin)continue;
  if(!limbGeometry.has(piece)){
   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
   geo.setIndex(indices);geo.computeVertexNormals();limbGeometry.set(piece,geo);
  }
  const geo=limbGeometry.get(piece);
  const isArm=part==='3818'||part==='3819'||part==='3820';
  const mesh=new T.Mesh(geo,material(skin?skin.color(part,pivot[0]):colors[part],isHead?headPaint:isArm?armPaint:paint));
  mesh.name=part;
  let joint=isHead?head:body;
  if(part==='3818'||part==='3819'||part==='3816c'||part==='3817c'){
   joint=new T.Group();joint.position.fromArray(pivot);body.add(joint);
   if(part.endsWith('c'))legs[part==='3816c'?0:1]=joint;
   else arms[pivot[0]<0?0:1]=joint;
  }else if(part==='3820')joint=arms[pivot[0]<0?0:1];
  mesh.position.copy(joint.position).negate();
  joint.add(mesh);
 }
 // Small pack and a two-colour clasp keep the back readable at street scale.
 function patch(w,h,d,x,y,z,color){
  const p=new T.Mesh(new T.BoxGeometry(w,h,d),material(color,headPaint));
  p.position.set(x,y,z);head.add(p);
 }
 const extraArms=[];
 if(skin){
  for(const source of skin.wear){
   const geo=source.geometry;
   if(!geo.attributes.normal)geo.computeVertexNormals();
   const mesh=new T.Mesh(geo,material(source.material.color.getHex(),headPaint));
   mesh.name=source.userData.part;mesh.position.copy(skin.offset(source));
   mesh.quaternion.copy(source.quaternion);mesh.scale.copy(source.scale).divideScalar(.32);head.add(mesh);
  }
  if(skin.id==='70657-01')for(const arm of arms){
   const extra=arm.clone();extra.position.y+=1.24;
   extra.traverse(m=>{if(m.isMesh)m.material=material(m.material.color.getHex(),headPaint)});
   extraArms.push(extra);head.add(extra);
  }
 }else{
  patch(1.24,1.16,.44,0,2.83,-.71,0x134b4a);
  patch(1.29,.43,.52,0,3.17,-.73,0x17716a);
  patch(.25,.36,.07,0,2.99,-1,0xfabd49);
 }
 for(const x of [-.22,.22]){
  const eye=new T.Mesh(new T.SphereGeometry(.061,10,7),material(0x291c18,headPaint));
  eye.position.set(x,skin?.eyes??4.23,.605);head.add(eye);
 }
 // Reuse the street's cached map for all moving limbs; the footprint follows the feet.
 root.traverse(o=>{if(o.isMesh)o.receiveShadow=true});
 if(preview){for(const arm of [...arms,...extraArms])arm.rotation.x=.48;return {root}}
 const shade=document.createElement('canvas');shade.width=shade.height=64;
 const ctx=shade.getContext('2d'),gradient=ctx.createRadialGradient(32,32,0,32,32,32);
 gradient.addColorStop(0,'#0f1b1fe0');gradient.addColorStop(.54,'#0f1b1f8a');gradient.addColorStop(1,'#0f1b1f00');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
 const shadow=new T.Mesh(new T.PlaneGeometry(3.5,2.6),new T.MeshBasicMaterial({
  map:new T.CanvasTexture(shade),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
 shadow.rotation.x=-Math.PI/2;shadow.position.y=.022;root.add(shadow);
 return {root,pose(stride,air,close,pitch,aspect,distance,faceOffset,duck,hand){
  // The eyes and hair must clear the lens before it passes through the head.
  // The hands use their own materials so they stay visible.
  const smooth=T.MathUtils.smoothstep;
  const headAlpha=smooth(distance,2.2,4.7);
  head.visible=headAlpha>0;
  fade(headPaint,headAlpha);
  // The collar has a stud which reaches eye height. Restore the chest
  // only once the camera has cleared its front edge. Arms stay in motion.
  fade(paint,Math.max(smooth(distance,1.55,3.8),smooth(faceOffset,.32,.5)));
  fade(armPaint,Math.max(smooth(distance,1.3,2.8),1-smooth(distance,.05,.85)));
  // Keep both legs rigid and hinge at the original hip pins. Move the
  // waist back under the leaning torso while the legs fold forwards.
  const lean=.3*duck,fold=1.53*duck,swing=stride*(1-.82*duck);
  legs[0].rotation.x=-fold-lean+swing;legs[1].rotation.x=-fold-lean-swing;
  body.rotation.x=lean;
  body.position.set(0,1.4*(Math.cos(fold)-Math.cos(lean))+.4375*Math.sin(fold)+.12*Math.abs(swing),
   -1.4*Math.sin(lean)-.65*duck);
  // Raise the same hinged arms into the lower field of view. Lower them
  // again when looking down to leave the torso and the walking legs clear.
  const down=smooth(-pitch,.08,1.2);
  const lift=close*(1-down);
  const narrow=1-smooth(aspect,.55,1.3);
  const angle=T.MathUtils.lerp(air?-.4:.48,(air?-.55:-.398)+down-.1*narrow*(1-down),close);
  for(let i=0;i<2;i++){
   const side=i===0?1:-1;
   arms[i].rotation.set(angle-lean-side*swing*(.85-.51*lift)-duck*.21*(1-close),
    side*lift*T.MathUtils.clamp(.76-.35*aspect,-.06,.58),0,'YXZ');
  }
  if(hand>0){
   // The right arm is on negative local X. Lift, tap, lift off, relax.
   const arm=arms[0].rotation;
   const weight=smooth(hand,0,.14)*(1-smooth(hand,.42,.59));
   const press=smooth(hand,.14,.30)*(1-smooth(hand,.30,.42));
   arm.x=T.MathUtils.lerp(arm.x,T.MathUtils.lerp(-1.24+.22*close,-.10-.41*close,press)-lean,weight);
   arm.y=T.MathUtils.lerp(arm.y,.35+.29*close+.12*narrow,weight);
  }
  extraArms.forEach((arm,i)=>arm.rotation.copy(arms[i].rotation));
  shadow.visible=!air;
 }};
}
