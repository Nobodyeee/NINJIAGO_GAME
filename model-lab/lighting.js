// One world-space sun for the assembled street, standalone sets and figures.
// The map only changes with the geometry or sunlight, never with the camera.
@RAIN_JS@
function installDaylight({scene,renderer,render,wide=false,outdoors=true,showWeatherControl=outdoors}){
 const sun=new T.DirectionalLight(),rim=new T.DirectionalLight(),sky=new T.HemisphereLight();
 const ground=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShadowMaterial({color:0x22364a,depthWrite:false}));
 ground.rotation.x=-Math.PI/2;ground.renderOrder=-3;ground.receiveShadow=true;
 scene.add(sun,sun.target,rim,sky,ground);
 // Only the matte ground needs a wide penumbra. Read blocker height from
 // the sun map itself, without another scene render or full-screen pass.
 const lightSpan=new T.Vector3();
 ground.material.onBeforeCompile=shader=>{
  shader.uniforms.lightSpan={value:lightSpan};
  shader.fragmentShader=shader.fragmentShader.replace('#include <shadowmask_pars_fragment>',`
   uniform vec3 lightSpan;
   float getShadowMask(){
   #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vec3 p=vDirectionalShadowCoord[0].xyz/vDirectionalShadowCoord[0].w;
    if(any(lessThan(p,vec3(0.0)))||any(greaterThan(p,vec3(1.0))))return 1.0;
    vec2 pixel=1.0/directionalLightShadows[0].shadowMapSize;
    float bias=directionalLightShadows[0].shadowBias;
    float gap=0.0;
    for(int i=0;i<5;i++){
     vec2 axis=i==0?vec2(0.0):vec2(i<3?1.0:0.0,i<3?0.0:1.0)*(i%2==0?1.0:-1.0);
     vec2 uv=p.xy+axis*min(vec2(0.16),lightSpan.xy*0.009)/lightSpan.xy;
     gap=max(gap,p.z+bias-unpackRGBAToDepth(texture2D(directionalShadowMap[0],uv)));
    }
    gap*=lightSpan.z;
    vec2 radius=max(pixel*1.2,min(vec2(0.017),vec2(gap*0.018)/lightSpan.xy));
    vec2 ray=vec2(1.0,0.0);
    float cover=0.0;
    for(int i=0;i<16;i++){
     vec2 uv=p.xy+ray*radius*sqrt((float(i)+0.5)/16.0);
     float z=unpackRGBAToDepth(texture2D(directionalShadowMap[0],uv));
     cover+=step(z,p.z+bias);
     ray=mat2(-0.73737,0.67549,-0.67549,-0.73737)*ray;
    }
    return 1.0-(cover/16.0)*mix(1.0,0.57,smoothstep(0.0,22.0,gap));
   #else
    return 1.0;
   #endif
   }`);
 };
 const map=renderer.shadowMap,shadow=sun.shadow;
 map.autoUpdate=false;map.type=T.PCFSoftShadowMap;
 const small=matchMedia('(pointer:coarse)').matches||navigator.deviceMemory<=4;
 const pixels=Math.min(renderer.capabilities.maxTextureSize,small?1024:2048);
 shadow.mapSize.set(pixels,pixels);
 const modes={
  day:{name:'日光',dir:[-.62,1,.54],key:[0xffefd6,2.85],fill:[0xd0e6ff,.86],sky:[0xe4f2ff,0xffe4ce,1.64],opacity:.23},
  evening:{name:'夕照',dir:[1,.56,.36],key:[0xffb976,3.65],fill:[0xcdd4ff,.81],sky:[0xd2deff,0xffdbc7,1.44],opacity:.26},
  soft:{name:'柔光',dir:[.4,1,.6],key:[0xfff1d8,2.18],fill:[0xc5e1ff,1.18],sky:[0xf4faff,0xf1ded5,1.76],opacity:0},
  moon:{name:'月光',dir:[.68,.7,-.65],key:[0xb7ceff,2.06],fill:[0x849dff,.52],sky:[0x86a4ef,0x636598,.85],opacity:.31},
  rain:{name:'阴雨',dir:[-.3,1,.3],key:[0xe2efff,1.36],fill:[0xc3d9f4,.48],sky:[0xbfd5ed,0x929ca3,1.32],opacity:0}
 };
 const container=renderer.domElement.parentElement;
 const label=document.createElement('label');label.id='daylight';
 label.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 1.6v2.2m0 16.4v2.2M1.6 12h2.2m16.4 0h2.2M4.6 4.6l1.6 1.6m11.6 11.6 1.6 1.6M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg><select aria-label="环境选择" aria-keyshortcuts="L"></select><svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2 4 4 4 4-4"/></svg>';
 const select=label.querySelector('select');
 for(const [value,m] of Object.entries(modes))select.add(new Option(m.name,value));

 const key='ninjago.light',bounds=new T.Box3(),dir=new T.Vector3();
 let last=-Infinity,timer=0,mode,carrying=false;
 const rain=outdoors?streetRain(scene,bounds,render,small):null,lamps=new Set();
 function glow(material){
  material.emissive.copy(material.color);
  material.emissiveIntensity=mode==='moon'?2.4:mode==='rain'?.56:0;
 }
 function weather(rebuild){
  const wet=mode==='rain',night=mode==='moon';
  if(outdoors){
   if(wet||night){
    const density=(wet?.56:.29)/Math.max(36,bounds.getSize(new T.Vector3()).length());
    scene.fog=new T.FogExp2(wet?0x92a6b4:0x273863,density);
   }else scene.fog=null;
  }
  rain?.set(wet&&!carrying&&!bounds.isEmpty(),rebuild);
 }
 function prepare(root){
  root.traverseVisible(o=>{
   if(!o.isMesh)return;
   if(o.userData.stickerPlane){o.receiveShadow=true;return}
   if(!o.material.isMeshStandardMaterial)return;
   // The source GLBs omit normals. Three uses them for the shadow lookup
   // even on flat-shaded bricks. Only generate them once per shared geometry.
   if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals();
   o.castShadow=!o.material.transparent;o.receiveShadow=true;
   if(outdoors&&/Trans_(Neon_|Yellow|Orange|Dark_Pink|Bright_Green|Red|Purple)/.test(o.material.name)){
    lamps.add(o.material);glow(o.material);
   }
  });
 }
 function update(){
  clearTimeout(timer);timer=0;
  if(!map.enabled||bounds.isEmpty())return;
  // Project the layout bounds onto the light axes. Tall separated floors
  // and wide custom layouts should not clip at a fixed shadow camera edge.
  const center=bounds.getCenter(new T.Vector3()),half=bounds.getSize(new T.Vector3()).multiplyScalar(.5);
  const right=new T.Vector3().crossVectors(sun.up,dir).normalize();
  const up=new T.Vector3().crossVectors(dir,right);
  const extent=v=>Math.abs(v.x)*half.x+Math.abs(v.y)*half.y+Math.abs(v.z)*half.z;
  const w=extent(right)*1.05+.35,h=extent(up)*1.05+.35,depth=extent(dir)+1;
  sun.position.copy(center).addScaledVector(dir,depth);sun.target.position.copy(center);
  const y=Math.min(0,bounds.min.y)-.018,reach=(bounds.max.y-y)/dir.y;
  Object.assign(shadow.camera,{left:-w,right:w,bottom:-h,top:h,near:.05,far:depth*2+reach+1});
  shadow.camera.updateProjectionMatrix();
  lightSpan.set(2*w,2*h,shadow.camera.far-shadow.camera.near);
  const texel=2*Math.max(w,h)/pixels;
  shadow.normalBias=texel*.82;shadow.bias=-texel*.22/shadow.camera.far;
  shadow.intensity=.94;
  ground.position.set(center.x,y,center.z);
  ground.scale.set(2*(half.x+reach+1),2*(half.z+reach+1),1);
  map.needsUpdate=true;last=performance.now();
 }
 function invalidate(){
  if(!map.enabled||timer||map.needsUpdate||bounds.isEmpty())return;
  // Limit full shadow passes while dragging a mechanism. Always draw its
  // final pose, even when it stops before the next refresh interval.
  const delay=(wide?110:60)-(performance.now()-last);
  if(delay<=0)update();
  else timer=setTimeout(()=>{update();render()},delay);
 }
 function frame(box,immediate=true,dragImage=false){
  bounds.copy(box);carrying=dragImage;
  if(mode==='rain'||mode==='moon')weather(immediate&&!document.body.classList.contains('dragging'));
  ground.visible=map.enabled&&!carrying&&!bounds.isEmpty();
  if(immediate||map.needsUpdate)update();else invalidate();
 }
 function apply(value){
  mode=value;select.value=value;document.body.dataset.light=value;
  const preset=modes[value],enabled=!!preset.opacity;
  label.title='环境选择 · 按 L 切换';
  for(const m of lamps)glow(m);
  weather(true);
  dir.fromArray(preset.dir).normalize();
  sun.color.setHex(preset.key[0]);sun.intensity=preset.key[1];sun.position.copy(dir);sun.target.position.set(0,0,0);
  rim.color.setHex(preset.fill[0]);rim.intensity=preset.fill[1];rim.position.set(-dir.x,.68,-.86);
  sky.color.setHex(preset.sky[0]);sky.groundColor.setHex(preset.sky[1]);sky.intensity=preset.sky[2];
  sun.castShadow=map.enabled=enabled;
  ground.visible=enabled&&!carrying&&!bounds.isEmpty();ground.material.opacity=preset.opacity;
  update();
  window.dispatchEvent(new Event('environmentchange'));
 }
 function choose(value){
  apply(value);
  try{parent.ninjagoLight=value}catch{}
  try{localStorage.setItem(key,value)}catch{}
  render();
 }
 let preference;
 try{preference=parent.ninjagoLight}catch{}
 try{preference??=localStorage.getItem(key)}catch{}
 apply(Object.hasOwn(modes,preference)?preference:'evening');
 function setWeatherControlVisible(visible){
  if(!visible)label.remove();
  else if(!label.isConnected)container.append(label);
 }
 setWeatherControlVisible(showWeatherControl);
 select.onchange=()=>{choose(select.value);select.blur()};
 window.addEventListener('keydown',e=>{
  if(!label.isConnected||e.code!=='KeyL'||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target.matches?.('input,textarea,[contenteditable]'))return;
  e.preventDefault();const options=Object.keys(modes);choose(options[(options.indexOf(mode)+1)%options.length]);
 });
 return {prepare,frame,invalidate,modes,choose,setWeatherControlVisible};
}
