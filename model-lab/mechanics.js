// Distances are in studs and angles in degrees. Negative ratios reverse the drive.
const transmission=Object.freeze({
 gear:(degrees,ratio)=>degrees/ratio,
 travel:(degrees,perTurn)=>degrees*perTurn/360,
 turn:(distance,perTurn)=>distance*360/perTurn
});

// Post-multiply in assembled coordinates. A later hinge follows every earlier
// movement of the same piece, including a rotated or translated carrier.
function mechanismMotion(frames,unit,allowed){
 function apply(refs,transform){
  for(const ref of refs){
   if(allowed&&!allowed.has(ref))throw Error('机关未声明零件 #'+ref);
   const before=frames.get(ref);
   frames.set(ref,before?before.clone().multiply(transform):transform);
  }
 }
 function direction(axis){
  const v=V(...axis);
  if(!(v.lengthSq()>1e-12))throw Error('机关方向无效');
  return v.normalize();
 }
 return {
  translate(refs,axis,studs){
   if(!Number.isFinite(studs))throw Error('机关位移无效');
   if(studs)apply(refs,new T.Matrix4().makeTranslation(direction(axis).multiplyScalar(studs*unit)));
  },
  rotate(refs,pivot,axis,degrees){
   if(!Number.isFinite(degrees))throw Error('机关角度无效');
   if(!degrees)return;
   const pin=V(...pivot).multiplyScalar(unit);
   const transform=new T.Matrix4().makeRotationAxis(direction(axis),T.MathUtils.degToRad(degrees));
   transform.setPosition(pin.sub(pin.clone().applyMatrix4(transform)));
   apply(refs,transform);
  }
 };
}

// Closest point along a world-space, normalized axis to the pointer ray.
function axisLineParam(line,origin,axis,fallback=origin){
 const d=axis.dot(line.direction),r=origin.clone().sub(line.origin),b=axis.dot(r),c=line.direction.dot(r),den=1-d*d;
 return den>.0001?(d*c-b)/den:axis.dot(fallback.clone().sub(origin));
}

// Set-specific programs share the editor's pose pass, picking and gestures.
// The cable car keeps its existing controller and reserves its own parts.
function installPrograms(install,context,ride){
 const {spec,parts,room,unit,check,clearHighlight}=context;
 const programs=[],bound=new Map(),owned=new Set();
 const reserved=new Set(spec.groups.flatMap(g=>g.actions.flatMap(a=>a.refs)));
 function register(program){
  const {name,refs,triggers=refs,modules=[]}=program;
  check(name&&Array.isArray(refs)&&refs.length&&typeof program.pose==='function','机关缺少名称、零件或姿态函数');
  const allowed=new Set(refs);
  check(allowed.size===refs.length,name+' 重复声明零件');
  for(const id of modules)check(room.has(id),name+' 未知模块 '+id);
  for(const ref of refs){
   const part=parts.get(ref);
   check(part&&!reserved.has(ref)&&!owned.has(ref)&&!ride?.has(part),name+' 零件缺失或已被占用 #'+ref);
  }
  const group={name,program,clickAction:!!program.clickAction,draggable:!!program.startDrag,actions:[{refs}],joined:true,allowed,modules};
  for(const ref of triggers)check(allowed.has(ref),name+' 触发件未列入 refs #'+ref);
  for(const ref of refs)owned.add(ref);
  for(const ref of triggers)bound.set(parts.get(ref),group);
  programs.push(group);
  return group;
 }
 install({...context,register,transmission,axisLineParam,makeRope});
 return {
  menu:programs.filter(g=>g.program.menuLabel),
  actionFor(part){
   const group=bound.get(part);
   return group?.joined?group:null;
  },
  has:part=>owned.has(Number(part.userData.ref)),
  get moved(){return programs.some(g=>g.program.moved)},
  pose(frames){
   for(const g of programs)if(g.joined)g.program.pose(mechanismMotion(frames,unit,g.allowed));
  },
  reset(){for(const g of programs)g.program.reset?.()},
  visibility(){for(const g of programs)g.program.visibility?.(g.joined)},
  sync(solo,player,connected){
   let changed=false;
   for(const g of programs){
    if(!g.modules.length)continue;
    const joined=connected?connected(g):!solo&&g.modules.every(id=>!room.get(id).open&&!room.get(id).at);
    if(g.joined===joined)continue;
    g.joined=joined;changed=true;
    if(!joined){
     player.dragCancel();clearHighlight();g.program.reset?.();
    }
    g.program.link?.(joined);
   }
   if(changed)player.pose();
  }
 };
}
