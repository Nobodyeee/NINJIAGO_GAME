// 71799. Work in assembled studs. The layout builder uses the same rig at rest.
// The transverse bars at both stations let the rail slide along Z. Centre the
// 7-wide cabin in the -3..4 opening before recording any editor rest poses.
function alignMarketCable(parts,unit){
 const shift=(a,b)=>{for(let i=a;i<=b;i++)parts.get(i).position.z-=.30*unit};
 shift(4062,4115);shift(4135,4172);shift(4173,4305);
 // Seat the suspended body on the right trolley pin (book 3, 804–807).
 // This small correction clears the upper jamb without moving either roller
 // past the rail end. The ball pin and the front hinge move with the body.
 const hanger=parts.get(4304).position;
 const seat=new T.Quaternion().setFromAxisAngle(V(0,0,1),T.MathUtils.degToRad(-.615));
 for(let id=4173;id<=4303;id++){
  if(id>=4286&&id<=4300)continue;
  const p=parts.get(id);
  p.position.sub(hanger).applyQuaternion(seat).add(hanger);
  p.quaternion.premultiply(seat);
 }
 // The sign on the round post (book 2, 649) projects into the lower berth.
 const pin=parts.get(3494).position.clone();pin.y=5*unit;
 const turn=new T.Quaternion().setFromAxisAngle(V(0,1,0),T.MathUtils.degToRad(40));
 for(const id of [3495,3496]){
  const p=parts.get(id);
  p.position.sub(pin).applyQuaternion(turn).add(pin);
  p.quaternion.premultiply(turn);
 }
 // Pivot the entire pole at its clip, leaving both its rear studs and
 // the sign clear of the carriage and the adjacent column.
 const lean=new T.Quaternion().setFromEuler(new T.Euler(5*Math.PI/180,0,4*Math.PI/180,'ZXY'));
 for(const id of [3494,3495,3496]){
  const p=parts.get(id);
  p.position.sub(pin).applyQuaternion(lean).add(pin);
  p.quaternion.premultiply(lean);
 }
 // Centre each tooth in the opposing gap. The imported drive is one degree off.
 for(const id of [2216,2217,2218])parts.get(id).rotateOnWorldAxis(V(0,0,1),-Math.PI/180);
}

// A continuous strand with a reusable vertex buffer, including the eye splice.
function marketRope(parent,unit){
 const rings=640,sides=8,xyz=new T.BufferAttribute(new Float32Array(rings*sides*3),3);
 const normals=new T.BufferAttribute(new Float32Array(rings*sides*3),3);
 const geometry=new T.BufferGeometry(),indices=[];
 for(let i=1;i<rings;i++)for(let j=0;j<sides;j++){
  const a=(i-1)*sides+j,b=(i-1)*sides+(j+1)%sides;
  indices.push(a,b,a+sides,b,b+sides,a+sides);
 }
 geometry.setAttribute('position',xyz);geometry.setAttribute('normal',normals);geometry.setIndex(indices);
 const line=new T.Mesh(geometry,new T.MeshStandardMaterial({color:0x493a2b,roughness:.82,side:T.DoubleSide}));
 line.name='71799/tow-line';line.frustumCulled=false;parent.add(line);
 const path=Array.from({length:rings},()=>V()),a=V(),b=V(),axis=V(),normal=V();
 const circle=Array.from({length:sides},(_,j)=>[Math.cos(2*Math.PI*j/sides),Math.sin(2*Math.PI*j/sides)]);
 let count=0;
 function start(){count=0}
 function point(x,y,z){path[count++].set(x,y,z)}
 function finish(){
  a.set(0,0,1);
  for(let i=0;i<count;i++){
   axis.subVectors(path[Math.min(i+1,count-1)],path[Math.max(i-1,0)]).normalize();
   if(Math.abs(axis.dot(a))>.999)a.set(1,0,0);
   b.crossVectors(axis,a).normalize();a.crossVectors(b,axis).normalize();
   const p=path[i];
   for(let j=0;j<sides;j++){
    const k=i*sides+j,[x,y]=circle[j];
    normal.copy(a).multiplyScalar(x).addScaledVector(b,y);
    normals.setXYZ(k,normal.x,normal.y,normal.z);
    xyz.setXYZ(k,(p.x+normal.x*.041)*unit,(p.y+normal.y*.041)*unit,(p.z+normal.z*.041)*unit);
   }
  }
  geometry.setDrawRange(0,(count-1)*sides*6);
  xyz.needsUpdate=normals.needsUpdate=true;
 }
 return {line,start,point,finish};
}

function marketCable(parts,unit,parent){
 const p=id=>parts.get(id),get=id=>p(id).position.clone().divideScalar(unit);
 const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>i+a);
 const x=V(1,0,0),z=V(0,0,1),tau=Math.PI*2,rope=marketRope(parent,unit);
 const axis=get(4065).sub(get(4068)).normalize(),drum=get(2178),pin=get(4303);
 // The 80477 pin has a narrow shaft between the liftarm and the ball.
 pin.z+=.59;
 // Stop just before roller 4290 reaches the tree and centre the lower
 // ramp in the four-stud opening between 2814 and 2767.
 const up=-24.57,down=25.29,car=range(4173,4305),main=[2216,2217,2218],idler=[2213,2214],winch=[2176,2178,2179,2180];
 // Book 3, 797. The two clips share an axle. The ramp lip is 2.5 studs
 // from the axle and the walking surface sits .5 studs inside the sign.
 const ramp=range(4276,4280),clip=p(4278).quaternion;
 const hingeAxis=V(-1,0,0).applyQuaternion(clip).normalize();
 const hinge=get(4278).add(get(4279)).multiplyScalar(.5).add(V(0,-.1,1).applyQuaternion(clip));
 const rise=get(2778).y+.5-(hinge.y+down*axis.y);
 const lowerAngle=Math.atan2(.5,2.5)+Math.acos(rise/(Math.hypot(2.5,.5)*hingeAxis.x));
 // At the upper station the sign rests on the raised edge of 1858.
 const upperAngle=T.MathUtils.degToRad(82);
 const fixedDeck=[1636,1637,...range(1639,1644),...range(1647,1653)];
 const drive=[...main,...idler,...winch],gate=[
  // Book 1, 285–298, 321 and 353. The two halves hinge about separate
  // longitudinal axles. Only the axle and bevel gears turn in the fixed deck.
  [x,1753,12/28,[1745,1746,1747,1753,1754]],
  [x,1624,-1,[1623,1624]],
  [x,1629,1,[1621,1622,...range(1625,1629),1633,...range(1920,1927)]],
  [z,1634,1,[1634,1635,1638]],
  [x,1611,-1,[1607,1608,1611,...range(1928,1935)]]
 ];
 const hinges=gate.map(([axis,ref,factor,ids])=>({axis,at:get(ref).multiplyScalar(unit),factor,ids}));
 const gearsets=[[main,2217,-12/20],[idler,2214,1],[winch,2178,1]].map(([ids,id,factor])=>({ids,at:get(id).multiplyScalar(unit),factor}));
 const rotate=(refs,axis,at,angle)=>{
  const q=new T.Quaternion().setFromAxisAngle(axis,angle);
  for(const ref of refs){
   const m=p(ref);
   m.position.sub(at).applyQuaternion(q).add(at);m.quaternion.premultiply(q);
  }
 };
 // Measured barrel radius .50; fill the groove with a first layer and
 // reverse the traverse for layer two. Integrate the winding length once.
 const perTurn=36,helix=[{r:.542,z:-.3,length:0}];
 for(let i=1;i<15*perTurn;i++){
  const t=i/perTurn,prev=helix[i-1];
  const r=.542+.084*T.MathUtils.smoothstep(t,7,7.6),z=.3-.6/7.3*Math.abs(t-7.3);
  helix.push({r,z,length:prev.length+Math.hypot((r+prev.r)*Math.PI/perTurn,r-prev.r,z-prev.z)});
 }
 const freeLength=pin.clone().addScaledVector(axis,down).distanceTo(drum);
 const total=freeLength+helix[perTurn].length;
 function solution(distance){
  const stem=pin.clone().addScaledVector(axis,distance),v=stem.clone().sub(drum);
  let take=total-v.length(),turns,r,depth,angle,tangent;
  // Solve the tangent to the current layer, including the axial traverse.
  for(let n=0;n<4;n++){
   let i=0;
   while(helix[i+1].length<take)i++;
   const a=helix[i],b=helix[i+1],f=(take-a.length)/(b.length-a.length);
   turns=(i+f)/perTurn;r=a.r+(b.r-a.r)*f;depth=a.z+(b.z-a.z)*f;
   angle=Math.atan2(v.y,v.x)+Math.acos(r/Math.hypot(v.x,v.y));
   tangent=V(r*Math.cos(angle),r*Math.sin(angle),depth).add(drum);
   take=total-tangent.distanceTo(stem);
  }
  const direction=tangent.clone().sub(stem);direction.z=0;direction.normalize();
  return {stem,tangent,turns,phase:angle+turns*tau,direction};
 }
 const home=solution(0),hook=p(2177),hookRest=hook.quaternion.clone();
 // With the rail unplugged, hang the free hook vertically from the
 // outboard tangent instead of stretching the rope across an exploded view.
 const parkedTurns=home.phase/tau,rim=helix[Math.floor(parkedTurns*perTurn)];
 const parked={turns:parkedTurns,phase:home.phase,tangent:drum.clone().add(V(rim.r,0,rim.z))};
 const parkedHook=parked.tangent.clone().add(V(0,-1.6,0)).multiplyScalar(unit);
 function hookPose(s){
  // Centre of the hook bend is 2 studs below the origin. The last .09
  // seats the .20 pin against the .30 inner radius under tension.
  hook.position.copy(s.stem).addScaledVector(s.direction,2.09).multiplyScalar(unit);
  hook.quaternion.setFromAxisAngle(z,Math.atan2(-s.direction.x,s.direction.y)).multiply(hookRest);
 }
 function winding(s){
  rope.start();
  const steps=Math.ceil(s.turns*perTurn);
  for(let i=0;i<steps;i++){
   const {r,z:dz}=helix[i],a=s.phase-tau*i/perTurn;
   rope.point(drum.x+r*Math.cos(a),drum.y+r*Math.sin(a),drum.z+dz);
  }
  const {tangent:t}=s;
  rope.point(t.x,t.y,t.z);
  const origin=get(2177);
  const knot=(x,y,z)=>{const v=V(x,y,z).applyQuaternion(hook.quaternion).add(origin);rope.point(v.x,v.y,v.z)};
  knot(0,.58,0);knot(0,.46,-.10);knot(0,.36,-.24);knot(0,.20,-.28);
  knot(0,.20,.28);knot(0,.36,.24);knot(0,.46,.10);knot(0,.54,0);
  for(let k=0;k<=16;k++)knot(.079*Math.cos(k*Math.PI/4),.48+k*.011,.079*Math.sin(k*Math.PI/4));
  knot(.115,.71,-.015);knot(.14,.76,-.04);
  rope.finish();
 }
 function pose(distance,joined=true,opening=0){
  const s=distance===0?home:solution(distance);
  if(distance){
   for(const id of car)p(id).position.addScaledVector(axis,distance*unit);
   if(opening&&joined&&(distance===up||distance===down)){
    const at=hinge.clone().addScaledVector(axis,distance).multiplyScalar(unit);
    rotate(ramp,hingeAxis,at,opening*(distance===up?upperAngle:lowerAngle));
   }
   for(const g of gearsets)rotate(g.ids,z,g.at,g.factor*(s.phase-home.phase));
   // The station has its own gear train. Time its opening to finish
   // before the nose crosses the two boards, including in reverse.
   const open=T.MathUtils.smoothstep(-distance,4.4,8.05);
   // At 90° the underside discs (1925, 1933) still foul the car corners.
   if(open)for(const g of hinges)rotate(g.ids,g.axis,g.at,g.factor*open*T.MathUtils.degToRad(100));
  }
  if(!joined){hook.position.copy(parkedHook);hook.quaternion.copy(hookRest)}
  else if(distance)hookPose(s); // At rest, preserve edits on the seated hook.
  winding(joined?s:parked);
 }
 const upperPhase=solution(up).phase,lowerPhase=solution(down).phase;
 function fromAngle(start,delta){
  const target=solution(start).phase+delta;
  if(target>=upperPhase)return up;
  if(target<=lowerPhase)return down;
  let l=up,h=down;
  for(let i=0;i<24;i++){
   const m=(l+h)/2;
   if(solution(m).phase>target)l=m;else h=m;
  }
  return (l+h)/2;
 }
 function visible(joined){
  rope.line.visible=p(2178).visible&&hook.visible&&(!joined||p(4303).visible);
 }
 hookPose(home);pose(0);
 return {car,up,down,axis,main,drive,gate:hinges.flatMap(g=>g.ids),fixedDeck,ramp,pin,pose,visible,fromAngle};
}
