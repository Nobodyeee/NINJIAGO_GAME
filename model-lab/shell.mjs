// Offline exterior LOD for this static 70620 only. Depth-test both sides from
// many angles. Retain glass and a vertex-wide margin around visible triangles.
import { readFileSync, writeFileSync } from 'node:fs';
const file = name => new URL(name,import.meta.url);
const src = readFileSync(file('70620.glb'));
const end = 20 + src.readUInt32LE(12);
const gl = JSON.parse(src.subarray(20,end).toString());
function array(id,Type) {
  const a = gl.accessors[id], v = gl.bufferViews[a.bufferView];
  return new Type(src.buffer,src.byteOffset+end+8+v.byteOffset,v.byteLength/4);
}
const size = 1560, scale = 54;
const depth = new Float32Array(size*size), best = new Int32Array(depth.length);
let count = 0, max = 0;
const parts = gl.nodes.map(n => {
  const p = gl.meshes[n.mesh].primitives[0], m = n.matrix;
  const xyz = array(p.attributes.POSITION,Float32Array);
  const ix = array(p.indices,Uint32Array);
  const v = new Float32Array(xyz.length);
  for(let i=0;i<v.length;i+=3){
    for(let j=0;j<3;j++){
      v[i+j] = xyz[i]*m[j]+xyz[i+1]*m[4+j]+xyz[i+2]*m[8+j]+m[12+j];
    }
  }
  const start=count;
  count+=ix.length/3;
  max=Math.max(max,v.length);
  return {v,ix,start,mat:p.material,glass:gl.materials[p.material].alphaMode==='BLEND'};
});
const visible = new Uint8Array(count);
const tmp = new Float32Array(max);
function raster(az,el) {
  const sa=Math.sin(az), ca=Math.cos(az), se=Math.sin(el), ce=Math.cos(el);
  depth.fill(-1e6); best.fill(-1);
  for (const {v,ix,start,glass} of parts) {
    if(glass) continue;
    for (let i=0;i<v.length;i+=3){
      const x=v[i], y=v[i+1]-11, z=v[i+2], f=x*sa+z*ca;
      tmp[i]=(x*ca-z*sa)*scale+size/2;
      tmp[i+1]=(y*ce-f*se)*scale+size/2;
      tmp[i+2]=f*ce+y*se;
    }
    for(let t=0;t<ix.length;t+=3){
      const i=3*ix[t], j=3*ix[t+1], k=3*ix[t+2];
      const x=tmp[i],y=tmp[i+1], z=tmp[i+2];
      const a=tmp[j]-x,b=tmp[j+1]-y,c=tmp[k]-x,d=tmp[k+1]-y;
      const det=a*d-b*c;
      if(Math.abs(det)<.001) continue;
      const x0=Math.max(0,Math.ceil(x+Math.min(0,a,c))), x1=Math.min(size-1,Math.floor(x+Math.max(0,a,c)));
      const y0=Math.max(0,Math.ceil(y+Math.min(0,b,d))), y1=Math.min(size-1,Math.floor(y+Math.max(0,b,d)));
      const dz=tmp[j+2]-z, ez=tmp[k+2]-z;
      const du=d/det, dv=-b/det;
      for(let h=y0;h<=y1;h++){
        let u=((x0-x)*d-(h-y)*c)/det, w=((h-y)*a-(x0-x)*b)/det;
        for(let l=x0;l<=x1;l++,u+=du,w+=dv){
          if(u<0||w<0||u+w>1) continue;
          const r=h*size+l, q=z+u*dz+w*ez;
          if(depth[r]<q){depth[r]=q;best[r]=start+t/3;}
        }
      }
    }
  }
  for (let i=0;i<best.length;i++) if(best[i]>=0) visible[best[i]]=1;
}
for (const [n,angle,offset] of [[12,3,0],[12,24,.45],[8,51,.28],[4,71,.13],[1,90,0],[8,-14,.12]]) {
  for(let i=0;i<n;i++) raster((i+offset)*2*Math.PI/n,angle*Math.PI/180);
}
const batches=[];
const active=new Map();
let kept=0;
for(const {v,ix,start,mat,glass} of parts){
  if(!active.has(mat)||active.get(mat).pos.length+v.length>=65535*3){
    const batch={pos:[],idx:[],material:mat};
    batches.push(batch);
    active.set(mat,batch);
  }
  const {pos,idx}=active.get(mat);
  const near=new Uint8Array(v.length/3);
  const used=new Int32Array(near.length).fill(-1);
  for(let i=0;i<ix.length;i+=3){
    if(visible[start+i/3]) near[ix[i]]=near[ix[i+1]]=near[ix[i+2]]=1;
  }
  for(let i=0;i<ix.length;i+=3){
    if(!glass && !near[ix[i]] && !near[ix[i+1]] && !near[ix[i+2]]) continue;
    kept++;
    for(let j=i;j<i+3;j++){
      const id=ix[j];
      if(used[id]===-1){
        used[id]=pos.length/3;
        pos.push(v[3*id],v[3*id+1],v[3*id+2]);
      }
      idx.push(used[id]);
    }
  }
}
let bytes=0;
const buffers=[];
const centerY=12.35; // include the antenna, which reaches y=24.80
gl.accessors=[]; gl.bufferViews=[]; gl.nodes=[]; gl.meshes=[]; gl.scenes[0].nodes=[];
function emit(list,points){
  // Keep vertex attributes four-byte aligned and reserve 65535 for primitive restart.
  const data=points?new Int16Array(list.length/3*4):new Uint16Array(list);
  if(!points&&list.some(x=>x>=65535))throw Error("Index overflow");
  const info={buffer:0,byteOffset:bytes,byteLength:data.byteLength,target:points?34962:34963};
  if(points)info.byteStride=8;
  const view=gl.bufferViews.push(info)-1;
  bytes+=data.byteLength;
  buffers.push(Buffer.from(data.buffer));
  if(bytes%4){buffers.push(Buffer.alloc(2));bytes+=2;}
  const entry={bufferView:view,componentType:points?5122:5123,type:points?'VEC3':'SCALAR',count:points?list.length/3:list.length};
  if(points){
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<list.length;i++){
      const value=Math.round((list[i]-(i%3===1?centerY:0))*2500);
      if(Math.abs(value)>32767)throw Error("Position overflow");
      data[i+Math.floor(i/3)]=value;
      min[i%3]=Math.min(min[i%3],value);
      max[i%3]=Math.max(max[i%3],value);
    }
    Object.assign(entry,{min,max});
  }
  return gl.accessors.push(entry)-1;
}
gl.extensionsUsed=gl.extensionsRequired=['KHR_mesh_quantization'];
batches.forEach(({pos,idx,material})=>{
  if(!idx.length) return;
  const mesh=gl.meshes.push({primitives:[{material,indices:emit(idx,false),attributes:{POSITION:emit(pos,true)}}]})-1;
  gl.scenes[0].nodes.push(gl.nodes.push({mesh,name:gl.materials[material].name,
    scale:[.0004,.0004,.0004],translation:[0,centerY,0]})-1);
});
gl.buffers[0].byteLength=bytes;
const meta=Buffer.from(JSON.stringify(gl));
const pad=Buffer.alloc((4-meta.byteLength%4)%4,32);
const len=meta.length+pad.length;
const ints=(...ns)=>Buffer.from(new Uint32Array(ns).buffer);
writeFileSync(file('70620-exterior.glb'),Buffer.concat([
  ints(0x46546C67,2,28+len+bytes,len,0x4E4F534A),meta,pad,ints(bytes,0x004E4942),...buffers
]));
console.log({count,kept,materials:gl.meshes.length,bytes});
