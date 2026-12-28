// Exercise the actual mesh and UV generator with the GLB positions. No browser needed.
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {strict as assert} from 'node:assert';
import * as T from './three/build/three.module.js';
const file=f=>fileURLToPath(new URL(f,import.meta.url));
const readText=path=>read(file(path),'utf8');
const readJson=path=>JSON.parse(readText(path));
const script=readText('sticker_surface.js');
const apply=new Function('T',script+'\nreturn stickerPlanes;')(T);
const counts={};
const diagnostic=[];
for(const code of ['70620','70657','71741','71799','71837']){
 const dir='stickers/'+code+'/';
 const mapping=readJson(dir+'mapping.json');
 const bounds=readJson(dir+'outlines.json');
 const art={};
 for(const [key,region] of Object.entries(bounds)){
  const [l,t,r,b]=region.bounds;
  const image={width:r-l,height:b-t};
  art[key]=new T.Texture(image);
 }
 for(const scene of code==='71837'?[code,'figures']:[code]){
  const data=read(file((scene==='70620'?'':'districts/')+scene+'.glb'));
  const stop=20+data.readUInt32LE(12);
  const glb=JSON.parse(data.toString('utf8',20,stop));
  const targets=mapping.stickers.flatMap(row=>row.targets.filter(t=>t.scene===scene&&t.art));
  const refs={};
  for(const t of targets)(refs[t.ref]??=[]).push(t.art);
  const get=a=>{
   const acc=glb.accessors[a],view=glb.bufferViews[acc.bufferView];
   const format=acc.componentType===5126?Float32Array:Uint32Array;
   const off=data.byteOffset+stop+8+(view.byteOffset||0)+(acc.byteOffset||0);
   return new format(data.buffer,off,acc.count*(acc.type==='VEC3'?3:1));
  };
  let count=0;
  for(const node of glb.nodes){
   const e=node.extras;
   if(!e || !(e.ref in refs) || scene==='figures'&&e.set!==code)continue;
   const prim=glb.meshes[node.mesh].primitives[0];
   const geom=new T.BufferGeometry();
   geom.setAttribute('position',new T.BufferAttribute(get(prim.attributes.POSITION),3));
   geom.setIndex(new T.BufferAttribute(get(prim.indices),1));
   geom.computeBoundingBox();
   const m=new T.Mesh(geom,new T.MeshBasicMaterial({side:T.DoubleSide}));
   m.userData=e;m.matrix.fromArray(node.matrix);
   const prints=apply(m,art,code,refs);
   assert.deepEqual(prints.map(s=>s.userData.art),refs[e.ref]);
   for(const sticker of prints){
   assert(sticker,scene+'/'+e.ref);
   assert(sticker.geometry.attributes.position.array.every(Number.isFinite));
   assert(sticker.geometry.boundingSphere.radius>0);
   const g=sticker.geometry,mat=sticker.material;
   mat.map.updateMatrix();
   const pos=g.getAttribute('position'),uv=g.getAttribute('uv');
   function points(attr){return Array.from({length:attr.count},(_,i)=>new T.Vector3().fromBufferAttribute(attr,i).multiplyScalar(62.5).toArray())}
   const tc=Array.from({length:uv.count},(_,i)=>{
    const p=new T.Vector2().fromBufferAttribute(uv,i).applyMatrix3(mat.map.matrix);
    return [p.x,1-p.y]
   });
   diagnostic.push({code,ref:e.ref,art:sticker.userData.art,part:e.part,positions:points(pos),uv:tc,indices:[...g.index.array],turn:mat.map.rotation/(Math.PI/2)});
   count++;
   }
  }
  assert.equal(count,targets.length);
  counts[scene]=count;
 }
}
console.log('Decal meshes',counts);
if(process.argv[2])write(process.argv[2],JSON.stringify(diagnostic));

