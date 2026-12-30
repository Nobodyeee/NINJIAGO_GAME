// A water cell has the same vertical stack as the shoreline in the imported
// models. Dimensions are in studs until the root applies the scene scale.
function makeWaterBoard(scene,unit,lighting){
 const {width,depth,step}=boardSize,half=step/2,capacity=width*depth/(step*step);
 const root=new T.Group(),bounds=new T.Box3();
 root.name='water-board';root.scale.setScalar(unit);scene.add(root);
 function layer(name,geometry,material){
  geometry.computeBoundingBox();
  const mesh=new T.InstancedMesh(geometry,material,capacity);
  mesh.name=name;mesh.count=0;root.add(mesh);
  return mesh;
 }
 // One base plate and one solid black plate per cell, including the studs
 // seen through the clear blue top. All cells share three draw batches.
 const base=layer('baseplate',new T.BoxGeometry(step,.2,step).translate(0,-.1,0),
  new T.MeshStandardMaterial({color:0x646464,roughness:.58}));
 const pieces=[new T.BoxGeometry(step,.4,step).translate(0,.2,0)];
 const stud=new T.CylinderGeometry(.30,.30,.20,12,1,false);
 for(let x=.5;x<step;x++)for(let z=.5;z<step;z++){
  pieces.push(stud.clone().translate(x-half,.50,z-half));
 }
 const black=layer('black-plate',mergeGeometries(pieces),
  new T.MeshStandardMaterial({color:0x1b2a34,roughness:.58}));
 const edge=.055,s=half-edge,shape=new T.Shape();
 shape.moveTo(-s,-s);shape.lineTo(s,-s);shape.lineTo(s,s);shape.lineTo(-s,s);shape.closePath();
 const tile=new T.ExtrudeGeometry(shape,{depth:.4-2*edge,bevelThickness:edge,bevelSize:edge,bevelSegments:1});
 tile.rotateX(-Math.PI/2).translate(0,.4+edge,0);
 // A single front surface approximates the two .5-opacity faces of the
 // shoreline tiles without drawing coplanar back faces on the black plate.
 const water=layer('water-16x16',tile,new T.MeshStandardMaterial({color:0xaee9ef,
  transparent:true,opacity:.75,depthWrite:false,roughness:.44,side:T.FrontSide}));
 lighting.prepare(root);
 const matrix=new T.Matrix4();
 function place(items,skip,dragImage){
  // The canvas used as a drag image must only contain the picked building.
  root.visible=!dragImage;
  if(dragImage)return;
  const span=layoutExtent(items.length?items:layout);
  const x0=span.x-Math.floor((width-span.w)/(2*step))*step;
  const z0=span.z-Math.floor((depth-span.d)/(2*step))*step;
  const occupied=items.filter(p=>p.id!==skip).map(box);
  bounds.min.set(x0,-.2,z0).multiplyScalar(unit);
  bounds.max.set(x0+width,.8,z0+depth).multiplyScalar(unit);
  let n=0;
  for(let z=z0;z<z0+depth;z+=step)for(let x=x0;x<x0+width;x+=step){
   if(occupied.some(p=>x>=p.x&&x<p.x+p.w&&z>=p.z&&z<p.z+p.d))continue;
   matrix.makeTranslation(x+half,0,z+half);
   for(const mesh of [base,black,water])mesh.setMatrixAt(n,matrix);
   n++;
  }
  for(const mesh of root.children){
   mesh.count=n;mesh.instanceMatrix.needsUpdate=true;
   mesh.computeBoundingSphere();
  }
  root.updateMatrixWorld(true);
 }
 return {root,water,bounds,place};
}
