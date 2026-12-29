// Book 1, steps 340–341. Seat the fixed 79491 corner on the station studs
// before recording the rest pose. Absolute orientation keeps alignment repeatable.
function alignSetParts(parts,unit){
 const corner=parts.get(1857);
 if(corner?.userData.part!=='79491')throw new Error('71799 · 转角板 1857 型号已变化');
 corner.position.set(-22.5,23.6,6.5).multiplyScalar(unit);
 corner.quaternion.setFromAxisAngle(V(0,1,0),Math.PI/2);

 // Steps 305–307 and 362. The two 8-tooth gears need half a tooth of
 // phase difference. Turn the wheel, axle and keyed parts together.
 const z=V(0,0,1),pos=id=>parts.get(id).position;
 function rotate(id,center,angle){
  const part=parts.get(id);
  part.position.sub(center).applyAxisAngle(z,angle).add(center);
  part.rotateOnWorldAxis(z,angle);
 }
 const spindle=pos(1684).clone();
 const tooth=V(0,1,0).applyQuaternion(parts.get(1687).quaternion);
 const phase=Math.PI/8-Math.atan2(-tooth.x,tooth.y);
 for(const id of [1965,1966,1684,1685,1686,1687])rotate(id,spindle,phase);

 // Steps 316–317. Centre the platform on its guide, then seat both
 // holes of the two-stud rod without changing the crank's home angle.
 const pin=pos(1689),slider=pos(1726);
 const dx=pos(1732).x-pos(1721).x;
 const gap=slider.x+dx-pin.x,rise=Math.sqrt((2*unit)**2-gap*gap);
 const shift=V(dx,pin.y+rise-slider.y,0);
 const before=Math.atan2(slider.y-pin.y,slider.x-pin.x);
 rotate(1690,pin,Math.atan2(rise,gap)-before);
 for(let id=1718;id<=1731;id++)pos(id).add(shift);
}
