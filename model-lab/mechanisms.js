// This module is packaged only in sets that are being authored.
function installMechanismEditor({model,camera,parts,owner,unit,panel,render,controls,focusPieces,visibility,resize,
 updatePanel,clearHighlight,updateCable,ready,set,title:setTitle,initialGroups=[]},player){
 const {byPart,setGroups,play,reset,highlightAction,clearActionHighlight,
  directionOf,poseOrder,amount,appendMotion,pose,restToWorldFor,shade}=player;
 const el=id=>document.getElementById('edit-'+id);
 const storageKey='docks.'+set+'.action-groups.v3';
 const format={set,version:3,space:'assembled-studs',parts:parts.size};
 function superseded(group){
  const a=group.actions[0];
  if(set==='70657')return group.name==='饮料机'&&a.refs.includes(0)&&group.actions.some(d=>d.refs.includes(124));
  if(set==='71799')return /^B09 歌厅入口[左右]扇$/.test(group.name)&&group.actions.length===1;
  if(set==='71741'&&a.refs.length===1&&group.actions.length===1){
   const base=initialGroups.find(g=>g.name===group.name)?.actions[0];
   return base?.refs.length===2&&base.refs[0]===a.refs[0]&&Math.abs(a.angleDeg)===90;
  }
  return false;
 }
 const title=panel.querySelector('summary b'),count=$('#dock-count');
 const maxPolar=controls.maxPolarAngle;
 const stage=$('#mech-editor'),library=el('library'),result=$('#mech-result');
 const pressed=(button,value)=>button.setAttribute('aria-pressed',String(value));
 const tell=(node,message,warn=false)=>{node.textContent=message;node.classList.toggle('warn',warn)};
 const hint=(msg,warn=false)=>tell(el('help'),msg,warn);
 const toArray=p=>p.toArray().map(x=>+x.toFixed(7));
 let active=false,saved=initialGroups,tracking=null,mode='select',only=false;
 let edited=-1,groupDraft,draft,currentActionIndex=-1,baseline='',history=[],hidden=new Set(),preview=0,previewFrame=0;
 const boxEl=$('#mech-box');
 let boxTimer=0,boxGesture=null,boxActive=false;
 function rebuild(){
  const groups=setGroups(saved);
  const menu=$('#mech-list');
  menu.replaceChildren();
  el('backup').hidden=!saved.length;
  library.replaceChildren(new Option('＋ 新建动作组','-1'));
  for(const group of player.menuPrograms){
   const button=group.button=document.createElement('button');
   button.textContent=group.program.menuLabel;
   button.title=group.name;
   button.onpointerenter=()=>highlightAction(group);
   button.onpointerleave=()=>clearActionHighlight();
   button.onclick=()=>play(group);
   menu.append(button);
  }
  for(const group of groups){
   const {index}=group;
   const button=group.button=document.createElement('button');
   const once=group.playbackMode==='once';
   button.textContent=group.name+(group.draggable?' ↔':once?' ▶':group.actions.some(a=>a.type==='spin')?' ↻':'');
   button.title=group.name+' · '+group.actions.length+' 个动作'+(group.draggable?' · 按住绑定零件拖动':once?' · 每次单击从头正放':'');
   button.onpointerenter=()=>highlightAction(group);
   button.onpointerleave=()=>clearActionHighlight();
   button.onclick=()=>{
    if(group.tapToggleDrag)play(group);
    else if(group.draggable)tell(result,'按住绑定零件并拖动，松开鼠标后停止。');
    else play(group);
   };
   menu.append(button);
   library.add(new Option(group.name+' · '+group.actions.length+' 个动作',String(index)));
  }
 }
 function blank(){
  return {label:'',refs:[],pivot:null,b:null,direction:'y',type:'toggle',transform:'rotate',angleDeg:90,distance:4,minValue:-360,maxValue:360,unbounded:false,step:1,delayMs:0,coupling:null};
 }
 function blankGroup(){return {name:'',triggerMode:'part',playbackMode:'alternate',actions:[]}}
 function actionSnapshot(){
  const action={...structuredClone(draft),label:String(draft.label||'').trim(),minValue:Number(draft.minValue),maxValue:Number(draft.maxValue),unbounded:!!draft.unbounded,step:Math.max(1,Math.min(99,Number(draft.step)||1)),delayMs:Math.max(0,Math.min(60000,Number(draft.delayMs)||0))};
  if(!draft.coupling||draft.coupling.mode==='none')action.coupling=null;
  else action.coupling={mode:draft.coupling.mode,source:Number(draft.coupling.source),ratio:Number(draft.coupling.ratio||1),circumference:Number(draft.coupling.circumference||0)};
  action.axis=directionOf(action);if(action.direction!=='ab')action.b=null;return action;
 }
 function materializedGroup(){
  const group=structuredClone(groupDraft||blankGroup());
  if(currentActionIndex>=0)group.actions[currentActionIndex]=actionSnapshot();
  else if(draft?.refs?.length)group.actions.push(actionSnapshot());
  return group;
 }
 function dirty(){return JSON.stringify(materializedGroup())!==baseline}
 function packageData(withDraft){
  return {...format,groups:saved,...(withDraft?{draft:{group:materializedGroup(),editing:saved[edited]?.name??null}}:{})};
 }
 const vector=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<=500);
 function parseAction(d,partial=false){
  const require=(good,text)=>{if(!good)throw Error(text)};
  const label=String(d?.label??'');
  require(Array.isArray(d.refs)&&(partial||d.refs.length)&&d.refs.every(k=>parts.has(k))&&new Set(d.refs).size===d.refs.length,'零件编号无效或重复。');
  require(['toggle','spin','continuous'].includes(d.type),'动作类型无效。');
  const transform=d.transform||'rotate';
  require(['rotate','translate'].includes(transform),'变换类型无效。');
  const unbounded=d.type==='continuous'&&transform==='rotate'&&d.unbounded===true;
  require(!d.unbounded||d.type==='continuous'&&transform==='rotate','不限角度只适用于旋转类无极调节。');
  let coupling=null;
  if(d.coupling&&d.coupling.mode&&d.coupling.mode!=='none'){
   coupling={mode:String(d.coupling.mode),source:Number(d.coupling.source),ratio:Number(d.coupling.ratio||1),circumference:Number(d.coupling.circumference||0)};
   require(d.type==='continuous','配合动作只适用于无极调节。');
   require(['sync-rotate','rotate-translate'].includes(coupling.mode),'配合方式无效。');
   require(Number.isInteger(coupling.source)&&coupling.source>=0,'配合主动动作无效。');
   if(coupling.mode==='sync-rotate'){
    require(transform==='rotate','同步旋转的从动动作必须是旋转。');
    require(Number.isFinite(coupling.ratio)&&coupling.ratio!==0&&Math.abs(coupling.ratio)<=100,'减速比必须在 −100 到 100 之间且不能为 0。');
   }else{
    require(transform==='translate','旋转转直线的从动动作必须是平移。');
    require(Number.isFinite(coupling.circumference)&&coupling.circumference!==0&&Math.abs(coupling.circumference)<=1000,'圆周必须在 −1000 到 1000 格之间且不能为 0。');
   }
  }
  if(d.type==='continuous'){
   if(!unbounded){
    require(Number.isFinite(d.minValue)&&Number.isFinite(d.maxValue)&&d.minValue<d.maxValue&&d.minValue<=0&&d.maxValue>=0,'无极调节范围无效，范围必须包含 0。');
    const limit=transform==='translate'?100:360;
    require(Math.abs(d.minValue)<=limit&&Math.abs(d.maxValue)<=limit,'无极调节范围超出限制。');
   }
  }
  require(transform==='translate'?(Number.isFinite(d.distance)&&Math.abs(d.distance)<=100):(Number.isFinite(d.angleDeg)&&Math.abs(d.angleDeg)<=360&&(partial||d.angleDeg!==0)),'动作距离或角度无效。');
  require((partial&&d.pivot===null)||vector(d.pivot),'轴心坐标无效。');
  require((d.b===null||vector(d.b))&&['x','y','z','ab'].includes(d.direction),'转轴方向无效。');
  require(label.length<=36,'动作名称过长。');
  const out={label:label.trim(),refs:d.refs,pivot:d.pivot,b:d.b,direction:d.direction,type:d.type,
   transform,angleDeg:Number(d.angleDeg||0),distance:Number(d.distance||0),
   minValue:Number.isFinite(d.minValue)?Number(d.minValue):(transform==='translate'?-100:-360),
   maxValue:Number.isFinite(d.maxValue)?Number(d.maxValue):(transform==='translate'?100:360),
   unbounded,coupling,
   step:Math.max(1,Math.min(99,Number(d.step)||1)),delayMs:Math.max(0,Math.min(60000,Number(d.delayMs)||0))};
  if(!partial){
   const axis=directionOf(out);
   require(axis&&vector(d.axis)&&V(...axis).distanceTo(V(...d.axis))<.00001,'请检查转轴方向及 A、B 两点。');
   out.axis=axis;
  }
  return out;
 }
 function validateCouplingLinks(list,require){
  for(const [index,action] of list.entries()){
   const coupling=action.coupling;
   if(!coupling)continue;
   require(coupling.source!==index&&list[coupling.source],'配合主动动作不存在或不能指向自身。');
   const source=list[coupling.source];
   require(source.type==='continuous'&&source.transform==='rotate','配合主动动作必须是旋转类无极调节。');
  }
 }
 // Validate the whole document before replacing any active bindings.
 function readFile(data){
  const require=(good,text)=>{if(!good)throw Error(text)};
   require(data?.set===format.set&&data?.space===format.space&&data?.version===format.version&&data?.parts===format.parts,'请选择 '+set+' '+setTitle+' 的 v3 动作组 JSON。');
  function parseGroup(d,partial=false){
   require(typeof d?.name==='string'&&d.name.length<=36&&(partial||d.name.trim()),'动作组名称无效。');
   const list=Array.isArray(d.actions)?d.actions:[];
   require(partial||list.length,'动作组至少需要一个动作。');
   const triggerMode=['part','both','button'].includes(d.triggerMode)?d.triggerMode:'part';
   const actions=list.map(a=>parseAction(a,partial));
   if(!partial)validateCouplingLinks(actions,require);
   const name=d.name.trim();
   const playbackMode=d.playbackMode??'alternate';
   require(['alternate','once'].includes(playbackMode),'动作组播放方式无效。');
   const initialOpen=d.initialOpen===true;
   const tapToggleOpenValue=Number.isFinite(d.tapToggleOpenValue)?Number(d.tapToggleOpenValue):undefined;
   const tapToggleClosedValue=Number.isFinite(d.tapToggleClosedValue)?Number(d.tapToggleClosedValue):undefined;
   return {name,triggerMode,playbackMode,initialOpen,tapToggleDrag:d.tapToggleDrag===true,
    ...(tapToggleOpenValue!==undefined?{tapToggleOpenValue}:{}),
    ...(tapToggleClosedValue!==undefined?{tapToggleClosedValue}:{}),actions};
  }
  const groups=Array.isArray(data.groups)?data.groups.map(d=>parseGroup(d,false)):[];
  const names=new Set();
  for(const group of groups){require(!names.has(group.name),'有同名动作组。');names.add(group.name)}
  let pending=null,index=-1;
  if(data.draft?.group){pending=parseGroup(data.draft.group,true);index=groups.findIndex(g=>g.name===data.draft.editing)}
  return {groups,pending,index};
 }
 function persist(){
  try{
   localStorage.setItem(storageKey,JSON.stringify(packageData(false)));
   return true;
  }catch{
   tell(el('storage'),'本页不能持久保存。离开前请导出 JSON。',true);
   return false;
  }
 }
 // Validate built-ins with the same parser as editor imports, even when a
 // browser has a newer local export. Keep the original exported values.
 readFile({...format,groups:initialGroups});
 try{
  const stored=localStorage.getItem(storageKey);
  if(stored){
   const data=JSON.parse(stored),local=readFile(data).groups.filter(g=>!superseded(g));
   const defaults=new Map(initialGroups.map(group=>[group.name,group]));
   const savedByName=new Map(local.map(group=>[group.name,group]));
   const rawByName=new Map((data.groups||[]).map(group=>[group.name,group]));
   saved=initialGroups.map(base=>{
    const localGroup=savedByName.get(base.name);
    if(!localGroup)return base;
    const merged={...base,...localGroup},raw=rawByName.get(base.name)||{};
    // Keep authored runtime defaults that predate the newer door gesture fields.
    for(const key of ['initialOpen','tapToggleDrag','tapToggleOpenValue','tapToggleClosedValue']){
     if(raw[key]===undefined){
      if(base[key]===undefined)delete merged[key];
      else merged[key]=base[key];
     }
    }
    return merged;
   });
   saved.push(...local.filter(group=>!defaults.has(group.name)));
  }
 }catch{tell(result,'无法读取本地机关。可在编辑器中导入 JSON。',true)}
 rebuild();

 // Resolve circular rims from the indexed mesh. Only accept a circle if
 // adjacent equal chords predict matching vertices all the way around it.
 const circles=new WeakMap();
 let lastSnapRadius=0;
 function findRims(geometry){
  if(circles.has(geometry))return circles.get(geometry);
  const index=geometry.index?.array,v=geometry.attributes.position;
  if(!index)return [];
  const points=Array.from({length:v.count},(_,i)=>V().fromBufferAttribute(v,i));
  const around=points.map(()=>new Set());
  for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){
   const a=index[i+k],b=index[i+(k+1)%3];around[a].add(b);around[b].add(a);
  }
  const key=p=>p.toArray().map(x=>Math.round(x*1000)).join(',');
  const coords=new Set(points.map(key)),rims=new Map();
  for(const [i,adj] of around.entries()){
   const p=points[i],neighbors=[...adj];
   for(let a=0;a<neighbors.length;a++)for(let b=0;b<a;b++){
    const u=points[neighbors[a]].clone().sub(p),w=points[neighbors[b]].clone().sub(p);
    const len=u.lengthSq();
    if(len<1e-8||Math.abs(len-w.lengthSq())>len*.01||u.dot(w)>-.69*len)continue;
    const halfway=u.clone().add(w);
    if(halfway.lengthSq()<.01*len)continue;
    const center=halfway.multiplyScalar(len/halfway.lengthSq()).add(p);
    const normal=u.cross(w).normalize(),radial=p.clone().sub(center),radius=radial.length();
    const id=key(center)+'/'+Math.round(radius*1000)+'/'+key(normal.clone().set(Math.abs(normal.x),Math.abs(normal.y),Math.abs(normal.z)));
    if(rims.has(id))continue;
    let matches=0;
    for(let k=0;k<8;k++){
     const test=radial.clone().applyAxisAngle(normal,k*Math.PI/4).add(center);
     if(coords.has(key(test)))matches++;
    }
    if(matches>=7)rims.set(id,{center,normal,radius});
   }
  }
  const list=[...rims.values()];circles.set(geometry,list);return list;
 }
 function snap(h){
  const p=h.part,method=el('snap').value;
  lastSnapRadius=0;
  if(method==='surface')return h.point.clone();
  if(method==='center')return p.localToWorld(p.geometry.boundingBox.getCenter(V()));
  const local=p.worldToLocal(h.point.clone());
  let target=null,score=Infinity;
  for(const ring of findRims(p.geometry)){
   const radial=local.clone().sub(ring.center),depth=radial.dot(ring.normal);
   const r=radial.addScaledVector(ring.normal,-depth).length();
   const distance=Math.hypot(depth,r-ring.radius);
   if(distance<score&&distance<=Math.max(unit*.22,ring.radius*1.02)){
    score=distance;target=ring.center;lastSnapRadius=ring.radius/unit;
   }
  }
  return target?p.localToWorld(target.clone()):null;
 }

 // Helpers are outside the model and never participate in hit testing.
 const guide=new T.Group();
 const ink=(color)=>new T.MeshBasicMaterial({color,depthTest:false,depthWrite:false,transparent:true});
 const shaft=new T.Mesh(new T.CylinderGeometry(1,1,1,10),ink(0x1165de));
 const arrow=new T.Mesh(new T.ConeGeometry(1,1,16),ink(0x1165de));
 function dot(color,letter){
  const tile=document.createElement('canvas');tile.width=tile.height=96;
  const ctx=tile.getContext('2d');
  ctx.beginPath();ctx.arc(48,48,43,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  ctx.strokeStyle='white';ctx.lineWidth=6;ctx.stroke();
  ctx.fillStyle='white';ctx.textAlign='center';ctx.font='bold 58px sans-serif';ctx.fillText(letter,48,69);
  const map=new T.CanvasTexture(tile);map.colorSpace=T.SRGBColorSpace;
  const marker=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,depthTest:false,sizeAttenuation:false}));
  marker.scale.setScalar(.016);marker.renderOrder=1002;return marker;
 }
 const markA=dot('#e95814','A'),markB=dot('#206de0','B'),target=dot('#008675','+');
 target.scale.setScalar(.011);target.renderOrder=1003;
 shaft.renderOrder=arrow.renderOrder=1001;
 guide.add(shaft,arrow,markA,markB,target);
 const selectedParts=()=>draft.refs.map(k=>parts.get(k));
 // The guide and the inverse used for picking must share the same frame.
 // Stored points stay in assembled coordinates, even when editing step 3.
 let previewBase=new Map();
 function restToWorld(){return restToWorldFor(draft.refs,previewBase)}
 function guides(){
  target.visible=false;
  const axis=directionOf(draft);
  markA.visible=!!draft.pivot;
  markB.visible=!!draft.b&&draft.direction==='ab';
  arrow.visible=shaft.visible=!!axis;
  const matrix=restToWorld();
  if(markA.visible)markA.position.set(...draft.pivot).multiplyScalar(unit).applyMatrix4(matrix);
  if(markB.visible)markB.position.set(...draft.b).multiplyScalar(unit).applyMatrix4(matrix);
  if(!axis)return;
  const v=V(...axis).transformDirection(matrix);
  const extent=new T.Box3();
  for(const p of selectedParts())extent.expandByObject(p);
  const size=extent.getSize(V()),margin=Math.max(.12,size.length()*.09);
  const scale=Math.min(.018,margin*.045);
  const mid=extent.getCenter(V()).sub(markA.position).dot(v);
  const half=(Math.abs(v.x)*size.x+Math.abs(v.y)*size.y+Math.abs(v.z)*size.z)/2;
  const above=Math.max(mid+half,markB.visible?markB.position.distanceTo(markA.position):0)+margin;
  const below=Math.max(half-mid,0)+margin;
  shaft.position.copy(markA.position).addScaledVector(v,(above-below)/2);shaft.scale.set(scale,above+below,scale);
  shaft.quaternion.setFromUnitVectors(V(0,1,0),v);
  arrow.quaternion.copy(shaft.quaternion);
  arrow.scale.set(scale*5,scale*12,scale*5);
  arrow.position.copy(markA.position).addScaledVector(v,above);
 }
 const chosen=p=>draft.refs.includes(Number(p.userData.ref));
 function blur(){
  if(tracking)shade(tracking,chosen(tracking)?'chosen':null);
  tracking=null;target.visible=false;
  clearActionHighlight();
  render();
 }
 const picking=()=>mode==='a'||mode==='b';
 function hover(h){
  if(!h){blur();return ''}
  const p=h.part,ref=Number(p.userData.ref);
  if(tracking!==p){
   if(tracking)shade(tracking,chosen(tracking)?'chosen':null);
   tracking=p;shade(p,'hot');
  }
  const bound=byPart.get(p)||[];
  let action=mode==='hide'?'隐藏':chosen(p)?'移除':bound.length?bound.map(x=>x.name).join(' / '):'加入';
  if(picking()){
   const point=snap(h);
   action=point?'取点 '+mode.toUpperCase():'未找到圆心';
   target.visible=!!point;if(point)target.position.copy(point);
  }
  render();
  return action+' · #'+ref+' / '+p.userData.part+' · '+(owner.get(p)?.name||'固定底座');
 }
 function applyVisibility(){
  visibility();
  for(const p of parts.values()){
   if(only)p.visible=chosen(p);
   if(hidden.has(p))p.visible=false;
  }
  updateCable?.();
 }
 function previewAt(angle){
  preview=angle;
  const frames=new Map(previewBase);
  appendMotion(frames,draft,angle);
  pose(frames);
  el('readout').textContent=(draft.transform==='translate'?+angle.toFixed(2)+'格':+angle.toFixed(1)+'°');
  el('slide').value=angle;
  guides();
  render();
 }
 function stopPreview(){
  cancelAnimationFrame(previewFrame);previewFrame=0;
  preview=0;
  el('try').removeAttribute('aria-busy');
 }
 function zero(){
  stopPreview();
  previewAt(0);
 }
 function preparePreview(){
  previewBase=new Map();
  if(draft.type!=='continuous'){
   const earlier=groupDraft.actions.filter((a,i)=>i!==currentActionIndex&&a.step<draft.step&&a.type!=='continuous');
   for(const a of poseOrder(earlier))appendMotion(previewBase,a,amount(a));
  }
  zero();
 }
 function trial(){
  if(!directionOf(draft)||!draft.refs.length||(draft.transform==='translate'?!draft.distance:!draft.angleDeg))return;
  const once=groupDraft.playbackMode==='once';
  if(once&&previewFrame)return;
  cancelAnimationFrame(previewFrame);
  if(once)previewAt(0);
  const target=draft.transform==='translate'?draft.distance:draft.angleDeg;
  const start=preview,end=start===target?0:target;
  const begin=performance.now();
  el('try').setAttribute('aria-busy','true');
  function tick(now){
   const f=Math.min(1,Math.max(0,(now-begin)/620));
   previewAt(f===1?end:start+(end-start)*f*f*(3-2*f));
   previewFrame=f<1?requestAnimationFrame(tick):0;
   if(!previewFrame)el('try').removeAttribute('aria-busy');
  }
  previewFrame=requestAnimationFrame(tick);
 }
 function invalidAction(){
  if(!draft.refs.length)return '点选要一起转动的零件。';
  if(!draft.pivot)return '点「取轴心 A」，再点模型上的铰链或转轴。';
  if(!directionOf(draft))return '请在轴线上另取一点 B，或选择 X、Y、Z。';
  if(draft.type==='continuous'){
   if(draft.unbounded&&draft.transform!=='rotate')return '不限角度只适用于旋转类无极调节。';
   if(draft.unbounded&&draft.transform==='rotate'){
    if(!String(draft.label||'').trim())return '请给当前动作取一个名称。';
    return '';
   }
   const limit=draft.transform==='translate'?100:360;
   if(!Number.isFinite(draft.minValue)||!Number.isFinite(draft.maxValue)||draft.minValue>=draft.maxValue||draft.minValue>0||draft.maxValue<0)return '无极调节范围必须包含 0，且最小值要小于最大值。';
   if(Math.abs(draft.minValue)>limit||Math.abs(draft.maxValue)>limit)return '无极调节范围超出限制。';
   const coupling=draft.coupling&&draft.coupling.mode&&draft.coupling.mode!=='none'?draft.coupling:null;
   if(coupling){
    if(!Number.isInteger(Number(coupling.source))||Number(coupling.source)<0)return '请选择配合的主动动作。';
    if(coupling.mode==='sync-rotate'){
     if(draft.transform!=='rotate')return '同步旋转的从动动作必须是旋转。';
     if(!Number.isFinite(Number(coupling.ratio))||Number(coupling.ratio)===0||Math.abs(Number(coupling.ratio))>100)return '减速比必须在 −100 到 100 之间且不能为 0。';
    }else if(coupling.mode==='rotate-translate'){
     if(draft.transform!=='translate')return '旋转转直线的从动动作必须是平移。';
     if(!Number.isFinite(Number(coupling.circumference))||Number(coupling.circumference)===0||Math.abs(Number(coupling.circumference))>1000)return '圆周必须在 −1000 到 1000 格之间且不能为 0。';
    }
   }
  }else if(draft.transform==='translate'){
   if(!Number.isFinite(draft.distance)||!draft.distance||Math.abs(draft.distance)>100)return '平移距离须在 −100 到 100 格之间，且不能为零。';
  }else if(!draft.angleDeg||Math.abs(draft.angleDeg)>360)return '角度须在 −360° 到 360° 之间，且不能为零。';
  if(!String(draft.label||'').trim())return '请给当前动作取一个名称。';
  return '';
 }
 function invalidGroup(){
  const group=materializedGroup();
  if(!group.name.trim())return '请给动作组取一个名称。';
  if(!group.actions.length)return '动作组至少需要一个动作。';
  if(group.triggerMode==='button'&&group.actions.some(a=>a.type==='continuous'))return '无级调节需要拖动零件，请允许零件触发。';
  if(group.actions.some(a=>a.type==='continuous')&&group.actions.some(a=>a.type!=='continuous'))return '无极旋转动作需要单独保存为一个动作组。';
  if(saved.some((a,i)=>i!==edited&&a.name===group.name))return '已有同名动作组，请换一个名称。';
  try{
   for(const action of group.actions)parseAction(action,false);
   validateCouplingLinks(group.actions,(good,text)=>{if(!good)throw Error(text)});
  }catch(e){return e.message}
  return '';
 }
 function renderActionList(){
  const list=el('action-list');list.replaceChildren();
  const group=materializedGroup();
  const ordered=group.actions.map((action,index)=>({action,index})).sort((a,b)=>a.action.step-b.action.step||a.index-b.index);
  for(const {action,index} of ordered){
   const row=document.createElement('div');row.className='action-row';
   const button=document.createElement('button');button.type='button';button.setAttribute('aria-pressed',String(index===currentActionIndex));
   const span=document.createElement('span');span.textContent=(action.label||'未命名动作')+' · 第'+action.step+'步';
   const couplingText=action.coupling?.mode==='sync-rotate'?' · 同步 ×'+action.coupling.ratio:action.coupling?.mode==='rotate-translate'?' · 圆周 '+action.coupling.circumference+'格':'';
   const small=document.createElement('small');small.textContent=(action.type==='continuous'?(action.unbounded?'任意角度':'范围 '+action.minValue+'–'+action.maxValue+(action.transform==='translate'?' 格':'°')):action.transform==='translate'?action.distance+' 格':action.angleDeg+'°')+couplingText;
   const remove=document.createElement('button');remove.type='button';remove.className='action-delete';remove.textContent='×';remove.title='删除这个动作';
   remove.onclick=e=>{e.stopPropagation();change(()=>{
    if(currentActionIndex>=0)groupDraft.actions[currentActionIndex]=actionSnapshot();
    groupDraft.actions.splice(index,1);
   for(const action of groupDraft.actions){
    if(!action.coupling)continue;
    if(Number(action.coupling.source)===index)action.coupling=null;
    else if(Number(action.coupling.source)>index)action.coupling.source=Number(action.coupling.source)-1;
   }
    if(currentActionIndex===index){currentActionIndex=-1;draft=blank()}
    else if(currentActionIndex>index)currentActionIndex--;
   })};
   button.append(span,small);
   button.onclick=()=>{
    if(index===currentActionIndex)return;
    if(!commitCurrent()){hint(invalidAction(),true);return}
    currentActionIndex=index;draft=structuredClone(groupDraft.actions[index]);refresh();
   };
   row.append(button,remove);list.append(row);
  }
 }
 function refreshCouplingUI(){
  const wrap=el('coupling-wrap'),modeEl=el('coupling-mode'),sourceEl=el('coupling-source');
  const enabled=draft.type==='continuous';
  wrap.hidden=!enabled;
  const mode=draft.coupling?.mode||'none';
  modeEl.value=mode;
  sourceEl.replaceChildren(new Option('选择主动动作',''));
  const group=materializedGroup();
  group.actions.forEach((action,index)=>{
   if(index===currentActionIndex||action.type!=='continuous'||action.transform!=='rotate')return;
   sourceEl.add(new Option((action.label||'未命名动作')+' · 第'+action.step+'步',String(index)));
  });
  sourceEl.value=draft.coupling&&Number.isInteger(Number(draft.coupling.source))?String(draft.coupling.source):'';
  const hasSource=sourceEl.value!=='';
  sourceEl.disabled=!enabled||mode==='none';
  el('coupling-sync-wrap').hidden=!enabled||mode!=='sync-rotate';
  el('coupling-linear-wrap').hidden=!enabled||mode!=='rotate-translate';
  el('coupling-ratio').value=draft.coupling?.ratio??1;
  el('coupling-circumference').value=draft.coupling?.circumference??0;
  if(mode!=='none'&&!hasSource)sourceEl.value='';
 }
 function updateState(){
  const n=draft.refs.length,available=!!(n&&directionOf(draft)),problem=invalidAction(),groupProblem=invalidGroup();
  count.textContent='已选 '+n+' 件';
  el('undo').disabled=!history.length;
  for(const key of ['clear','focus','only','a'])el(key).disabled=!n;
  el('b').disabled=!n||!draft.pivot;
  el('show').disabled=!only&&!hidden.size;
  el('show').textContent=hidden.size?'恢复 '+hidden.size+' 件':'恢复显示';
  el('delete').hidden=edited<0;
  el('slide').disabled=!available||draft.type==='continuous';
  el('try').disabled=!available||draft.type==='continuous'||(draft.transform==='translate'?!draft.distance:!draft.angleDeg);
  el('zero').disabled=!available;
  el('add-action').disabled=!!problem;
  // Keep the button clickable so the editor can explain the missing field.
  // A disabled button made an incomplete action group look like a broken UI.
  el('save').disabled=false;
  el('save').title=groupProblem||problem||'保存并启用当前动作组';
  el('export').disabled=!saved.length&&!n;
  for(const key of ['a','b','hide'])pressed(el(key),mode===key);
  pressed(el('only'),only);
  for(const button of el('axes').children){
   pressed(button,draft.direction===button.dataset.axis);
   button.disabled=!draft.pivot;
  }
  const mixed=new Set(selectedParts().map(p=>p.parent)).size>1;
  if(picking())hint('在模型上点取 '+mode.toUpperCase()+'，可点固定件。Esc 取消取点。');
  else if(mode==='hide')hint('左键连续隐藏遮挡物，按 Esc 返回选件。');
  else if(mixed)hint('已跨模块选件。请在装配位置确认转轴，拆开后各组会随原模块移动。',true);
  else if(only)hint('只显示所选零件。点「恢复显示」继续加选。');
  else hint(problem||groupProblem||(draft.type==='continuous'?'保存后，按住绑定零件拖动即可调节。':groupDraft.triggerMode==='button'?'保存后，点击动作组按钮即可播放。':'保存后，左键点击任意绑定零件即可按步骤执行整个动作组。'));
 }
 function refreshPlaybackUI(){
  const list=materializedGroup().actions;
  const draggable=list.some(a=>a.type==='continuous')||draft.type==='continuous';
  const once=groupDraft.playbackMode==='once';
  el('playback-wrap').hidden=draggable;
  el('playback-help').hidden=draggable;
  el('playback').value=groupDraft.playbackMode;
  const incremental=list.some(a=>a.type==='spin')||draft.type==='spin';
  el('playback-help').textContent=once
   ?'整组按顺序播放一次，停在最后一步。再次点击从头正放。'
   :incremental?'按组播放的动作会往返开合。逐次累加的动作每次继续前进。':'第一次点击按顺序执行，再次点击倒序复原。';
 }
 function refresh(){
  mode='select';only=only&&!!draft.refs.length;
  tracking=null;
  applyVisibility();
  for(const p of parts.values())shade(p,chosen(p)?'chosen':null);
  const chips=el('parts');chips.replaceChildren();
  for(const ref of draft.refs){
   const p=parts.get(ref),button=document.createElement('button');
   button.textContent='#'+ref+' ×';
   button.title='移除 '+p.userData.part+' · '+(owner.get(p)?.name||'固定底座');
   button.onmouseenter=()=>{shade(p,'hot');render()};
   button.onmouseleave=()=>{shade(p,chosen(p)?'chosen':null);render()};
   button.onclick=()=>togglePart(p);
   chips.append(button);
  }
  chips.scrollTop=chips.scrollHeight;
  el('name').value=groupDraft?.name||'';
  el('trigger').value=groupDraft?.triggerMode||'part';
  el('action-name').value=draft.label||'';
  el('step').value=draft.step||1;
  el('delay').value=draft.delayMs||0;
  for(const key of ['type','transform'])el(key).value=draft[key]||'';
  const limit=draft.transform==='translate'?100:360;
  el('angle-unit').textContent='°';
  el('angle').value=draft.angleDeg;
  el('distance').value=draft.distance;
  el('angle-wrap').hidden=draft.transform==='translate'||draft.type==='continuous';
  el('distance-wrap').hidden=draft.transform!=='translate'||draft.type==='continuous';
  const canUnbound=draft.type==='continuous'&&draft.transform==='rotate';
  el('range-wrap').hidden=draft.type!=='continuous'||draft.unbounded;
  el('unbounded-wrap').hidden=!canUnbound;
  el('unbounded').checked=!!draft.unbounded;
  el('unbounded').disabled=!canUnbound;
  el('min').min=-limit;el('min').max=0;el('min').value=draft.minValue;
  el('max').min=0;el('max').max=limit;el('max').value=draft.maxValue;
  el('min').disabled=!!draft.unbounded;
  el('max').disabled=!!draft.unbounded;
  el('slide').min=-limit;el('slide').max=limit;
  el('angle').disabled=draft.transform==='translate';
  for(const key of ['a','b']){
   const row=el('point-'+key),values=key==='a'?draft.pivot:draft.b;
   row.hidden=!values||key==='b'&&draft.direction!=='ab';
   Array.from(row.children).forEach((input,i)=>{input.value=values?+values[i].toFixed(5):''});
  }
  library.value=String(edited);
  renderActionList();
  refreshCouplingUI();
  refreshPlaybackUI();
  updateState();preparePreview();
 }
 function commitCurrent(){
  if(!draft?.refs?.length)return true;
  if(invalidAction())return false;
  if(currentActionIndex>=0)groupDraft.actions[currentActionIndex]=actionSnapshot();
  else{groupDraft.actions.push(actionSnapshot());currentActionIndex=groupDraft.actions.length-1}
  return true;
 }
 function change(fn){
  history.push({draft:structuredClone(draft),group:structuredClone(groupDraft),currentActionIndex,hidden:new Set(hidden),only});
  if(history.length>100)history.shift();
  fn();refresh();
 }
 function undo(){
  if(!history.length)return;
  ({draft,group:groupDraft,currentActionIndex,hidden,only}=history.pop());refresh();
 }
 function togglePart(p){
  const ref=Number(p.userData.ref);
  change(()=>{
   if(chosen(p))draft.refs=draft.refs.filter(k=>k!==ref);
   else draft.refs.push(ref);
   if(!draft.refs.length){draft.pivot=draft.b=null;draft.direction='y'}
  });
 }
 function chooseTool(next){
  blur();zero();
  if((next==='a'||next==='b')&&draft.refs.length){
   only=true;
   applyVisibility();
  }
  mode=mode===next?'select':next;
  updateState();
  render();
 }
 function showBox(x0,y0,x1,y1){
  const l=Math.min(x0,x1),t=Math.min(y0,y1),w=Math.abs(x1-x0),h=Math.abs(y1-y0);
  boxEl.hidden=false;boxEl.style.left=l+'px';boxEl.style.top=t+'px';boxEl.style.width=w+'px';boxEl.style.height=h+'px';
 }
 function projectedPartBox(p,rect){
  const b=p.geometry.boundingBox;if(!b)return null;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  const q=V();
  for(let i=0;i<8;i++){
   q.set(i&1?b.max.x:b.min.x,i&2?b.max.y:b.min.y,i&4?b.max.z:b.min.z).applyMatrix4(p.matrixWorld).project(camera);
   const x=rect.left+(q.x+1)*rect.width/2,y=rect.top+(1-q.y)*rect.height/2;
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  return {minX,minY,maxX,maxY};
 }
 function boxSelection(g){
  const rect=document.querySelector('canvas').getBoundingClientRect(),l=Math.min(g.x,g.endX),r=Math.max(g.x,g.endX),t=Math.min(g.y,g.endY),b=Math.max(g.y,g.endY);
  const hit=[];
  for(const p of parts.values()){
   if(!p.visible||hidden.has(p))continue;
   const q=projectedPartBox(p,rect);
   if(q&&q.maxX>=l&&q.minX<=r&&q.maxY>=t&&q.minY<=b)hit.push(p);
  }
  if(!hit.length){hint('框选区域内没有可见零件。');return}
  change(()=>{for(const p of hit){const ref=Number(p.userData.ref);if(!chosen(p)&&!draft.refs.includes(ref))draft.refs.push(ref)}});
  hint('框选加入 '+hit.length+' 件。再次框选会继续追加。');
 }
 function pointerDown(e){
  if(!active||e.button!==0)return false;
  clearTimeout(boxTimer);
  boxGesture={x:e.clientX,y:e.clientY,endX:e.clientX,endY:e.clientY};
  boxActive=false;
  boxTimer=setTimeout(()=>{if(boxGesture){boxActive=true;showBox(boxGesture.x,boxGesture.y,boxGesture.endX,boxGesture.endY)}},320);
  return true;
 }
 function pointerMove(e){
  if(!boxGesture)return false;
  boxGesture.endX=e.clientX;boxGesture.endY=e.clientY;
  if(boxActive)showBox(boxGesture.x,boxGesture.y,boxGesture.endX,boxGesture.endY);
  else if(Math.hypot(e.clientX-boxGesture.x,e.clientY-boxGesture.y)>8){clearTimeout(boxTimer);boxTimer=0}
  return boxActive;
 }
 function pointerUp(e){
  if(!boxGesture)return false;
  clearTimeout(boxTimer);boxTimer=0;
  boxGesture.endX=e.clientX;boxGesture.endY=e.clientY;
  const activeBox=boxActive,g=boxGesture;boxActive=false;boxGesture=null;boxEl.hidden=true;
  if(activeBox){boxSelection(g);return true}
  return false;
 }
 function pick(h,e){
  if(!h){hint('没有点到零件。可用中键转动视角，滚轮放大。');return}
  if(mode==='hide'||e.altKey){
   change(()=>hidden.add(h.part));
   if(!e.altKey){mode='hide';updateState()}
   return;
  }
  if(!picking()){togglePart(h.part);return}
  const point=snap(h);
  if(!point){hint('附近没有识别出圆心。请点圆边，或改用「点击表面」。',true);return}
  const value=toArray(point.applyMatrix4(restToWorld().invert()).divideScalar(unit));
  if(mode==='b'&&V(...value).distanceTo(V(...draft.pivot))<.0001){hint('A 与 B 重合，请在轴线上另点一处。',true);return}
  change(()=>{
   if(mode==='a'){
    draft.pivot=value;
    if(el('snap').value==='ring'&&lastSnapRadius>0){
     draft.coupling??={mode:'none',source:-1,ratio:1,circumference:0};
     draft.coupling.circumference=2*Math.PI*lastSnapRadius;
    }
    if(draft.direction==='ab'){draft.direction='y';draft.b=null}
   }else{draft.b=value;draft.direction='ab'}
  });
 }


 function begin(index=-1,pending=null){
  history=[];hidden.clear();only=false;
  edited=index;
  groupDraft=pending||structuredClone(index===-1?blankGroup():saved[index]);
  currentActionIndex=groupDraft.actions.length?0:-1;
  draft=currentActionIndex>=0?structuredClone(groupDraft.actions[0]):blank();
  if(pending?.actions?.length){currentActionIndex=0;draft=structuredClone(pending.actions[0])}
  baseline=JSON.stringify(groupDraft);
  el('fine').open=false;
  refresh();panel.scrollTop=0;
 }
 function enter(){
  if(!ready()){tell(result,'请等模块回到位后再编辑。');return}
  clearHighlight();reset();
  active=true;stage.hidden=false;panel.classList.add('editing');
  controls.maxPolarAngle=Math.PI-.001;
  title.textContent='机关编辑';$('#dock-back').hidden=true;
  model.parent.add(guide);
  tell(result,'');begin();resize();
 }
 function leave(){
  stopPreview();previewBase.clear();pose();clearHighlight();
  for(const p of parts.values())shade(p,null);
  guide.removeFromParent();active=false;
  controls.maxPolarAngle=maxPolar;controls.update();
  visibility();stage.hidden=true;panel.classList.remove('editing');
  title.textContent='模块拆装';panel.open=true;panel.scrollTop=0;
  updatePanel();resize();
 }
 function discardOK(){return !dirty()||confirm('放弃这次未保存的修改？可取消并先导出 JSON。')}
 function escape(){
  if(mode!=='select')chooseTool(mode);
  else if(preview||previewFrame)zero();
  else if(discardOK())leave();
 }
 function finish(message){
  rebuild();
  const stored=persist();
  leave();
  tell(result,stored?message:message+' 仅本次打开有效，请导出 JSON。',!stored);
 }
 function save(){
  if(!commitCurrent()&&invalidAction()){hint(invalidAction(),true);return}
  const group=materializedGroup();
  if(invalidGroup()){hint(invalidGroup(),true);return}
  const next=saved.slice();
  next[edited<0?next.length:edited]=group;
  try{saved=readFile({...format,groups:next}).groups}
  catch(e){hint(e.message,true);return}
  finish('已启用动作组「'+group.name+'」 · '+group.actions.length+' 个动作。');
 }
 function exportData(){
  const include=active&&dirty()&&materializedGroup().actions.length>0;
  const data=JSON.stringify(packageData(include),null,2);
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));
  link.download=set+'-动作组'+(include?'与草稿':'配置')+'.json';
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  tell(active?el('help'):result,'已导出 '+saved.length+' 个动作组'+(include?'和当前草稿。':'。'));
 }
 async function importData(file){
  if(!file)return;
  try{
   if(file.size>2000000)throw Error('配置文件过大。');
   const {groups,pending,index}=readFile(JSON.parse(await file.text()));
   if(!active||!discardOK())return;
   const merged=saved.slice();
   let replacements=0;
   for(const item of groups){
    if(superseded(item))continue;
    const i=merged.findIndex(a=>a.name===item.name);
    if(i===-1)merged.push(item);
    else{if(JSON.stringify(merged[i])!==JSON.stringify(item))replacements++;merged[i]=item}
   }
   const next=readFile({...format,groups:merged}).groups;
   if(replacements&&!confirm('将替换 '+replacements+' 个同名动作组，其他动作组保留。继续导入？'))return;
   const ownerName=groups[index]?.name;
   if(pending)for(const action of pending.actions){for(const k of action.refs){
    const conflict=next.find(a=>a.name!==ownerName&&a.actions.some(x=>x.refs.includes(k)));
    if(conflict)throw Error('草稿中的 #'+k+' 已被「'+conflict.name+'」使用。');
   }}
   saved=next;rebuild();
   if(groups.length)persist();
   begin(pending?next.findIndex(a=>a.name===ownerName):-1,pending);
   hint('已导入 '+groups.length+' 个动作组'+(pending?'，已打开草稿。':'，退出编辑即可试用。'));
  }catch(e){hint('导入失败。'+(e instanceof SyntaxError?'JSON 格式有误。':e.message),true)}
 }
 el('open').onclick=enter;
 el('exit').onclick=()=>{if(discardOK())leave()};
 el('save').onclick=save;
 el('delete').onclick=()=>{
  if(edited<0||!confirm('删除动作组「'+saved[edited].name+'」及其全部动作？'))return;
  saved.splice(edited,1);finish('已删除机关。');
 };
 el('export').onclick=exportData;
 el('backup').onclick=exportData;
 el('import').onclick=()=>el('file').click();
 el('file').onchange=e=>{const file=e.target.files[0];e.target.value='';importData(file)};
 library.onchange=()=>{
  if(!discardOK()){library.value=String(edited);return}
  begin(Number(library.value));
 };
 el('undo').onclick=undo;
 window.addEventListener('keydown',e=>{
  if(!active||e.target.matches?.('input,select,textarea'))return;
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo()}
 });
 el('clear').onclick=()=>change(()=>{draft.refs=[];draft.pivot=draft.b=null;draft.direction='y'});
 el('focus').onclick=()=>focusPieces(selectedParts());
 el('only').onclick=()=>{only=!only;applyVisibility();updateState();render()};
 el('show').onclick=()=>{only=false;hidden.clear();applyVisibility();updateState();render()};
 for(const key of ['a','b','hide'])el(key).onclick=()=>chooseTool(key);
 for(const button of el('axes').children)button.onclick=()=>{
  const value=button.dataset.axis;
  if(value==='ab'&&!draft.b){chooseTool('b');return}
  change(()=>draft.direction=value);
 };
 for(const [key,field] of [['a','pivot'],['b','b']]){
  for(let i=0;i<3;i++){
   const input=document.createElement('input');
   input.type='number';input.step='0.05';input.min='-500';input.max='500';
   input.setAttribute('aria-label',key.toUpperCase()+' 点 '+'XYZ'[i]+' 坐标');
   input.onchange=()=>{
    const n=input.valueAsNumber;
    if(Number.isFinite(n)&&Math.abs(n)<=500)change(()=>{draft[field][i]=n});
    else input.value=draft[field][i];
   };
   el('point-'+key).append(input);
  }
 }
 el('name').oninput=e=>{groupDraft.name=e.target.value;updateState();renderActionList()};
 el('trigger').onchange=e=>{groupDraft.triggerMode=e.target.value;updateState()};
 el('playback').onchange=e=>change(()=>{groupDraft.playbackMode=e.target.value});
 el('action-name').oninput=e=>{draft.label=e.target.value;updateState();renderActionList()};
 el('step').oninput=e=>{draft.step=Math.max(1,Math.min(99,e.target.valueAsNumber||1));preparePreview();updateState();renderActionList()};
 el('delay').oninput=e=>{draft.delayMs=Math.max(0,Math.min(60000,e.target.valueAsNumber||0));updateState();renderActionList()};
 el('add-action').onclick=()=>{
  if(!commitCurrent()){hint(invalidAction(),true);return}
  currentActionIndex=-1;draft=blank();refresh();hint('当前动作已加入动作组。继续选择零件即可添加下一步。');
 };
 el('type').onchange=e=>{draft.type=e.target.value;if(draft.type!=='continuous')draft.unbounded=false;refresh()};
 el('transform').onchange=e=>{
  draft.transform=e.target.value;
  if(draft.transform!=='rotate')draft.unbounded=false;
  const limit=draft.transform==='translate'?100:360;
  draft.minValue=Math.max(-limit,Math.min(0,Number(draft.minValue)||-limit));
  draft.maxValue=Math.min(limit,Math.max(0,Number(draft.maxValue)||limit));
  refresh();
 };
 el('coupling-mode').onchange=e=>{
  const mode=e.target.value;
  draft.coupling=mode==='none'?null:{...(draft.coupling||{}),mode,source:Number.isInteger(Number(draft.coupling?.source))?Number(draft.coupling.source):-1,ratio:Number(draft.coupling?.ratio||1),circumference:Number(draft.coupling?.circumference||0)};
  updateState();refreshCouplingUI();renderActionList();
 };
 el('coupling-source').onchange=e=>{
  if(!draft.coupling)return;
  draft.coupling.source=e.target.value===''?-1:Number(e.target.value);
  updateState();refreshCouplingUI();renderActionList();
 };
 el('coupling-ratio').oninput=e=>{
  if(!draft.coupling)return;
  draft.coupling.ratio=e.target.valueAsNumber;
  updateState();
 };
 el('coupling-circumference').oninput=e=>{
  if(!draft.coupling)return;
  draft.coupling.circumference=e.target.valueAsNumber;
  updateState();
 };
 el('coupling-circle').onclick=()=>{
  if(!draft.coupling)return;
  if(lastSnapRadius<=0){hint('请先用「吸附圆心」点选圆圈，系统会记录圆周。',true);return}
  draft.coupling.circumference=2*Math.PI*lastSnapRadius;
  refreshCouplingUI();updateState();
 };
 el('angle').oninput=e=>{
  draft.angleDeg=Number.isFinite(e.target.valueAsNumber)?Math.max(-360,Math.min(360,e.target.valueAsNumber)):0;
  if(Math.abs(e.target.valueAsNumber)>360)e.target.value=draft.angleDeg;
  updateState();
 };
 el('distance').oninput=e=>{
  draft.distance=Number.isFinite(e.target.valueAsNumber)?Math.max(-100,Math.min(100,e.target.valueAsNumber)):0;
  if(Math.abs(e.target.valueAsNumber)>100)e.target.value=draft.distance;
  updateState();
 };
 el('min').oninput=e=>{
  const limit=draft.transform==='translate'?100:360;
  draft.minValue=Math.max(-limit,Math.min(0,Number.isFinite(e.target.valueAsNumber)?e.target.valueAsNumber:-limit));
  updateState();
 };
 el('max').oninput=e=>{
  const limit=draft.transform==='translate'?100:360;
  draft.maxValue=Math.min(limit,Math.max(0,Number.isFinite(e.target.valueAsNumber)?e.target.valueAsNumber:limit));
  updateState();
 };
 el('unbounded').onchange=e=>{
  draft.unbounded=!!e.target.checked&&draft.type==='continuous'&&draft.transform==='rotate';
  updateState();refresh();
 };
 el('slide').oninput=e=>{
  cancelAnimationFrame(previewFrame);previewFrame=0;
  el('try').removeAttribute('aria-busy');
  mode='select';
  const n=Number(e.target.value);
  if(n){
   if(draft.transform==='translate'){draft.distance=n;el('distance').value=n}
   else{draft.angleDeg=n;el('angle').value=n}
  }
  previewAt(n);updateState();
 };
 el('reverse').onclick=()=>{
  if(draft.transform==='translate'){draft.distance*=-1;el('distance').value=draft.distance}
  else{draft.angleDeg*=-1;el('angle').value=draft.angleDeg}
  updateState();
  if(preview||previewFrame){zero();trial()}
 };
 el('try').onclick=()=>{mode='select';updateState();trial()};
 el('zero').onclick=zero;
 Object.assign(player,{blur,hover,pick,escape,pointerDown,pointerMove,pointerUp});
 Object.defineProperties(player,{active:{get:()=>active},picking:{get:picking}});
}
