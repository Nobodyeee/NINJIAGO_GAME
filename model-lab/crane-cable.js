// String is absent from the rigid part imports. Each point is fixed to a
// real guide in its own brick coordinates, in studs. The crane parts all
// share one assembly frame, including after the roof has been detached.
function craneCable(code,parts,unit,parent){
 const docks=code==='70657';
 if(!docks&&code!=='71837')return;
 const drum=parts.get(docks?3345:3028),hook=docks?916:3057;
 const cable=new T.Group();
 cable.name=code+'/hoist-line';
 (parent||drum.parent).add(cable);
 const radius=.057*unit;
 const thread=new T.MeshStandardMaterial({color:0x302c26,roughness:.87});
 const link=new T.CylinderGeometry(radius,radius,1,10);
 const bead=new T.SphereGeometry(radius,10,6);
 const coil=new T.TorusGeometry(.61*unit,radius,8,32);
 const spool=new T.Group();
 cable.add(spool);
 for(let i=-2;i<=2;i++){
  const turn=new T.Mesh(coil,thread);
  turn.rotation.y=Math.PI/2;turn.position.x=i*.117*unit;
  spool.add(turn);
 }
 const points=[];
 function pin(ref,x=0,y=0,z=0){
  const part=parts.get(ref),local=V(x,y,z).multiplyScalar(unit);
  const joint=new T.Mesh(bead,thread),span=points.length?new T.Mesh(link,thread):null;
  cable.add(joint);if(span)cable.add(span);
  points.push({part,local,joint,span});
 }
 if(docks){
  // 70657, steps 218–219. Leave the rotating drum tangentially, through
  // the two vertical eyelets, then down into the hook.
  pin(3345);
  pin(3343,.36);pin(3343,-.49);pin(3343,-.6,0,.16);
  pin(3337,.6,0,.16);pin(3337,.49);pin(3337,0);
 }else{
  // 71837, steps 833, 849–850. Both loops and the tip guide face along
  // the inclined beam, not vertically.
  pin(3028);
  pin(3042,0,.68,-.34);pin(3042,0,.68,.18);
  pin(3043,0,.12);pin(3049,0,0,.43);pin(3049,0,0,-.52);
  pin(3049,0,-.18,-.75);pin(3049,0,-.74,-1.1);
 }
 // Closed lash through the hook's eye. No extra selectable part IDs.
 pin(hook,0,.54);pin(hook,0,.21,-.27);pin(hook,0,0,-.27);
 pin(hook,0,0,.27);pin(hook,0,.21,.27);pin(hook,0,.54);
 const axis=V(0,1,0),dir=V(),axle=V(),side=V();
 function update(){
  cable.visible=points.every(p=>p.part.visible);
  if(!cable.visible)return;
  spool.position.copy(drum.position);spool.quaternion.copy(drum.quaternion);
  for(const {part,local,joint} of points){
   joint.position.copy(local).applyQuaternion(part.quaternion).add(part.position);
  }
  // Keep the free end on the rim as the drum rotates around its axle.
  axle.set(1,0,0).applyQuaternion(drum.quaternion);
  dir.subVectors(points[1].joint.position,drum.position).projectOnPlane(axle);
  side.crossVectors(dir,axle).normalize().multiplyScalar(docks?-1:1);
  points[0].joint.position.addScaledVector(side,.61*unit);
  for(let i=1;i<points.length;i++){
   const {span,joint}=points[i],from=points[i-1].joint.position;
   dir.subVectors(joint.position,from);
   span.scale.y=dir.length();
   span.position.lerpVectors(from,joint.position,.5);
   span.quaternion.setFromUnitVectors(axis,dir.normalize());
  }
 }
 update();
 return update;
}
