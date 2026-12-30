// The home camera is independent so the editor never inherits a flyby pose.
const homeCamera=new T.PerspectiveCamera(35,1,.08,260);
let atHome=document.body.hasAttribute('data-home'),directPlay=false;
const deferHome=atHome&&touchScreen;
let orbitFrame=0,orbitTime=0,orbitAngle=.43,orbitPaused=still.matches||deferHome;
const homeTarget=V(),homeSize=V();
function frameHome(){
 const bounds=streetBounds(false);
 bounds.getSize(homeSize);bounds.getCenter(homeTarget);
 homeTarget.y=bounds.min.y+Math.min(11.2,homeSize.y*.455);
 orbitTime=0;
 drawHome(0);
}
function drawHome(now){
 cancelAnimationFrame(orbitFrame);orbitFrame=0;
 if(!ready||!atHome||document.hidden)return;
 if(!orbitPaused)orbitFrame=requestAnimationFrame(drawHome);
 if(document.body.hasAttribute('data-orbiting')===orbitPaused)document.body.toggleAttribute('data-orbiting',!orbitPaused);
 if(now&&orbitTime&&now-orbitTime<1000/26)return;
 if(now&&orbitTime)orbitAngle=(orbitAngle+Math.min(now-orbitTime,180)*Math.PI/80000)%(Math.PI*2);
 orbitTime=now;
 const w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const x=Math.sin(orbitAngle),z=Math.cos(orbitAngle),ratio=w/h;
 const extent=(Math.abs(x)*homeSize.x+Math.abs(z)*homeSize.z)*.5;
 const radius=Math.max(extent+9,homeSize.length()*.59)*(ratio<.9?1.13:1);
 const y=homeTarget.y+Math.min(6.4,radius*.17);
 homeCamera.position.set(homeTarget.x+x*radius,y,homeTarget.z+z*radius);
 homeCamera.lookAt(homeTarget);
 homeCamera.fov=ratio<1?48:36;
 homeCamera.setViewOffset(w,h,-w*(ratio<1?.16:.115),0,w,h);
 render();
}
function syncOrbit(){
 const b=$('#orbit-toggle');
 b.title=orbitPaused?'继续环绕':'暂停环绕';b.setAttribute('aria-label',b.title);
 b.querySelector('svg').innerHTML=orbitPaused?'<use href="#ic-play"/>':'<path d="M8 5v14m8-14v14"/>';
}
$('#orbit-toggle').onclick=()=>{
 orbitPaused=!orbitPaused;syncOrbit();orbitTime=0;
 if(!orbitPaused)requestStreet();
 drawHome(0);
};
function weatherMenu(open){
 $('#home-menu').hidden=open;$('#weather-menu').hidden=!open;
 $('#environment').setAttribute('aria-expanded',String(open));
 if(open)$('#weather-menu [aria-pressed=true]')?.focus({preventScroll:true});
 else $('#environment').focus({preventScroll:true});
}
function initHomeMenu(){
 syncOrbit();
 const panel=$('#weather-menu'),button=$('#environment');
 for(const [id,mode] of Object.entries(lighting.modes)){
  const option=document.createElement('button');option.value=id;
  option.innerHTML=`<svg><use href="#ic-${id}"/></svg>${mode.name}<svg class="next"><use href="#ic-check"/></svg>`;
  option.onclick=()=>lighting.choose(id);panel.append(option);
 }
 const reflect=()=>{
  const id=document.body.dataset.light;
  button.querySelector('use').setAttribute('href','#ic-'+id);
  button.querySelector('small').textContent=lighting.modes[id].name;
  for(const b of panel.querySelectorAll('button[value]')){
   b.setAttribute('aria-pressed',String(b.value===id));b.querySelector('.next').style.visibility=b.value===id?'visible':'hidden';
  }
 };
 reflect();window.addEventListener('environmentchange',()=>{reflect();requestStreet()});
 button.onclick=()=>weatherMenu(true);$('#weather-back').onclick=()=>weatherMenu(false);
 window.addEventListener('keydown',e=>{if(atHome&&e.key==='Escape'&&!panel.hidden)weatherMenu(false)});
 document.addEventListener('visibilitychange',()=>{orbitTime=0;if(atHome)drawHome(0)});
}
// Crop the actual in-game outfit at the shoulders. Reuse the street renderer
// once instead of allocating a second WebGL context or drawing on every frame.
function skinIcon(actor){
 const image=$('#skin-icon'),stage=new T.Scene(),{root}=makeWalker(1,actor,true);
 const height=new T.Box3().setFromObject(root,true).max.y;
 const size=Math.max(3.1,height*.61),y=height-size*.42;
 const cam=new T.OrthographicCamera(-size/2,size/2,size/2,-size/2,.1,40);
 cam.position.set(3.5,y+1.6,12);cam.lookAt(0,y,0);
 const key=new T.DirectionalLight(0xffe7c7,3.15),rim=new T.DirectionalLight(0xc2e7ff,3.2);
 key.position.set(-4,7,6);rim.position.set(5,5,-4);
 stage.add(root,key,rim,new T.HemisphereLight(0xfffbef,0xd4e7ff,1.96));
 const n=image.width,target=new T.WebGLRenderTarget(n,n,{samples:4});
 target.texture.colorSpace=T.SRGBColorSpace;
 const prev=renderer.getRenderTarget(),pixels=new Uint8Array(n*n*4);
 try{
  renderer.setRenderTarget(target);renderer.render(stage,cam);
  renderer.readRenderTargetPixels(target,0,0,n,n,pixels);
 }finally{renderer.setRenderTarget(prev);target.dispose()}
 const ctx=image.getContext('2d'),bitmap=ctx.createImageData(n,n),stride=n*4;
 for(let i=0;i<n;i++)bitmap.data.set(pixels.subarray(i*stride,(i+1)*stride),(n-1-i)*stride);
 ctx.putImageData(bitmap,0,0);
 const id=root.userData.skin;
 image.dataset.skin=id;
 image.setAttribute('aria-label',id==='default'?'默认人仔':catalog[id.slice(0,5)].name+' '+id);
}
function openScenePage(home){
 directPlay=false;
 if(drag)finish(null,true);
 if(ready){
  exploration.stop();endGesture();
  if(preview)setPreview(false);
 }
 atHome=home;document.body.toggleAttribute('data-home',home);
 lighting?.setWeatherControlVisible(home);
 parent.document.title=home?'幻影忍者城市':'场景搭建 · 幻影忍者城市';
 if(controls)controls.enabled=!home;
 if(!home)requestStreet();
 if(!ready)return;
 if(home){
  $('#home-menu').hidden=false;$('#weather-menu').hidden=true;
  $('#environment').setAttribute('aria-expanded','false');
  frameHome();
 }else{
  document.body.removeAttribute('data-orbiting');
  cancelAnimationFrame(orbitFrame);orbitFrame=0;
  fit();note(help);
 }
}
window.setScenePage=openScenePage;
$('#play').onclick=async e=>{
 if(!atHome)return;
 if(!ready){
  $('#play').disabled=true;requestStreet();await streetReady;
  if(!ready||!atHome||!window.frameElement?.isConnected)return;
 }
 atHome=false;cancelAnimationFrame(orbitFrame);orbitFrame=0;
 document.body.removeAttribute('data-home');document.body.removeAttribute('data-orbiting');
 controls.enabled=true;setPreview(true);
 directPlay=true;
 // Keep the original user gesture for pointer lock and touch input detection.
 exploration.start(e);
 if(!exploration.active){directPlay=false;fit()}
 else parent.document.title='自由探索 · 幻影忍者城市';
};
function leaveGame(){if(directPlay)openScenePage(true)}
