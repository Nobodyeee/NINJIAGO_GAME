// A continuous strand with a reusable vertex buffer, including the eye splice.
function makeRope(parent,unit,name,radius=.041){
 const rings=640,sides=8,xyz=new T.BufferAttribute(new Float32Array(rings*sides*3),3);
 const normals=new T.BufferAttribute(new Float32Array(rings*sides*3),3);
 const geometry=new T.BufferGeometry(),indices=[];
 for(let i=1;i<rings;i++)for(let j=0;j<sides;j++){
  const a=(i-1)*sides+j,b=(i-1)*sides+(j+1)%sides;
  indices.push(a,b,a+sides,b,b+sides,a+sides);
 }
 geometry.setAttribute('position',xyz);geometry.setAttribute('normal',normals);geometry.setIndex(indices);
 const line=new T.Mesh(geometry,new T.MeshStandardMaterial({color:0x493a2b,roughness:.82,side:T.DoubleSide}));
 line.name=name;line.frustumCulled=false;parent.add(line);
 const path=Array.from({length:rings},()=>V()),a=V(),b=V(),axis=V(),normal=V();
 const circle=Array.from({length:sides},(_,j)=>[Math.cos(2*Math.PI*j/sides),Math.sin(2*Math.PI*j/sides)]);
 let count=0;
 function start(){count=0}
 function point(x,y,z){
  if(count>=rings)throw Error(name+' 绳索采样点超过 '+rings);
  path[count++].set(x,y,z);
 }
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
    xyz.setXYZ(k,(p.x+normal.x*radius)*unit,(p.y+normal.y*radius)*unit,(p.z+normal.z*radius)*unit);
   }
  }
  geometry.setDrawRange(0,Math.max(0,count-1)*sides*6);
  xyz.needsUpdate=normals.needsUpdate=true;
 }
 return {line,start,point,finish};
}
