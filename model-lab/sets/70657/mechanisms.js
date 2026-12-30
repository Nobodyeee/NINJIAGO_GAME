function installSetMechanisms(ctx){
 installHoist(ctx);
 installGacha(ctx);
 installDrinkMachine(ctx);
}

// 70657, steps 218–220. The existing JSON actions still drive the winch,
// swivel and load. Only replace the segmented drawing of the hoist line.
function installHoist({model,parts,unit,register,makeRope}){
 const cable=model.getObjectByName('70657/hoist-line');
 const bearing=parts.get(2218),drum=parts.get(3345),rear=parts.get(3343),tip=parts.get(3337),hook=parts.get(916);
 // Keep the shared guide objects alive for updates, visibility and inspection.
 for(const child of cable.children)child.visible=false;
 const radius=.055,core=.5+radius,pitch=.113,tau=2*Math.PI;
 // Put the strand in front of the legacy guide list so the terminal
 // guide remains the last point, as in the shared crane renderer.
 const rope=makeRope(cable,unit,'70657/winding',radius);
 cable.children.unshift(cable.children.pop());
 rope.line.material.color.setHex(0x382c22);
 const up=V(0,1,0),axle=V(),side=V(),p=V();
 const at=part=>part.position.clone().divideScalar(unit);
 const home=at(tip).y-at(hook).y;
 const woundPerTurn=Math.hypot(tau*core,pitch);
 const put=v=>rope.point(v.x,v.y,v.z);
 function draw(){
  if(!cable.visible)return;
  const a=at(drum),b=at(rear),c=at(tip),eye=at(hook);
  axle.subVectors(b,at(bearing)).projectOnPlane(up).normalize();
  side.crossVectors(axle,up).normalize();
  const drop=c.y-eye.y-home;
  const rise=b.y-.36-a.y,offset=p.subVectors(b,a).dot(axle);
  const tangent=Math.asin(core/rise);
  // As the hook descends, the free run to the first guide also gets longer.
  // Solve for the amount left on the drum, including that small change.
  const lead=turns=>Math.hypot(Math.sqrt(rise*rise-core*core),offset+.30-pitch*turns);
  // Leave the outer side of the groove free for the sloping lead to
  // clear the flange (inner edge x=.35, outer radius 1).
  const full=4.1;
  let turns=full-drop/woundPerTurn;
  for(let i=0;i<3;i++)turns=full-(drop+lead(turns)-lead(full))/woundPerTurn;
  rope.start();
  const steps=Math.ceil(turns*48);
  for(let i=0;i<=steps;i++){
   const t=turns*i/steps,angle=tangent+(t-turns)*tau;
   put(p.copy(a).addScaledVector(axle,-.30+pitch*t)
    .addScaledVector(up,core*Math.sin(angle)).addScaledVector(side,core*Math.cos(angle)));
  }
  // Round over both vertical guide lips. Keep the loaded spans taut.
  const guide=(base,x,y)=>put(p.copy(base).addScaledVector(axle,x).addScaledVector(up,y));
  guide(b,0,-.36);
  guide(b,0,.46);
  for(let i=1;i<=8;i++){
   const r=i*Math.PI/16;
   guide(b,.17*(Math.cos(r)-1),.46+.17*Math.sin(r));
  }
  for(let i=0;i<=8;i++){
   const r=i*Math.PI/16;
   guide(c,.17*(1-Math.sin(r)),.46+.17*Math.cos(r));
  }
  guide(c,0,-.32);
  // The bore of 30395 is along local Z at y=.20. Return through it
  // and wrap the short end twice around the standing line.
  const knot=(x,y,z)=>put(p.set(x,y,z).applyQuaternion(hook.quaternion).add(eye));
  knot(0,.54,0);
  knot(0,.46,-.16);
  knot(0,.36,-.31);
  knot(0,.26,-.39);
  knot(0,.20,-.37);
  knot(0,.20,-.25);
  knot(0,.20,.25);
  knot(0,.20,.37);
  knot(0,.26,.39);
  knot(0,.36,.31);
  knot(0,.46,.16);
  for(let i=0;i<=32;i++){
   const r=i*Math.PI/8;
   knot(.112*Math.sin(r),.54+i*.0072,.112*Math.cos(r));
  }
  knot(.115,.80,.085);
  knot(.155,.83,.04);
  rope.finish();
 }
 // The fixed turntable bearing is the rig's support, with no extra pick
 // target. visibility runs after JSON poses and the shared guide update.
 register({name:'吊车绳索',refs:[2218],triggers:[],pose(){},visibility:draw});
 draw();
}

// The T handle (#898) is driven by the shared player, whether picked
// directly or via the action button. Read its absolute travel after posing.
function installGacha({spec,parts,unit,register,refresh,ready}){
 const handle=parts.get(898),rest=handle.quaternion.clone().invert();
 const limit=T.MathUtils.degToRad(spec.groups.find(g=>g.name==='扭蛋机').actions[0].angleDeg);
 const gems=[615,616,617],up=[0,1,0];
 const base=parts.get(615).position.clone().divideScalar(unit);
 base.y-=.4;
 let frame=0,start=0,drive=0;
 function tick(){
  frame=0;
  refresh();
 }
 function reset(){
  cancelAnimationFrame(frame);
  frame=start=drive=0;
 }
 function follow(){
  if(!ready()&&!drive)return;
  // The 315° throw ends with the handle horizontal. Unwrap the signed
  // quaternion at π so reversing mid-turn also reverses the lift.
  const q=handle.quaternion.clone().multiply(rest);
  const angle=2*Math.atan2(q.x,q.w);
  const next=angle<-.00001?angle+2*Math.PI:angle;
  const previous=drive;
  drive=next<.00001?0:Math.min(1,next/limit);
  if(!previous&&drive)start=performance.now();
  // This pass sees the new handle after pose(). Draw one final frame
  // at zero travel to seat the pieces even on a slow last animation tick.
  if(handle.visible&&(drive||previous)&&!frame)frame=requestAnimationFrame(tick);
 }
 function pose(motion){
  if(!drive)return;
  const t=(performance.now()-start)/1000;

  // Each cycle alternates a free pink cap, the complete stack, then
  // orange and pink together. Keep each stud aligned until it clears
  // its .20-deep socket. The plate also has four studs around the base.
  const beat=t*1.45,cycle=Math.floor(beat),pulse=Math.sin(Math.PI*(beat-cycle))**2;
  const split=[2,0,1,0][cycle%4];
  const lift=pulse*drive,swing=T.MathUtils.smoothstep(lift,.78,1);
  const phase=8.9*t+.32*Math.sin(6*t),c=Math.cos(phase),s=Math.sin(phase);
  const lean=swing*(split ? .104 : .20);
  const floor=drive*(.038+.033*Math.sin(15*t));
  const dy=split ? floor+.268*lift : floor+(.308-floor)*lift;
  const radius=swing*(split ? .143 : .078);
  const drift=phase*1.64;
  const r=(.62-.2*split)*Math.sin(lean);
  const dx=radius*Math.cos(drift)-r*c,dz=radius*Math.sin(drift)-r*s;
  const free=gems.slice(split),pin=base.clone();
  pin.y+=split*.4;
  if(split)motion.translate(gems.slice(0,split),up,floor);
  motion.translate(free,[dx,dy,dz],Math.hypot(dx,dy,dz));
  motion.rotate(free,pin.toArray(),[s,0,-c],T.MathUtils.radToDeg(lean));
  for(const [i,ref] of gems.entries()){
   const spin=[310,-445,570][i]*t%360;
   motion.rotate([ref],base.toArray(),up,spin);
  }
 }
 register({name:'扭蛋机彩珠',refs:gems,triggers:[],pose,visibility:follow,reset,
  get moved(){return !!drive}});
}

// Three real can/lid pairs share one chute. Once a can is taken it stays
// on the pavement, and only the remaining stack advances by one pitch.
function installDrinkMachine({register,parts,unit,still,refresh}){
 const cans=[[124,123],[51,50],[999,998]];
 const body=[0,576,...Array.from({length:39},(_,i)=>632+i),859,860,865,866,867,873,874,875,876,877];
 const at=ref=>parts.get(ref).position.clone().divideScalar(unit);
 const pitch=at(50).y-at(123).y;
 const centers=cans.map(([,lid])=>{const p=at(lid);p.y-=pitch/2;return p.toArray()});
 const trayY=at(576).y+.5,streetY=at(577).y+.2+pitch/2;
 const x=[1,0,0],y=[0,1,0],z=[0,0,1];
 const ease=t=>t*t*(3-2*t);
 const phase=(v,a,b)=>ease(Math.max(0,Math.min(1,(v-a)/(b-a))));
 let taken=0,feed=0,carry=0,waiting=false,frame=0;
 function animate(ms,draw,finish){
  const start=performance.now();
  function tick(now){
   const t=still?.matches?1:Math.min(1,Math.max(0,(now-start)/ms));
   draw(t);
   frame=t<1?requestAnimationFrame(tick):0;
   if(t===1){finish();labels()}
   refresh();
  }
  tick(start);
 }
 function dispense(){
  if(frame||waiting||taken===cans.length)return;
  animate(1350,t=>{feed=t},()=>{waiting=true});
 }
 function collect(again){
  if(frame||!waiting)return;
  animate(520,t=>{carry=t},()=>{
   taken++;waiting=false;feed=carry=0;
   if(again)dispense();
  });
 }
 function reset(){
  if(frame)cancelAnimationFrame(frame);
  frame=taken=feed=carry=0;waiting=false;labels();
 }
 function operate(){
  if(frame)return;
  if(waiting)collect(true);
  else if(taken===cans.length){reset();refresh()}
  else dispense();
 }
 const machine=register({
  name:'饮料机',menuLabel:'饮料机 ▶',refs:body,play:operate,reset,
  get moved(){return !!(frame||taken||feed)},
  pose(motion){
   const pull=phase(feed,0,.16),push=phase(feed,.18,.36),back=phase(feed,.46,.64);
   motion.translate([0],z,-.52*pull+1.04*push-.52*back);
  }
 });
 const drinks=cans.map((refs,i)=>register({
  name:'饮料',refs,
  play(){if(waiting&&i===taken)collect(false);else operate()},
  pose(motion){
   const pivot=centers[i];
   if(i>taken){motion.translate(refs,y,-pitch*(taken+phase(feed,.41,.62)));return}
   const t=i<taken?1:feed,c=i<taken?1:carry;
   const lower=phase(t,.07,.24),push=phase(t,.21,.37),drop=phase(t,.36,.68);
   const tip=phase(t,.45,.68),roll=phase(t,.66,1),clear=phase(c,0,.36),stand=phase(c,.3,.85);
   const height=centers[0][1]-.65*lower;
   const level=height+(trayY-height)*drop+(streetY-trayY)*stand+.8*Math.sin(Math.PI*c);
   motion.translate(refs,x,(i-1)*1.18*phase(c,.38,.88));
   motion.translate(refs,y,level-pivot[1]);
   motion.translate(refs,z,.92*push-.86*drop-2.02*roll-1.7*clear-.46*stand);
   // Roll about the can's long axis, then stand it up beyond the opening.
   motion.rotate(refs,pivot,z,90*(tip-stand));
   motion.rotate(refs,pivot,y,240*roll+120*stand);
  }
 }));
 function labels(){
  const left=cans.length-taken-Number(waiting);
  machine.name=left?'饮料机 · 余 '+left+' 罐':waiting?'饮料机 · 收取最后一罐':'饮料机 · 点击补货';
  if(machine.button)machine.button.title=machine.name;
  drinks.forEach((g,i)=>{g.name=waiting&&i===taken?'收取饮料':machine.name});
 }
 labels();
}
