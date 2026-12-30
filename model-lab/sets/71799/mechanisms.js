// 71799, book 1, steps 305–307, 316–317, 341 and 362.
function installSetMechanisms(ctx){
 const root=ctx.ui||document;
 const {parts,unit,register,refresh,ready,still,axisLineParam}=ctx;
 const pos=id=>parts.get(id).position.clone().divideScalar(unit);
 const input=[1965,1966,1684,1685,1686,1687],output=[1681,1682,1683,1688,1689];
 const table=Array.from({length:14},(_,i)=>1718+i);
 const z=[0,0,1],y=[0,1,0],limit=80;
 const spindle=pos(1684),crank=pos(1681),pin=pos(1689),slider=pos(1726);
 const bearing=v=>Math.atan2(v.y,v.x);
 const initial=bearing(slider.clone().sub(pin));
 // Exact 2-stud hole spacing. Stay on the upper branch before dead centre.
 function solve(deg){
  const u=pin.clone().sub(crank).applyAxisAngle(V(...z),T.MathUtils.degToRad(deg)).add(crank);
  const gap=slider.x-u.x,rise=Math.sqrt(4-gap*gap);
  return {u,height:u.y+rise-slider.y,angle:T.MathUtils.radToDeg(Math.atan2(rise,gap)-initial)};
 }
 const lower=solve(0).height,upper=solve(limit).height;
 function inverse(h){
  if(h<=lower)return 0;
  if(h>=upper)return limit;
  let lo=0,hi=limit;
  for(let i=0;i<24;i++){
   const mid=(lo+hi)/2;
   if(solve(mid).height<h)lo=mid;else hi=mid;
  }
  return (lo+hi)/2;
 }
 const ui=name=>root.getElementById('lift71799-'+name);
 const sliderUI=ui('angle'),status=ui('state'),note=ui('note');
 const up=ui('up'),down=ui('down'),stop=ui('stop'),initialNote=note.textContent;
 let at=0,frame=0,destination=limit,joined=true;
 function panel(){
  sliderUI.value=at;sliderUI.disabled=!joined;
  up.disabled=!joined||at===limit||!!frame&&destination===limit;
  down.disabled=!joined||at===0||!!frame&&destination===0;
  stop.disabled=!frame;
  status.textContent=!joined?'已分离':Number(at.toFixed(1))+'° · '+(solve(at).height-lower).toFixed(3)+' 格';
  note.textContent=joined?initialNote:'装回车站并退出单独查看后即可操作。';
 }
 function pause(){
  if(frame)cancelAnimationFrame(frame);
  frame=0;
 }
 function set(value){
  at=T.MathUtils.clamp(value,0,limit);
  panel();refresh();
 }
 function run(to){
  if(!ready()||!joined)return;
  pause();
  const from=at,start=performance.now(),ms=still.matches?0:Math.abs(to-from)*17;
  destination=to;
  function step(now){
   const t=ms?T.MathUtils.clamp((now-start)/ms,0,1):1;
   frame=t<1?requestAnimationFrame(step):0;
   set(t===1?to:from+(to-from)*t*t*(3-2*t));
  }
  step(start);
 }
 function toggle(){
  run(at===limit?0:at===0?limit:destination===limit?0:limit);
 }
 function reset(){
  pause();at=0;destination=limit;panel();
 }
 register({
  name:'上站小升降台',modules:['station'],
  refs:[...input,...output,...table,1690],
  triggers:[1965,1966,1718,1719,1720,1721,1722,1727,1728,1729,1730,1731],
  get moved(){return at!==0||!!frame},
  reset,link(ok){joined=ok;panel()},
  pose(motion){
   if(at===0)return;
   motion.rotate(input,spindle.toArray(),z,-at);
   motion.rotate(output,crank.toArray(),z,at);
   const {u,height,angle}=solve(at);
   motion.translate(table,y,height);
   const shift=u.sub(pin);
   if(shift.lengthSq()>1e-16)motion.translate([1690],shift.toArray(),shift.length());
   motion.rotate([1690],pin.toArray(),z,angle);
  },
  play:toggle,
  startDrag(hit,e,ray){
   if(!joined||!ready())return null;
   const wheel=input.includes(Number(hit.part.userData.ref));
   const part=parts.get(1965),origin=wheel?part.getWorldPosition(V()):hit.point.clone();
   const axis=V(...(wheel?z:y)).transformDirection(part.parent.matrixWorld);
   const plane=new T.Plane().setFromNormalAndCoplanarPoint(axis,hit.point);
   const arm=hit.point.clone().sub(origin).projectOnPlane(axis);
   const canTurn=Math.abs(ray.direction.dot(axis))>.08&&arm.length()>.1*unit;
   if(wheel&&!canTurn)return null;
   const start=axisLineParam(ray,origin,axis,hit.point),base=solve(at).height;
   let dragged=false;
   return {
    move(next,line){
     if(!joined)return;
     if(!dragged&&Math.hypot(next.clientX-e.clientX,next.clientY-e.clientY)<4)return;
     dragged=true;pause();
     let value=at;
     if(wheel){
      if(canTurn){
       const pt=line.intersectPlane(plane,V());
       if(!pt)return;
       pt.sub(origin).projectOnPlane(axis);
       if(pt.length()<.05*unit)return;
       const angle=Math.atan2(axis.dot(arm.clone().cross(pt)),arm.dot(pt));
       arm.copy(pt);value-=T.MathUtils.radToDeg(angle);
      }
     }else value=inverse(base+(axisLineParam(line,origin,axis,hit.point)-start)/unit);
     if(value!==at)destination=value>at?limit:0;
     set(value);
    },
    end(){if(!dragged&&joined)toggle()}
   };
  }
 });
 up.onclick=()=>run(limit);down.onclick=()=>run(0);
 stop.onclick=()=>{pause();panel()};
 sliderUI.oninput=()=>{
  if(!joined||!ready()){panel();return}
  pause();destination=+sliderUI.value>at?limit:0;set(+sliderUI.value);
 };
 panel();
 // A02: Borg shop vertical guide platform with a physical limit arm.
 // The elevator cannot hover. A click always completes the full travel.
 const guideUI=name=>root.getElementById('guide71799-'+name);
 const guideToggleUI=guideUI('toggle'),guideStatus=guideUI('state'),guideNote=guideUI('note');
 const guidePieces=Array.from({length:15},(_,i)=>2181+i),guideLimit=9.6;
 const guideArm=2046,guidePivot=pos(2047),guideOpen=60,guideLift=9.95;
 let guideAt=0,guideArmAt=0,guideFrame=0,guideJoined=true,guideDirection=1;
 function guidePanel(){
  guideToggleUI.disabled=!guideJoined||!!guideFrame;
  guideStatus.textContent=!guideJoined?'已分离':guideFrame?(guideDirection>0?'上升中':'下降中'):guideAt>0?'上层支承':'一楼';
  guideNote.textContent=guideJoined?'点击一次完成往返：限位打开、平台通过、限位支承。不能悬停。':'装回车站并退出单独查看后即可操作。';
 }
 function guidePause(){if(guideFrame)cancelAnimationFrame(guideFrame);guideFrame=0}
 function guideSet(h,a){guideAt=h;guideArmAt=a;guidePanel();refresh()}
 function guideAnimate(segments,done){
  guidePause();let n=0,start=performance.now();guideFrame=1;
  function step(now){
   const seg=segments[n],t=seg.ms?T.MathUtils.clamp((now-start)/seg.ms,0,1):1,e=t*t*(3-2*t);
   guideSet(seg.h0+(seg.h1-seg.h0)*e,seg.a0+(seg.a1-seg.a0)*e);
   if(t>=1){n++;if(n>=segments.length){guideFrame=0;done?.();guidePanel();return}start=now}
   guideFrame=requestAnimationFrame(step);
  }
  guideFrame=requestAnimationFrame(step);
 }
 function guideUp(){
  if(!guideJoined||guideFrame)return;
  guideDirection=1;
  guideAnimate([
   {h0:0,h1:7.8,a0:0,a1:0,ms:380},
   {h0:7.8,h1:9.0,a0:0,a1:guideOpen,ms:360},
   {h0:9.0,h1:guideLimit,a0:guideOpen,a1:guideOpen,ms:180},
   {h0:guideLimit,h1:guideLimit,a0:guideOpen,a1:0,ms:220}
  ]);
 }
 function guideDown(){
  if(!guideJoined||guideFrame)return;
  guideDirection=-1;
  guideAnimate([
   {h0:guideLimit,h1:guideLift,a0:0,a1:guideOpen,ms:240},
   {h0:guideLift,h1:0,a0:guideOpen,a1:guideOpen,ms:720},
   {h0:0,h1:0,a0:guideOpen,a1:0,ms:220}
  ]);
 }
 function guideToggle(){if(guideFrame)return;guideAt>0?guideDown():guideUp()}
 register({
  name:'博格长导轨升降台',modules:['station'],refs:[...guidePieces,guideArm],triggers:[2181,2182,2190,guideArm],
  get moved(){return guideAt!==0||guideArmAt!==0||!!guideFrame},
  reset(){guidePause();guideAt=0;guideArmAt=0;guideDirection=1;guidePanel()},
  link(ok){guideJoined=ok;guidePanel()},
  pose(motion){
   if(guideAt)motion.translate(guidePieces,[0,1,0],guideAt);
   if(guideArmAt)motion.rotate([guideArm],guidePivot.toArray(),[1,0,0],guideArmAt);
  },
  play:guideToggle
 });
 guideToggleUI.onclick=guideToggle;
 guidePanel();

 // Book 3, step 903. Swing into the shop, away from the lift.
 const doorButton=root.getElementById('door71799-toggle');
 const doorStatus=root.getElementById('door71799-state');
 const doorNote=root.getElementById('door71799-note'),doorHint=doorNote.textContent;
 const doorRefs=[4840,4841],doorPivot=pos(4840).toArray(),doorLimit=-90;
 let doorAt=0,doorFrame=0,doorDestination=0,doorJoined=true;
 function doorPanel(){
  doorButton.disabled=!doorJoined;
  doorButton.textContent=doorDestination===doorLimit?'关门':'开门';
  doorStatus.textContent=doorJoined?Math.round(-doorAt)+'°':'已分离';
  doorNote.textContent=doorJoined?doorHint:'装回博格商店并退出单独查看后即可操作。';
 }
 function doorPause(){
  if(doorFrame)cancelAnimationFrame(doorFrame);
  doorFrame=0;
 }
 function doorSet(value){
  doorAt=T.MathUtils.clamp(value,doorLimit,0);
  doorPanel();refresh();
 }
 function doorToggle(){
  if(!doorJoined||!ready())return;
  doorPause();
  const from=doorAt,to=doorDestination===doorLimit?0:doorLimit;
  doorDestination=to;
  const start=performance.now(),ms=still.matches?0:Math.abs(to-from)*5;
  function step(now){
   const t=ms?T.MathUtils.clamp((now-start)/ms,0,1):1;
   doorFrame=t<1?requestAnimationFrame(step):0;
   doorSet(t===1?to:from+(to-from)*t*t*(3-2*t));
  }
  step(start);
 }
 register({
  name:'博格侧玻璃门',modules:['store'],refs:doorRefs,
  get moved(){return doorAt!==0||!!doorFrame},
  reset(){doorPause();doorAt=doorDestination=0;doorPanel()},
  link(ok){doorJoined=ok;doorPanel()},
  pose(motion){motion.rotate(doorRefs,doorPivot,y,doorAt)},
  play:doorToggle,
  startDrag(hit,e,ray){
   if(!doorJoined||!ready())return null;
   const part=parts.get(4840),origin=part.getWorldPosition(V());
   const axis=V(...y).transformDirection(part.parent.matrixWorld);
   const plane=new T.Plane().setFromNormalAndCoplanarPoint(axis,hit.point);
   const arm=hit.point.clone().sub(origin).projectOnPlane(axis);
   if(arm.length()<.1*unit||Math.abs(ray.direction.dot(axis))<.025)return null;
   let dragged=false;
   return {
    move(next,line){
     if(!doorJoined||(!dragged&&Math.hypot(next.clientX-e.clientX,next.clientY-e.clientY)<4))return;
     const pt=line.intersectPlane(plane,V());
     if(!pt)return;
     pt.sub(origin).projectOnPlane(axis);
     if(pt.length()<.05*unit)return;
     dragged=true;doorPause();
     const delta=Math.atan2(axis.dot(arm.clone().cross(pt)),arm.dot(pt));
     arm.copy(pt);
     const value=T.MathUtils.clamp(doorAt+T.MathUtils.radToDeg(delta),doorLimit,0);
     if(value!==doorAt)doorDestination=value<doorAt?doorLimit:0;
     doorSet(value);
    },
    end(){if(!dragged&&doorJoined)doorToggle()}
   };
  }
 });
 doorButton.onclick=doorToggle;doorPanel();

 installWashroomDoor(ctx,pos);

 // A03 uses the vertical channel behind the karaoke wall, the gallery
 // gutter and the hollow pier. Never move the surrounding architecture.
 installMarketFlush(ctx,pos);
 installMarketBoat(ctx,pos);
}

// Book 3, step 1108. The hinge is the origin of 60616a. The handle
// and the door sticker follow the leaf, while frame 5927 stays fixed.
function installWashroomDoor({ui:root=document,register,refresh,ready,still,canvas},pos){
 const limit=60; // The lower corner reaches railing 5790 at about 64 degrees.
 const refs=[5928,5929],pivot=pos(5928).toArray();
 const button=root.getElementById('flush71799-door');
 const status=root.getElementById('flush71799-angle');
 let angle=0,target=0,frame=0,joined=true;
 function panel(){
  button.disabled=!joined;
  button.textContent=target===limit?'关门':'开门';
  status.textContent=joined?'门开度 '+Math.round(angle)+'°':'门已分离';
 }
 function stop(){
  cancelAnimationFrame(frame);frame=0;
 }
 function set(value){
  angle=T.MathUtils.clamp(value,0,limit);
  if(angle===0||angle===limit)target=angle;
  panel();refresh();
 }
 function toggle(){
  if(!joined||!ready())return;
  stop();
  const from=angle,to=target===limit?0:limit,start=performance.now();
  target=to;
  const duration=still.matches?0:Math.abs(to-from)*5;
  function tick(now){
   const t=duration?T.MathUtils.clamp((now-start)/duration,0,1):1;
   frame=t<1?requestAnimationFrame(tick):0;
   set(t===1?to:from+(to-from)*t*t*(3-2*t));
  }
  if(duration){panel();frame=requestAnimationFrame(tick)}
  else set(to);
 }
 register({
  name:'屋顶卫生间门',modules:['bar'],refs,
  get moved(){return angle!==0||!!frame},
  reset(){stop();angle=target=0;panel()},
  link(ok){joined=ok;panel()},
  pose(motion){motion.rotate(refs,pivot,[0,1,0],-angle)},
  play:toggle,
  startDrag(hit,e){
   if(!joined||!ready())return null;
   stop();
   const from=angle,to=target===limit?0:limit,begin=performance.now()+240;
   let held=false,dragged=false,lastX=e.clientX;
   // A stationary hold drives the door slowly until release. A horizontal
   // drag works even when looking straight through the doorway.
   function hold(now){
    if(now<begin){frame=requestAnimationFrame(hold);return}
    held=true;target=to;
    const travel=Math.min(Math.abs(to-from),(now-begin)*.06);
    frame=travel<Math.abs(to-from)?requestAnimationFrame(hold):0;
    set(from+Math.sign(to-from)*travel);
   }
   frame=requestAnimationFrame(hold);
   return {
    move(next){
     const dx=lastX-next.clientX;
     if(!joined||(!dragged&&Math.abs(dx)<4))return;
     stop();dragged=true;lastX=next.clientX;
     if(!dx)return;
     target=dx>0?limit:0;
     set(angle+dx*limit/Math.min(180,canvas.clientWidth*.4));
    },
    end(){
     stop();
     if(!held&&!dragged)toggle();
    }
   };
  }
 });
 button.onclick=toggle;panel();
}

// Book 3, steps 1089–1093, 1097 and 1102–1103. Times in ms, points
// at the tile centres in studs. Tilt turns the disc onto its edge.
// The second disc falls with the first, then waits for the throat to clear.
const flushDelay=220,flushEnd=2580;
function flushDisc(ms,index){
 const t=ms-index*flushDelay;
 const lerp=(a,b,u)=>a+(b-a)*u;
 const mix=(a,b,u)=>a.map((v,i)=>lerp(v,b[i],u));
 function through(keys,time){
  for(let i=1;i<keys.length;i++){
   const [next,...b]=keys[i], [prev,...a]=keys[i-1];
   if(time<=next)return mix(a,b,Math.max(0,(time-prev)/(next-prev)));
  }
  return keys[keys.length-1].slice(1);
 }
 const shaft=[23,29.55,-12.5001,0,0];
 if(ms<=240){
  const u=Math.max(0,(ms-90)/150);
  return [23,lerp(30.2+index*.4,29.08+index*.47,u*u),-12.5001,0,0];
 }
 const slope=Math.tan(Math.PI/20);
 // 4643–4647 form a 9 degree gutter. The middle tile has a higher lip.
 const rail=x=>16.04+slope*x+.052*Math.max(0,Math.min(1,(x-9.6)/.5,(13.6-x)/.5));
 const roll=x=>185+(20.58-x)*360/(Math.PI*Math.cos(Math.PI/20));
 if(t<820)return through([
  ...(index?[[150,...shaft]]:[]),
  [240,23,29.08,-12.5001,0,0],
  [290,23,28.92,-12.45,22,0],
  [350,23,28.7,-11.99,22,0],
  [410,23,28.45,-11.4,32,0],
  [457,23,28.25,-10.86,61,0],
  [495,23,27.91,-10.51,90,0],
  [550,23,27.03,-10.44,90,0],
  [610,23,25.5,-10.42,90,0],
  [684,23,22.73,-10.42,90,0],
  [754,21.54,21.39,-10.42,90,110],
  [783,21.24,20.69,-10.42,90,144],
  [820,20.58,rail(20.58),-10.42,90,185]
 ],t);
 if(t<1660){
  const u=(t-820)/840,x=20.58-14.42*u*(.63+.37*u);
  return [x,rail(x),-10.42,90,roll(x)];
 }
 const spin=roll(6.16);
 if(t<2040)return through([
  [1660,6.16,rail(6.16),-10.42,90,spin],
  [1682,5.73,16.95,-10.48,90,spin+44],
  [1700,5.52,16.8,-10.56,90,spin+65],
  [1725,5.52,16.52,-10.85,90,spin+85],
  [1750,5.41,16.16,-11,90,spin+108],
  [1800,5.05,15.4,-11.04,90,spin+150],
  [1860,4.83,13.5,-11.16,90,spin+190],
  [1930,5.04,10.3,-11.22,90,spin+240],
  [1990,5,6.68,-11.35,90,spin+280],
  [2040,5,2.8,-11.35,90,spin+310]
 ],t);
 // The inside surface of 2316 is a quarter circle of radius 2.
 if(t<2130){
  const a=(t-2040)/90*Math.PI/2;
  return [5,2.8-1.65*Math.sin(a),-13+1.65*Math.cos(a),90+90*(t-2040)/90,spin+310];
 }
 const side=index?-.27:.25,stop=index?-13.92:-15.18;
 return through([
  [2130,5,1.15,-13,180,spin+310],
  [2190,5+side*.5,1.005,lerp(-13,stop,.64),180,spin+330],
  [2240,5+side*.8,1.06,lerp(-13,stop,.89),180,spin+340],
  [2360,5+side,1.0001,stop,180,spin+345]
 ],t);
}

function installMarketFlush(ctx,pos){
 const root=ctx.ui||document;
 const {parts,unit,register,refresh,ready,still}=ctx;
 const get=id=>root.getElementById('flush71799-'+id);
 const push=get('push'),load=get('load'),view=get('view'),screen=get('screen');
 const state=get('state'),note=get('note'),hint=note.textContent;
 const lever=[5866,5867,5868,5870,5871,5872,5873],flap=[5813,5816,5817],discs=[5904,5905];
 const spindle=pos(5867).toArray(),hinge=pos(5814).toArray();
 const centers=discs.map(id=>pos(id).sub(V(0,.2,0)));
 // Contact limit between 5873 and the tail of 5816, sampled at
 // one-degree input intervals. The floor limits travel near 31 degrees.
 const clearance=[0,5,9,12,14.5,17,19.3,22,25.4,29,30,30,30];
 const smooth=u=>u<=0?0:u>=1?1:u*u*(3-2*u);
 const x=[1,0,0],y=[0,1,0],z=[0,0,1];
 let joined=true,frame=0,time=0,press=0,held=false,returnAt=0,started=0,preview;
 // The upper eye of 45590 stays on 5902. Compress only the lower
 // loop in its local X direction (assembled +Y), on a private mesh.
 const rubber=parts.get(5903),rest=rubber.geometry;
 const flex=rest.clone(),verts=flex.attributes.position;
 let compression=0;
 function spring(value){
  if(value===compression)return;
  compression=value;
  if(!value){rubber.geometry=rest;return}
  const initial=rest.attributes.position;
  for(let i=0;i<verts.count;i++){
   const h=initial.getX(i);
   verts.setX(i,h+unit*.23*value*smooth((.48-h/unit)/.92));
  }
  verts.needsUpdate=true;rubber.geometry=flex;
 }
 function panel(){
  push.disabled=!joined||!!frame||time>0;
  load.disabled=!joined||time<flushEnd||press>0;
  view.disabled=!joined;
  state.textContent=!joined?'已分离':!time?'已装填 · 2 枚':
   time<490?'翻板打开':time<820?'落入滑道':time<1660?'沿槽滚动':
   time<2130?'通过桥柱':time<flushEnd?'滑出水口':held?'松手回弹':'已落水 · 2 枚';
  note.textContent=joined?hint:'装回屋顶、歌厅和连廊并退出单独查看后即可冲水。';
 }
 function reset(){
  cancelAnimationFrame(frame);
  frame=time=press=returnAt=0;held=false;spring(0);panel();
 }
 function tick(now){
  const elapsed=still.matches?flushEnd:Math.max(0,(now-started)/1.5);
  time=Math.min(flushEnd,elapsed);
  press=smooth(elapsed/210)*(held?1:1-smooth((elapsed-returnAt)/265));
  spring(press);
  frame=time<flushEnd||(!held&&press>0)?requestAnimationFrame(tick):0;
  panel();refresh();
 }
 function start(hold=false){
  if(!ready()||!joined||frame||time)return false;
  held=hold&&!still.matches;returnAt=710;started=performance.now();
  tick(started);
  return true;
 }
 function release(){
  if(!held)return;
  held=false;
  returnAt=Math.max(710,(performance.now()-started)/1.5);
  if(!frame)frame=requestAnimationFrame(tick);
 }
 register({
  name:'屋顶卫生间冲水',modules:['bar','karaoke','sky'],
  refs:[...lever,...flap,5903,...discs],triggers:[5866,5867,5868],
  get moved(){return !!frame||time>0},
  reset,link(ok){
   joined=ok;
   if(!ok){screen.hidden=true;view.setAttribute('aria-pressed','false')}
   panel();
  },
  pose(motion){
   if(press){
    const a=11.5*press,k=Math.floor(a);
    motion.rotate(lever,spindle,z,a);
    motion.rotate(flap,hinge,x,clearance[k]+(a-k)*(clearance[k+1]-clearance[k]));
   }
   if(time<=90)return;
   discs.forEach((id,i)=>{
    const [dx,dy,dz,tilt,spin]=flushDisc(time,i);
    const center=centers[i],delta=V(dx,dy,dz).sub(center);
    motion.translate([id],delta.toArray(),delta.length());
    motion.rotate([id],center.toArray(),x,tilt);
    motion.rotate([id],center.toArray(),y,spin);
   });
  },
  visibility(ok){if(ok&&!screen.hidden)preview?.(time)},
  play(){start()},
  startDrag(){
   if(!start(true))return null;
   return {move(){},end:release};
  }
 });
 push.onclick=()=>start();
 load.onclick=()=>{if(joined&&ready()&&!frame&&time===flushEnd&&!press){reset();refresh()}};
 view.onclick=()=>{
  if(!joined||!ready())return;
  if(!preview)preview=flushPreview(screen,parts,unit,[...lever,...flap,...discs],smooth);
  screen.hidden=!screen.hidden;
  view.setAttribute('aria-pressed',String(!screen.hidden));
  if(!screen.hidden)preview(time);
 };
 panel();
}

// An optional close-up uses the actual mesh poses, isolated from the
// main camera, module visibility and cable car inspection views.
function flushPreview(canvas,parts,unit,moving,smooth){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
 renderer.setSize(540,400,false);
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,100);
 const light=new T.DirectionalLight(0xffffff,2.1);
 scene.add(light,new T.HemisphereLight(0xffffff,0xc2d2e1,2));
 const refs=[...moving,5869,5814,5815,5902,5903,5839,5840,5740,5410,
  5434,5435,5440,5441,4643,4644,4645,4646,4647,3749,3756,3720,
  3691,3698,3700,3704,3705,3708,3714,2316,2317,2536,2537,3593];
 const copies=refs.map(id=>{
  const part=parts.get(id);
  const mat=part.material.clone();
  if([5839,5840,5869,3756,3720,3708,3714].includes(id)){
   mat.transparent=true;mat.opacity=.3;mat.depthWrite=false;
  }
  const mesh=new T.Mesh(part.geometry,mat);
  scene.add(mesh);return {mesh,part};
 });
 return ms=>{
  for(const {mesh,part} of copies){
   mesh.geometry=part.geometry;mesh.position.copy(part.position);
   mesh.quaternion.copy(part.quaternion);mesh.scale.copy(part.scale);
  }
  const a=V(...flushDisc(ms,0).slice(0,3)),b=V(...flushDisc(ms,1).slice(0,3));
  const enter=smooth((ms-320)/380),exit=smooth((ms-1660)/490);
  const target=V(22.5,31,-14).lerp(a.clone().lerp(b,.5),enter);
  const span=7.8+Math.max(0,a.distanceTo(b)-4)-exit*1.3;
  target.multiplyScalar(unit);
  camera.position.copy(target).addScaledVector(V(.93*(1-enter)+exit,.34,1-1.32*exit).normalize(),16);
  camera.lookAt(target);
  camera.top=unit*span/2;camera.bottom=-camera.top;
  camera.right=camera.top*1.35;camera.left=-camera.right;
  camera.updateProjectionMatrix();
  light.position.copy(camera.position).sub(target).add(V(2,8,0));
  renderer.render(scene,camera);
 };
}


// Book 2, steps 658–666. The 41-piece produce boat is mounted on
// jumper 226. A guided excursion keeps both ends inside the narrow basin.
function installMarketBoat({ui:root=document,parts,register,unit,ready,refresh,still,camera,canvas},pos){
 const refs=Array.from({length:41},(_,i)=>3599+i);
 const home=pos(3599),travel=V(-3.1,home.y,2.04).sub(home);
 const bridgeAngle=T.MathUtils.radToDeg(Math.atan2(5,12));
 const ui=id=>root.getElementById('boat71799-'+id);
 const out=ui('out'),stop=ui('stop'),back=ui('back'),state=ui('state'),slider=ui('route');
 let at=0,destination=1,frame=0,joined=true;
 function panel(){
  slider.disabled=!joined;slider.value=at;
  out.disabled=!joined||at===1||!!frame&&destination===1;
  back.disabled=!joined||at===0||!!frame&&destination===0;
  stop.disabled=!frame;
  state.textContent=!joined?'请装回桥梁并退出单看':at===0?'原位':at===1?'桥边':
   (frame?(destination?'驶向桥边':'返航'):'停留')+' · '+Math.round(at*100)+'%';
 }
 function pause(){
  cancelAnimationFrame(frame);frame=0;panel();
 }
 function set(value){
  at=T.MathUtils.clamp(value,0,1);
  if(at===0||at===1)destination=1-at;
  panel();refresh();
 }
 function run(to){
  if(!joined||!ready())return;
  pause();destination=to;
  const start=performance.now(),from=at,ms=still.matches?0:Math.abs(to-from)*3200;
  function step(now){
   const t=ms?T.MathUtils.clamp((now-start)/ms,0,1):1;
   frame=t<1?requestAnimationFrame(step):0;
   set(t===1?to:from+(to-from)*t*t*(3-2*t));
  }
  if(ms){frame=requestAnimationFrame(step);panel()}
  else set(to);
 }
 function toggle(){if(frame)pause();else run(destination)}
 register({
  name:'河道载货船',refs,modules:['bridge'],
  get moved(){return !!frame||at!==0},
  reset(){at=0;destination=1;pause()},
  link(ok){joined=ok;panel()},
  pose(motion){
   if(!at)return;
   // Clear the 0.2-stud locating stud before swinging the stern out.
   // Settle back onto the water as the keel clears the stud.
   const u=T.MathUtils.clamp((at-.09)/.91,0,1),bend=Math.sin(Math.PI*u);
   const shift=travel.clone().multiplyScalar(u);
   shift.x-=.45*bend;
   shift.y=.22*(T.MathUtils.smoothstep(at,0,.09)-T.MathUtils.smoothstep(u,.82,1));
   const yaw=(15-bridgeAngle)*u-18*bend*bend;
   motion.translate(refs,shift.toArray(),shift.length());
   motion.rotate(refs,home.toArray(),[0,1,0],yaw);
  },
  play:toggle,
  startDrag(hit,e){
   if(!ready()||!joined)return null;
   const running=!!frame,from=at;
   pause();
   // Project the route onto the current view, including low camera angles.
   const project=p=>parts.get(3599).parent.localToWorld(p.multiplyScalar(unit)).project(camera);
   const a=project(home.clone()),b=project(home.clone().add(travel));
   const axis=new T.Vector2((b.x-a.x)*canvas.clientWidth/2,(a.y-b.y)*canvas.clientHeight/2);
   const span=Math.max(65,axis.length());
   if(axis.length()<3)axis.set(0,-1);
   axis.normalize();
   let dragged=false;
   return {
    move(next){
     const dx=next.clientX-e.clientX,dy=next.clientY-e.clientY;
     if(!joined||(!dragged&&Math.hypot(dx,dy)<4))return;
     dragged=true;
     const value=from+(dx*axis.x+dy*axis.y)/span;
     if(value!==at)destination=value>at?1:0;
     set(value);
    },
    end(){if(!dragged&&!running)run(destination)}
   };
  }
 });
 out.onclick=()=>run(1);stop.onclick=pause;back.onclick=()=>run(0);
 slider.oninput=()=>{
  if(!joined||!ready()){panel();return}
  const value=Number(slider.value);
  pause();destination=value>at?1:0;set(value);
 };
 panel();
}
