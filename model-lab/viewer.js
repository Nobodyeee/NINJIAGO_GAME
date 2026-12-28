import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = s => document.querySelector(s);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32,1,.08,180);
const renderer = new THREE.WebGLRenderer({canvas:$('canvas'),antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
const controls = new OrbitControls(camera,renderer.domElement);
controls.mouseButtons.LEFT = null;
controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;
controls.maxPolarAngle = Math.PI*.503;
controls.minDistance = 2;
controls.maxDistance = 105;
const sun = new THREE.DirectionalLight(0xfff2d8,2.45);
sun.position.set(8,19,11);
const side = new THREE.DirectionalLight(0xc5e1ff,1.35);
side.position.set(-8,9,-8);
scene.add(sun,side,new THREE.HemisphereLight(0xf4faff,0xf1ded5,1.87));
const tex = document.createElement('canvas');
tex.width=tex.height=128;
const ctx=tex.getContext('2d');
const shadow=ctx.createRadialGradient(64,64,0,64,64,64);
shadow.addColorStop(0,'#123235bb');
shadow.addColorStop(.58,'#1232356b');
shadow.addColorStop(1,'#12323500');
ctx.fillStyle=shadow;ctx.fillRect(0,0,128,128);
const floor=new THREE.Mesh(new THREE.PlaneGeometry(19,19),new THREE.MeshBasicMaterial({
  map:new THREE.CanvasTexture(tex),transparent:true,depthWrite:false
}));
floor.rotation.x=-Math.PI/2;
floor.position.y=-.09;
scene.add(floor);
const loader = new GLTFLoader();
const models = new Map();
let current, serial=0, close=false;
function render(){
  document.body.classList.toggle('zoom',camera.position.distanceTo(controls.target)<43 || controls.target.length()>12);
  renderer.render(scene,camera);
}
function view(street){
  close=street;
  const target=street ? [1,4.1,3] : [0,10.8,0];
  const dir=new THREE.Vector3(...(street?[.39,.17,1]:[.76,.44,1])).normalize();
  const dist=street?17:Math.max(52,31/camera.aspect)*(innerWidth<=520?1.24:1);
  controls.target.set(...target);
  camera.position.copy(controls.target).addScaledVector(dir,dist);
  controls.update();render();
}
function resize(){
  renderer.setSize(innerWidth,innerHeight);
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  view(close);
}
controls.addEventListener('change',render);
$('#home').onclick=()=>view(false);
$('#street').onclick=()=>view(true);
window.addEventListener('resize',resize);
resize();
async function select(key){
  const id=++serial;
  $('#message').textContent='正在载入模型…';
  if(!models.has(key)){
    const path = key==='full'?'70620.glb':'70620-exterior.glb';
    models.set(key,loader.loadAsync(path).then(gltf=>{
      let triangles=0;
      gltf.scene.traverse(o=>{
        if(!o.isMesh)return;
        triangles+=o.geometry.index.count/3;
        if(o.material.transparent){
          o.material.depthWrite=false;
          o.material.opacity=o.material.name==='Trans_Clear' ? .22 : .42;
        }
      });
      return {object:gltf.scene,triangles};
    }));
  }
  try{
    const item=await models.get(key);
    if(id!==serial) return;
    if(current)scene.remove(current);
    current=item.object; scene.add(current);
    for(const b of document.querySelectorAll('nav button')){
      b.setAttribute('aria-pressed',String(b.dataset.model===key));
    }
    $('#count').textContent=(item.triangles/10000).toFixed(1)+' 万个三角面　·　'+
      (key==='full'?'4,756 个部件':'外部视角');
    render();
    $('#message').textContent='';
    document.body.dataset.loaded=key;
  } catch(e){
    models.delete(key);
    if(id===serial)$('#message').textContent='模型载入失败，请通过本地 HTTP 服务打开此页。';
    console.error(e);
  }
}
for(const b of document.querySelectorAll('nav button')) b.onclick=()=>select(b.dataset.model);
select('exterior');
