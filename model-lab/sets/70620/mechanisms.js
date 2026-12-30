function installSetMechanisms(ctx){
 installCityElevator(ctx);
 installSushiConveyor(ctx);
 installCrabGrill(ctx);
 installMoviePosters(ctx);
 installCashMachine(ctx);
}

// Book 2, steps 48–61 and 151–152. The six-stud blade fills the one-plate
// gap beneath the magazine until the elastic pulls it all the way back.
function installCashMachine({register,parts,room,unit,makeRope,axisLineParam,still,refresh}){
 const slide=[4847,4848,4849,4850,4851];
 const notes=[4931,165,4859,17,163,4846,4926,29,157,4845,28,160,11];
 const at=ref=>parts.get(ref).position;
 const pitch=(at(notes[1]).y-at(notes[0]).y)/unit;
 const width=2,stroke=3.58; // 4848 stops just short of the wall at X=8
 const exit=(at(2044).x+unit-at(notes[0]).x)/unit;
 const tray=exit+1.45,drop=at(notes[0]).y/unit-pitch-at(2013).y/unit;
 const band=makeRope(room.get('street').node,unit,'取款机回位橡皮筋',.055);
 const fixed=at(2229).x/unit+1,roller=at(4850).x/unit;
 const y=at(4850).y/unit-.2,z=at(4850).z/unit;
 let drawn=-1;
 function elastic(distance){
  if(!band||drawn===distance)return;
  drawn=distance;
  band.start();
  for(const side of [1,-1]){
   const x=side===1?roller+distance:fixed;
   for(let i=0;i<=24;i++){
    const a=Math.PI*(i/24-.5);
    band.point(x+side*1.055*Math.cos(a),y,z+side*1.055*Math.sin(a));
   }
  }
  band.point(roller+distance,y,z-1.055);
  band.finish();
 }
 if(band)band.line.material.color.setHex(0xc91420);

 // The imported bills are plain green 3069b tiles. Keep the value marking
 // on each tile, sharing a single transparent print across the whole stack.
 if(typeof document!=='undefined'){
  const paper=document.createElement('canvas');
  paper.width=256;paper.height=128;
  const ink=paper.getContext('2d');
  ink.fillStyle=ink.strokeStyle='#103728';ink.lineWidth=6;
  ink.strokeRect(7,7,242,114);
  for(const x of [28,228])for(const y of [28,100]){
   ink.beginPath();ink.arc(x,y,10,0,2*Math.PI);ink.fill();
  }
  ink.font='bold 72px Georgia,serif';ink.textAlign='center';ink.fillText('100',128,88);
  const map=new T.CanvasTexture(paper);map.colorSpace=T.SRGBColorSpace;
  const print=new T.Mesh(new T.PlaneGeometry(1.84*unit,.86*unit),
   new T.MeshBasicMaterial({map,alphaTest:.4,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  print.rotation.x=-Math.PI/2;print.position.y=.002*unit;
  print.userData.stickerPlane=true;
  for(const ref of notes)parts.get(ref).add(print.clone());
 }

 // 'stored' counts notes collected beside the outlet. Only the lowest
 // uncollected note can be driven. A short manual stroke leaves it in place.
 let stored=0,waiting=false,frame=0,travel=0,feed=0,fall=0,settle=0,carry=0;
 const ease=t=>t*t*(3-2*t);
 const part=(t,a,b)=>Math.max(0,Math.min(1,(t-a)/(b-a)));
 function animate(ms,draw,finish){
  const start=performance.now();
  function tick(now){
   const t=still?.matches?1:part(now,start,start+ms);
   draw(t);
   if(t===1){frame=0;finish();labels()}
   else frame=requestAnimationFrame(tick);
   refresh();
  }
  tick(start);
 }
 function dispense(){
  if(stored===notes.length||waiting||frame)return;
  const start=travel,prior=feed,press=360*(1-start/stroke);
  animate(press+480,t=>{
   const ms=t*(press+480),back=part(ms,press+45,press+305);
   // Accelerate the blade, then let the bill coast beyond the blade tip.
   const u=press?part(ms,0,press):1;
   travel=(start+(stroke-start)*u*u*(2-u))*(1-ease(back));
   const coast=part(ms,press,press+175);
   feed=Math.max(prior,travel,ms>=press?stroke+(tray-stroke)*coast*(2-coast):0);
   fall=part(ms,press+168,press+340)**2;
   settle=part(ms,press+305,press+480)**2;
  },()=>{travel=0;feed=tray;fall=settle=1;waiting=true});
 }
 function collect(again){
  if(frame||!waiting)return;
  animate(530,t=>{carry=t},()=>{
   stored++;waiting=false;
   feed=fall=settle=carry=0;
   if(again)dispense();
  });
 }
 function operate(){
  if(waiting)collect(true);
  else if(stored===notes.length){atm.program.reset();refresh()}
  else dispense();
 }
 const atm=register({
  name:'自动取款机',refs:[2035,2040,2044,3018],
  get moved(){return !!(frame||stored||travel||feed)},
  play:operate,
  pose(){},
  reset(){
   if(frame)cancelAnimationFrame(frame);
   stored=frame=travel=feed=fall=settle=carry=0;waiting=false;labels();
  }
 });
 register({
  name:'取款机推杆',refs:slide,
  pose(motion){motion.translate(slide,[1,0,0],travel);elastic(travel)},
  visibility(){if(band)band.line.visible=parts.get(4850).visible},
  startDrag(hit,event,ray){
   if(frame||waiting||stored===notes.length)return null;
   const origin=hit.point,axis=origin.clone().set(1,0,0);
   if(hit.part?.parent)axis.transformDirection(hit.part.parent.matrixWorld);
   const start=axisLineParam(ray,origin,axis);
   let moved=false;
   return {
    move(next,line){
     const distance=(axisLineParam(line,origin,axis)-start)/unit;
     if(!moved&&Math.abs(distance)<.04)return;
     moved=true;
     // Once the bill clears the stack, finish the stroke on release.
     travel=Math.max(feed>=width?feed:0,Math.min(stroke,distance));
     feed=Math.max(feed,travel);refresh();
    },
    end(){
     if(!moved||feed>=width){dispense();return}
     const from=travel;
     animate(240,t=>{travel=from*(1-ease(t))},()=>{});
    }
   };
  }
 });
 const cash=register({
  name:'钞票',refs:notes,
  play(){if(waiting)collect(false);else operate()},
  pose(motion){
   for(let i=0;i<notes.length;i++){
    const ref=[notes[i]];
    if(i<stored){
     motion.translate(ref,[1,0,0],tray);
     motion.translate(ref,[0,1,0],-drop);
     motion.translate(ref,[0,0,1],-1.6);
    }else if(i===stored){
     const lift=(stored*pitch+.48)*ease(part(carry,0,.35))-.48*part(carry,.72,1)**2;
     motion.translate(ref,[1,0,0],feed);
     motion.translate(ref,[0,1,0],lift-stored*pitch-drop*fall);
     motion.translate(ref,[0,0,1],-1.6*ease(part(carry,.35,.72)));
    }else motion.translate(ref,[0,1,0],-(stored+settle)*pitch);
   }
  }
 });
 function labels(){
  const left=notes.length-stored-Number(waiting);
  atm.name=left?'自动取款机 · 余 '+left+' 张':waiting?'收取最后一张':'钞仓已空 · 重新装钞';
  cash.name=waiting?'收取钞票':left?'钞票 · 继续取款':'重新装钞';
 }
 labels();
}

// Book 2, steps 145–150. Press the round sign to eject the horizontal
// stack. The four 60803 panels carry their own decals through the exchange.
function installMoviePosters({register,parts,unit,still,refresh}){
 const lever=[4531,4532,4533,4534,4535,4536,4537,4538];
 const refs=[4765,4767,188,4766],art=[40,51,37,41];
 const position=ref=>{
  const p=parts.get(ref).position;
  return [p.x/unit,p.y/unit,p.z/unit];
 };
 const pivot=position(4531),tip=position(4535),axis=[0,0,1];
 // Each pose is [centre X, Y, Z, rotation from portrait]. The part origin
 // is at the top edge, 65.75 LDraw units from the centre of the print.
 const home=refs.map((ref,i)=>{
  const p=position(ref);
  p[i?0:1]+=(i?1:-1)*65.75/20;
  return [...p,i?90:0];
 });
 const [front,...stack]=home,clearX=-21.35,press=39;
 // Step 150 closes the left stop to match the fixed right stop. The GLB
 // shows step 149, with the bar pointing out to the left for loading.
 const stopRefs=[4197,4198,4199],stopPivot=position(4197);
 const clearance=front[0]-1.8125-(stopPivot[0]+.2); // panel edge to bar surface
 let stopAngle=90;
 const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 function ease(t,start,end){
  const u=Math.max(0,Math.min(1,(t-start)/(end-start)));
  return u*u*(3-2*u);
 }
 function push(degrees){
  // Leftmost edge of the lower half-bush, relative to the resting stack.
  const a=degrees*Math.PI/180;
  const x=tip[0]-pivot[0]-.45,y=tip[1]-pivot[1]-.25;
  return x*(Math.cos(a)-1)+y*Math.sin(a);
 }
 // The user would take the panels out by hand. Clear the housing before
 // turning them upright, then separate them for individual picking.
 function spread(i,t){
  const [x,y,z]=stack[i],out=x+push(press*ease(t,0,.22));
  const pull=ease(t,.22,.52),turn=ease(t,.52,.75),fan=ease(t,.75,1);
  return [out+(clearX-out)*pull+(i-1)*4.25*fan,
          y+(front[1]-y)*turn,z+(14.1+i*.32-z)*turn,90*(1-turn)];
 }
 let slots=refs.slice(),poses=home,angle=0,open=false,frame=0;
 function deploy(t){
  angle=-press*ease(t,0,.22);
  poses=[front,...stack.map((_,i)=>spread(i,t))];
 }
 function exchange(pick,t){
  // Keep the outgoing panel in the front rails. Move the chosen one
  // around it on the outside, and leave a gap at its old stack depth.
  const depth=ease(t,0,.18),slide=ease(t,.18,.48),enter=ease(t,.48,.65);
  const seat=ease(t,.65,1);
  const exit=[clearX,front[1],front[2],0];
  poses=[mix(mix(front,exit,slide),spread(pick,.52),seat)];
  for(let i=0;i<3;i++){
   const p=spread(i,1),chosen=i===pick;
   const lane=chosen?15.5:front[2]+(i-pick)*.36;
   p[2]+=(lane-p[2])*depth;
   p[0]+=((chosen?-16.1:clearX)-p[0])*slide;
   if(chosen)p[2]+=(front[2]-p[2])*enter;
   poses.push(mix(p,chosen?front:spread(i,.52),seat));
  }
 }
 function run(duration,draw,finish){
  const begin=performance.now();
  function tick(now){
   const t=still?.matches?1:Math.max(0,Math.min(1,(now-begin)/duration));
   draw(t);
   if(t===1){frame=0;finish();labels()}
   else frame=requestAnimationFrame(tick);
   refresh();
  }
  tick(begin);
 }
 function select(ref){
  if(frame)return;
  const slot=slots.indexOf(ref);
  if(!open||slot<=0){
   run(1050,t=>deploy(open?1-t:t),()=>{open=!open});
   return;
  }
  if(stopAngle!==0){
   // The rear slot is independent. Only the displayed panel runs into
   // the bar. Show the available play without changing the chosen slots.
   run(380,t=>{
    const travel=ease(t,0,.35)-ease(t,.5,1);
    poses[0]=[front[0]-clearance*travel,...front.slice(1)];
   },()=>{poses[0]=front});
   return;
  }
  run(1950,t=>{
   if(t<.68)exchange(slot-1,t/.68);
   else{
    deploy(.52*(1-t)/.32);
    [poses[0],poses[slot]]=[poses[slot],poses[0]];
   }
  },()=>{
   [slots[0],slots[slot]]=[slots[slot],slots[0]];
   open=false;deploy(0);
  });
 }
 const stop=register({
  name:'海报限位杆',refs:stopRefs,
  get moved(){return stopAngle!==90},
  pose(motion){motion.rotate(stopRefs,stopPivot,[0,1,0],stopAngle)},
  play(){
   if(frame)return;
   const from=stopAngle,to=from===0?90:0;
   run(300,t=>{stopAngle=from+(to-from)*ease(t,0,1)},()=>{stopAngle=to});
  }
 });
 const sign=register({
  name:'电影海报',refs:lever,
  get moved(){return !!frame||open||slots.some((ref,i)=>ref!==refs[i])},
  pose(motion){motion.rotate(lever,pivot,axis,angle)},
  play(){select(null)},
  reset(){
   if(frame)cancelAnimationFrame(frame);
   frame=0;slots=refs.slice();poses=home;angle=0;stopAngle=90;open=false;labels();
  }
 });
 // Separate groups keep the highlight on the actual choice, even after
 // a former spare has become the front panel.
 const panels=refs.map((ref,i)=>register({
  name:'电影海报',refs:[ref],
  pose(motion){
   const p=poses[slots.indexOf(ref)],base=home[i];
   motion.translate([ref],[1,0,0],p[0]-base[0]);
   motion.translate([ref],[0,1,0],p[1]-base[1]);
   motion.translate([ref],axis,p[2]-base[2]);
   motion.rotate([ref],base.slice(0,3),axis,p[3]-base[3]);
  },
  play(){select(ref)}
 }));
 function labels(){
  stop.name=stopAngle?'打开海报限位杆':'合上海报限位杆';
  sign.name=open?'收回备用海报':'电影海报 · 按下招牌';
  panels.forEach((group,i)=>{
   if(!open)group.name='电影海报 · 选择画面';
   else if(refs[i]===slots[0])group.name='保留当前海报';
   else group.name=stopAngle?'请先打开左侧海报限位杆':'换上 '+art[i]+' 号海报';
  });
 }
 labels();
}

// Book 2, steps 28–35 and 42–46. The two crabs sit on opposite faces
// of the same spindle. The lid has its own hinge behind the spindle.
function installCrabGrill({register,parts,unit,room,makeRope,still,refresh}){
 const spindle=[3732,3733,3734,3735,3736,3737,3738,3739,3740,3741,3742,
                3743,3744,3745,3746,3747,3748,4761,4927];
 const arm=[4317,4318,4319,4320,4321,4322];
 const lid=[197,199,200,201,202,203,204,205,206,208,209,4200,4201,4202,4203,4204];
 const point=ref=>{
  const {x,y,z}=parts.get(ref).position;
  return [x/unit,y/unit,z/unit];
 };
 const shaft=point(3738),hinge=point(206),pin=point(4316),hook=point(4322),anchor=point(4529);
 const axis=[1,0,0],rad=Math.PI/180;
 const band=makeRope(room.get('street').node,unit,'烤炉压杆橡皮筋',.055);
 if(band)band.line.material.color.setHex(0xc91420);

 // Step 44. The GLB omits the elastic. Trace the outer tangents and contact
 // arcs around the two posts and the cam lobe when it presses into the strand.
 function wrapBand(tilt,lobes){
  if(!band)return;
  const dy=hook[1]-pin[1],dz=hook[2]-pin[2],c=Math.cos(tilt),s=Math.sin(tilt);
  const top=[hook[0]-.12,pin[1]+c*dy+s*dz,pin[2]+c*dz-s*dy,.255];
  const bottom=[...anchor,.40];
  const near=lobes[0][2]>lobes[1][2]?lobes[0]:lobes[1];
  band.start();
  for(let i=0;i<=128;i++){
   const a=(i%128)*Math.PI/64,y=Math.cos(a),z=Math.sin(a);
   const reach=p=>p[1]*y+p[2]*z+p[3];
   let p=reach(top)>reach(bottom)?top:bottom;
   if(z<0&&reach(near)>reach(p))p=near;
   band.point(p[0],p[1]+p[3]*y,p[2]+p[3]*z);
  }
  band.finish();
 }
 let lastAngle;
 function follower(angle){
  const s=Math.sin(angle*rad),c=Math.cos(angle*rad);
  const lobes=[-1,1].map(side=>[hook[0]-.16,shaft[1]-side*s,shaft[2]+side*c,.505]);
  // The ends of 3744 are one stud from the shaft. The follower's smooth
  // tile 4319 extends .5 below the beam. Subtract the .45 cam radius too.
  let tilt=0;
  for(const p of lobes){
   const y=p[1]-pin[1],z=p[2]-pin[2];
   tilt=Math.max(tilt,Math.atan2(y,z)-Math.asin((2-.5-.45)/Math.hypot(y,z)));
  }
  if(lastAngle!==angle){wrapBand(tilt,lobes);lastAngle=angle}
  return tilt/rad;
 }

 function joint(){
  let angle=0,frame=0;
  function stop(){if(frame)cancelAnimationFrame(frame);frame=0}
  return {
   get angle(){return angle},
   get moved(){return !!frame||angle!==0},
   set(value){stop();angle=value;refresh()},
   to(target,ms){
    stop();
    const start=angle,begin=performance.now();
    const tick=now=>{
     const t=still?.matches?1:Math.min(1,Math.max(0,(now-begin)/ms));
     angle=t===1?target%360:start+(target-start)*t*t*(3-2*t);
     frame=t===1?0:requestAnimationFrame(tick);
     refresh();
    };
    tick(begin);
   },
   stop,
   reset(){stop();angle=0}
  };
 }
 const flip=joint(),cover=joint();
 register({
  name:'螃蟹烤炉',refs:[...spindle,...arm],
  get moved(){return flip.moved},
  pose(motion){
   motion.rotate(spindle,shaft,axis,flip.angle);
   motion.rotate(arm,pin,axis,-follower(flip.angle));
  },
  visibility(){if(band)band.line.visible=parts.get(4322).visible},
  startDrag(hit,event){
   flip.stop();
   const start=flip.angle,x=event.clientX;
   let dragged=false;
   return {
    move(next){
     const dx=next.clientX-x;
     if(!dragged&&Math.abs(dx)<4)return;
     dragged=true;
     flip.set(start+dx*1.5);
    },
    end(){
     // The rubber band pulls the arm down past the cam's high point
     // (about 70 degrees from horizontal), seating the next face.
     const seat=Math.floor((flip.angle+110)/180)*180;
     flip.to(dragged?seat:seat+180,dragged?220:620);
    }
   };
  },
  reset:flip.reset
 });
 // The imported lid is already 16.19 degrees ajar. Stop before the rear wall.
 const closed=16.189,open=closed-50;
 register({
  name:'烤炉盖',refs:lid,
  get moved(){return cover.moved},
  pose(motion){motion.rotate(lid,hinge,axis,cover.angle)},
  play(){cover.to(cover.angle<(closed+open)/2?closed:open,360)},
  reset:cover.reset
 });
}

// Book 2, steps 204–212. The red 16-tooth gear turns freely on pin 147.
function installCityElevator({register,parts,unit,refresh,transmission,axisLineParam,still}){
 const car=Array.from({length:23},(_,i)=>134+i);
 const gear=parts.get(156).position;
 const pivot=[gear.x/unit,gear.y/unit,gear.z/unit];
 const y=ref=>parts.get(ref).position.y/unit;
 // The underside of 150 rests on the lower stop. At the top the standing
 // plates are level with the roof deck and the pinion is still on rack 1364.
 const bottom=y(1696)+.5-(y(150)-1.6),top=y(407)-y(143);
 // Both 92589 gratings are horizontal. Their origins sit half a plate
 // below the walking surface. Match the top of the car's 15573 plates.
 const landing=ref=>y(ref)+.2-y(143);
 const floors=[bottom,landing(4447),landing(4294),top];
 const perTurn=16*.4; // ten pitches per four-stud rack
 let lift=0,direction=1,run=0;
 function set(value){
  lift=Math.max(bottom,Math.min(top,value));
  refresh();
 }
 function stop(){if(run)cancelAnimationFrame(run);run=0}
 function travel(to){
  if(run)return;
  const from=lift,start=performance.now(),duration=still?.matches?0:Math.max(240,Math.abs(to-from)*520);
  function tick(now){
   const t=duration?T.MathUtils.clamp((now-start)/duration,0,1):1;
   set(t===1?to:from+(to-from)*t*t*(3-2*t));
   run=t<1?requestAnimationFrame(tick):0;
  }
  tick(start);
 }
 function nextFloor(){
  if(run)return;
  const eps=1e-4;
  if(lift>=top-eps)direction=-1;
  else if(lift<=bottom+eps)direction=1;
  const candidates=direction>0?floors.filter(v=>v>lift+eps):floors.filter(v=>v<lift-eps);
  if(!candidates.length){direction*=-1;return nextFloor()}
  const target=direction>0?Math.min(...candidates):Math.max(...candidates);
  travel(target);
 }
 register({
  name:'垂直电梯',refs:car,modules:['street','fashion','sushi'],clickAction:true,
  get moved(){return Math.abs(lift)>1e-9||!!run},
  pose(motion){
   motion.translate(car,[0,1,0],lift);
   // The fixed rack touches the +X side, so upward travel turns about -Z.
   motion.rotate([156],pivot,[0,0,1],transmission.turn(-lift,perTurn));
  },
  play:nextFloor,
  startDrag(hit,event,ray){
   if(run)return null;
   const origin=hit.point,up=origin.clone().set(0,1,0);
   const base=lift,start=axisLineParam(ray,origin,up);
   let dragged=false;
   return {move(next,line){
    const delta=(axisLineParam(line,origin,up)-start)/unit;
    if(!dragged&&Math.abs(delta)<.04)return;
    dragged=true;
    const value=Math.max(bottom,Math.min(top,base+delta));
    if(value!==lift){direction=value>lift?1:-1;set(value)}
   },end(){if(!dragged)nextFloor()}};
  },
  reset(){stop();lift=0;direction=1}
 });
}

// 70620, book 3, steps 108–115. Coordinates below are assembled studs.
function installSushiConveyor({register,parts,unit,refresh}){
 const drive=[4712,4713,4714,4715,4716,4717,4718];
 // Each row is one hinge pin with its bush and, where present, the complete
 // plate of sushi. Each link connects the corresponding pin to the next one.
 const pins=[
  [4863],[4864,4884,4920,4921,4922,4923,4924,4925],[4867],[4868,4885],
  [4871],[4872,4886],[4875],[4877,4887,12,13,14],[4881],[4889,4897],
  [4892],[4910,4916],[4908,4853,4854,4855,4856,4857,4858],[4909,4915],
  [4904],[4905,4914],[4900],[4901,4913,4917,4918,4919],[4896],[4895,4912],
  [4883],[4879,4888]
 ];
 const links=[4862,4865,4866,4869,4870,4873,4874,4882,4880,4893,4891,
              4911,4907,4906,4903,4902,4899,4898,4894,4890,4878,4876];
 const point=ref=>{
  const p=parts.get(ref).position;
  return {x:p.x/unit,z:p.z/unit};
 };
 const origin=point(4718),axis=[0,1,0],count=pins.length;
 const rest=pins.map(row=>point(row[0]));
 const next=i=>(i+1)%count;
 const length=rest.map((p,i)=>Math.hypot(p.x-rest[next(i)].x,p.z-rest[next(i)].z));
 // Interpolate between actual pin locations. A short constraint solve keeps
 // the two holes in each rigid link seated, including halfway round a bend.
 function path(phase){
  const step=Math.floor(phase),t=phase-step;
  const at=i=>rest[(i+step+count)%count];
  function blend(a,b,c,d){
   return b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(3*(b-c)+d-a)));
  }
  const out=rest.map((_,i)=>{
   const a=at(i-1),b=at(i),c=at(i+1),d=at(i+2);
   return {x:blend(a.x,b.x,c.x,d.x),z:blend(a.z,b.z,c.z,d.z)};
  });
  for(let pass=0;pass<12;pass++){
   for(let i=0;i<count;i++){
    const a=out[i],b=out[next(i)],x=b.x-a.x,z=b.z-a.z;
    const s=.5*(1-length[i]/Math.hypot(x,z));
    a.x+=x*s;a.z+=z*s;b.x-=x*s;b.z-=z*s;
   }
  }
  return out;
 }
 const heading=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
 const mid=(a,b)=>({x:(a.x+b.x)/2,z:(a.z+b.z)/2});
 let travel=0;
 register({
  name:'回转寿司台',refs:[...drive,...pins.flat(),...links],modules:['sushi'],
  get moved(){return Math.abs(travel)>1e-9},
  get loopLength(){return count},
  get travel(){return travel},
  pose(motion){
   // Four arms on 4718 drive the bushes on alternate pins. Positive travel
   // moves the right run towards +Z, hence the negative Y rotation.
   motion.rotate(drive,[origin.x,0,origin.z],axis,-45*travel);
   const phase=((travel%count)+count)%count;
   const current=path(phase);
   function move(refs,a,b,angle){
    // The player post-multiplies, so rotate around the assembled pivot.
    motion.translate(refs,[1,0,0],b.x-a.x);
    motion.translate(refs,[0,0,1],b.z-a.z);
    motion.rotate(refs,[a.x,0,a.z],axis,angle*180/Math.PI);
   }
   for(let i=0;i<count;i++){
    const prev=(i+count-1)%count,j=next(i);
    const a=rest[i],b=rest[j],p=current[i],q=current[j];
    move(pins[i],a,p,heading(current[prev],q)-heading(rest[prev],b));
    move([links[i]],mid(a,b),mid(p,q),heading(p,q)-heading(a,b));
   }
  },
  startDrag(hit,e){
   const x=e.clientX,start=travel;
   return {move(next){travel=start+(next.clientX-x)*.025;refresh()},end(){refresh()}};
  },
  reset(){travel=0}
 });
}
