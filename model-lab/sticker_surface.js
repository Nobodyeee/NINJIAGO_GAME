// Local coordinates in LDraw units after the Y/Z flip used by the GLB exporter.
// Source crops remain in sheet orientation. Rotate UVs only on the model.
const decalUnit=.016;
const V=(...a)=>new T.Vector3(...a);

const stickerTurns={
 '70620':{2:3,3:3,4:3,5:3,6:3,7:3,13:1,15:3,18:3,19:3,20:3,22:3,25:3,26:3,
  43:3,48:3,50:1,53:3,55:3,56:3},
 '70657':{1:3,3:3,4:3,6:3,7:3,8:3,13:1,14:3,16:1,17:1,21:3,23:1,24:1,25:1,
  28:3,29:1,30:1,33:1,34:1,35:1,42:1,43:1,44:1,45:1,47:1,48:1,50:1},
 '71741':{35:3,42:3,44:3,45:3,47:3,52:1,53:1},
 '71799':{1:1,2:1,3:1,4:1,5:1,6:1,7:1,8:3,9:1,10:1,11:1,12:1,13:1,14:1,15:1,16:1,
  19:1,20:1,21:1,22:1,23:1,24:1,26:1,27:1,28:1,30:1,32:1,33:1,39:1,40:1,43:1,44:1,
  47:1,49:1,50:1,51:1,57:1,58:0,59:1,60:2,61:0,62:1,65:1,67:1,69:1},
 '71837':{9:1,19:1,26:3,40:1,41:1,42:1,43:0,44:1,45:1,47:1,48:1,49:1,50:1,51:1,
  52:1,53:1,54:1,55:1,56:1,57:1,58:1,59:1,60:1,61:1,62:1,63:1,65:0,66:1,67:1,68:1,70:1}
};
const decalLoader=new T.TextureLoader();
async function decalTextures(images,records){
 const keys=[...new Set(Object.values(records).flat())];
 const pairs=await Promise.all(keys.map(async key=>{
  if(!images[key])throw Error('Missing sticker '+key);
  const texture=await decalLoader.loadAsync(images[key]);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  return [key,texture];
 }));
 return Object.fromEntries(pairs);
}
function stickerPlanes(mesh,assets,code,records){
 const keys=records[mesh.userData.ref]||[];
 return keys.map(key=>stickerPlane(mesh,assets,code,key));
}
function stickerPlane(mesh,assets,code,rec){
 const e=mesh.userData;
 if(!assets[rec])throw Error('Missing print '+code+'/'+rec);
 const id=Number.parseInt(rec,10),part=String(e.part);
 const tex=assets[rec].clone();
 tex.needsUpdate=true;
 const material=new T.MeshLambertMaterial({map:tex,transparent:true,alphaTest:.025,side:T.DoubleSide,
   depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,toneMapped:false});
 const bounds=mesh.geometry.boundingBox,d=bounds.getSize(V()).multiplyScalar(1/decalUnit);
 const mid=bounds.getCenter(V()).multiplyScalar(1/decalUnit);
 let turn=stickerTurns[code]?.[id]||0;
 const m=mesh.matrix.elements,up=V(m[1],m[5],m[9]);
 const surface=(fn,cols=1,rows=1)=>{
  const geom=new T.PlaneGeometry(1,1,cols,rows);
  const {position,uv}=geom.attributes;
  for(let i=0;i<position.count;i++){
   const u=uv.getX(i),v=uv.getY(i),p=fn(u,v).multiplyScalar(decalUnit);
   position.setXYZ(i,p.x,p.y,p.z);
  }
  geom.computeBoundingBox();geom.computeBoundingSphere();geom.computeVertexNormals();
  tex.center.set(.5,.5);tex.rotation=turn*Math.PI/2;
  const print=new T.Mesh(geom,material);
  print.userData={stickerPlane:true,set:code,art:rec,ref:e.ref};
  print.renderOrder=2;
  return print;
 };
 const flat=(center,right,top,w,h)=>surface((u,v)=>center.clone().addScaledVector(right,(u-.5)*w).addScaledVector(top,(v-.5)*h));
 const face=(normal,center,w,h,vertical=V(0,1,0))=>{
  const right=vertical.clone().cross(normal).normalize();
  return flat(center.clone().addScaledVector(normal,.18),right,vertical,w,h);
 };
 // The LXF models use several older part variants. A sticker is anchored to
 // the printable panel, excluding studs, hinges, window frames and clips.
 if(code==='70620'||code==='70657'){
  if(part==='44676a'||part==='2335'){
   const trapezoid=part==='44676a';
   const side=(rec==='03'||rec==='17b')?-1:1;
   material.side=T.FrontSide;
   return face(V(side,0,0),V(2*side,trapezoid?-22:-20,-30),trapezoid?32:36,36,V(0,0,1));
  }
  if(part==='30292a'){
   const side=id===18?-1:1;
   return face(V(side,0,0),V(side*1.5,0,-82.5),54,125,V(0,0,1));
  }
  if(part==='60803')return face(V(0,0,-1),V(0,-65.75,-2),67,124);
  if(part==='57895'){
   // Docks, p.327. The active screen is landscape. Spare screens lie flat.
   if(id===14)return face(V(0,0,-1),V(0,-65.75,-2),124,67,V(-1,0,0));
   return face(V(0,0,1),V(0,-65.75,2),124,67,V(-1,0,0));
  }
  if(part==='60601'){
   const side=code==='70620'?1:-1;
   return face(V(0,0,side),V(0,-21.5,side>0?7:3),29,33);
  }
  if(part==='60581'){
   // The drinks label is inside the recessed top lip, not on the full pane.
   if(code==='70657')return face(V(0,0,1),V(0,-16,-6.2),64,20);
   return face(V(0,0,-1),V(0,-36,-10),74,64);
  }
  if(part==='30413')return face(V(0,0,-1),V(0,-13,-10),id===1?65:64,19);
  if(part==='3245b'){
   const side=code==='70657'&&id===13?1:-1;
   return face(V(0,0,side),V(0,-24,10*side),36,43);
  }
  if(part==='30145')return face(V(1,0,0),V(20,-20,0),35,35);
  if(part==='3010')return face(V(0,0,1),V(0,-12,10),71,21);
  if(part==='30261')return face(V(0,0,1),V(0,0,9),36,36,V(0,Math.sign(up.y),0));
  if(code==='70620'&&id===43){
   // City, book 2 p.108. 3707 and 4762 form the single 2 x 3 panel.
   return face(V(0,1,0),V(0,0,-10),36,55,V(0,0,-1));
  }
  if(code==='70657'&&(id===43||id===44))return face(V(0,1,0),V(0,0,0),17,36,V(1,0,0));
 }
 // Actual curved profiles of the LDraw parts. Parameterize by arc length
 // so the printed design follows the facets instead of floating above them.
 const sweep=(profile,width,flip=false,across=false,normal=1)=>{
  const length=[0];
  for(let i=1;i<profile.length;i++)length.push(length[i-1]+Math.hypot(profile[i][0]-profile[i-1][0],profile[i][1]-profile[i-1][1]));
  return surface((u,v)=>{
   if(across)[u,v]=[1-v,u];
   if(flip){u=1-u;v=1-v}
   const pos=1.5+(length.at(-1)-3)*(1-v);
   const j=length.findIndex(x=>x>=pos),f=(pos-length[j-1])/(length[j]-length[j-1]);
   const [y,z]=profile[j-1],[Y,Z]=profile[j];
   return V((u-.5)*width*normal,y+(Y-y)*f+normal*(Z-z)*.03,z+(Z-z)*f-normal*(Y-y)*.03);
  },across?60:1,across?1:60);
 };
 const slope=[[16,-20],[15.65,-12.62],[14.6,-5.36],[12.88,1.65],[10.51,8.28],[7.53,14.44],[4,20]];
 if(part==='15068'){
  if(code==='71799')return sweep(slope,36,false,true);
  return sweep(slope,36);
 }
 if(part==='32803')return sweep(slope.map(([y,z])=>[-y+.06,z-10]),36,false,false,-1);
 if(part==='93273'){
  const half=slope.map(([y,z])=>[y,z+20]);
  return sweep([...half.slice(1).reverse().map(([y,z])=>[y,-z]),...half],17,up.x>0,true);
 }
 if(part==='6081'){turn=1;return sweep([[0,10],[-1.52,17.65],[-5.86,24.14],[-12.35,28.48],[-20,30],[-32,30]],76)}
 if(part==='5065'){
  const arc=Array.from({length:13},(_,i)=>[80*Math.cos(i*Math.PI/24)-80,10+80*Math.sin(i*Math.PI/24)]);
  return sweep(arc,114,false,true);
 }
 if(part==='2395'||part==='2403'){
  const sign=part==='2395'?1:-1;
  const profile=[[9,0],[8.34,8.56],[6.37,16.97],[3.12,25.1],[-1.35,32.79],[-6.96,39.92],[-13.63,46.37]];
  return surface((u,v)=>{
   const a=5.53*(sign===1?1-u:u)+.1,k=Math.floor(a),f=a-k;
   const [x,y]=profile[k],[X,Y]=profile[k+1];
   return V(sign*(x+f*(X-x)+.22),y+f*(Y-y),7-39*v);
  },72,1);
 }
 if(part==='27507'){
  // Original centre (120.23,388.22) and bounds [44,454,213,513].
  // The two cut edges span radii 95.48 to 126.64 in the scan.
  return surface((u,v)=>{
   const x=(169*u-76.23)/1.587,y=(124.78-59*v)/1.587,a=Math.PI/4+.091;
   return V(y*Math.cos(a)+x*Math.sin(a),.17,y*Math.sin(a)-x*Math.cos(a));
  });
 }
 if(part==='3941')return surface((u,v)=>{
  const a=(u-.5)*1.8,r=20*Math.cos(Math.PI/16)/Math.cos((a+Math.PI*2)%(Math.PI/8)-Math.PI/16)+.16;
  return V(r*Math.sin(a),-10+(v-.5)*17.5,r*Math.cos(a));
 },36,1);
 if(part==='85984')return flat(V(0,10,.45),V(1,0,0),V(0,.515,-.857),36,19);
 if(part==='51000')return face(V(1,0,0),V(2,-60,-60),94,112);
 if(part==='30292')return face(V(1,0,0),V(1.5,0,-82),54,127,V(0,0,1));
 if(part==='24093')return face(V(1,0,0),V(2,0,-18.7),27.5,44);
 if(part==='57895'){
  if(code==='71837'&&id===48)return face(V(0,0,1),V(0,-65.7,2),124,67,V(1,0,0));
  return face(V(0,0,1),V(0,-65.7,2),67,124);
 }
 if(part==='60616a'){
  if(code==='71837'){
   const side=id===65?-1:1;
   return face(V(0,0,side),V(32,-70,2*side),125,62,V(1,0,0));
  }
  const square=code==='71799';
  return face(V(0,0,1),V(32,-32,2),square?44:39,square?44:47);
 }
 if(part==='87552'||part==='15207'||part==='23969'){
  const width=part==='15207'?76:36;
  const top=part==='87552'?V(1,0,0):V(0,1,0);
  return face(V(0,0,-1),V(0,part==='87552'?-24:-12,-10),part==='87552'?30:width,part==='87552'?36:21,top);
 }
 if(part==='59349')return face(V(0,0,1),V(0,-60,10),106,106);
 if(part==='19727')return face(V(0,0,1),V(0,0,26),29,29,V(1,0,0));
 if(part==='15210'||part==='30261')return face(V(0,0,1),V(0,0,part==='15210'?13:9),36,36);
 if(part==='3004')return face(V(0,0,1),V(0,-12,10),21,36,V(Math.sign(up.x),0,0));
 if(part==='3245c')return face(V(0,0,1),V(0,-24,10),36,43);
 if(part==='35477')return face(V(0,0,1),V(0,-16,10),55,29);
 if(part==='6179')return face(V(0,1,0),V(0,0,10),76,56,V(0,0,1));
 if(part==='22385'||part==='5520')return face(V(0,1,0),V(0,0,part==='5520'?0:-2.7),part==='5520'?36:30,part==='5520'?36:48,V(0,0,-1));
 const inverse=['11203','3395','3567'].includes(part);
 const normal=V(0,inverse?-1:1,0);
 let zUp=V(0,0,-1);
 if(Math.abs(up.x)>.82)zUp=V(Math.sign(up.x),0,0);
 else if(Math.abs(up.z)>.82)zUp.z=Math.sign(up.z);
 let w=d.x,h=d.z;
 if(part==='30350b'){h=60;mid.z=0}
 if(zUp.x)[w,h]=[h,w];
 const ratio=tex.image.width/tex.image.height;
 if(Math.abs(Math.log(w/h))>.22&&Math.abs(Math.log(ratio))>.22&&((w>h)!==((turn%2?1/ratio:ratio)>1)))turn=(turn+1)%4;
 const aspect=turn%2?1/ratio:ratio,scale=Math.min((w-3)/aspect,h-3);
 mid.y=inverse?-8:(part==='2723'?-3:0);
 return face(normal,mid,scale*aspect,scale,zUp);
}
