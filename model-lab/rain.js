// One batch of world-space rain. Cache a coarse roof height for each column
// instead of raycasting thousands of drops against every building each frame.
function streetRain(scene,bounds,render,small){
 let drops=null,frame=0,last=0;
 const time={value:0},step=.32;
 function rebuild(){
  if(bounds.isEmpty())return;
  const min=bounds.min.clone(),max=bounds.max.clone();
  min.x-=5;min.z-=5;max.x+=5;max.z+=5;max.y+=15;
  const cols=Math.ceil((max.x-min.x)/step),rows=Math.ceil((max.z-min.z)/step);
  const heights=new Float32Array(rows*cols),temp=new T.Matrix4(),box=new T.Box3();
  function cover(geometry,matrix){
   box.copy(geometry.boundingBox).applyMatrix4(matrix);
   const left=Math.max(0,Math.floor((box.min.x-min.x)/step)),right=Math.min(cols-1,Math.floor((box.max.x-min.x)/step));
   const near=Math.max(0,Math.floor((box.min.z-min.z)/step)),far=Math.min(rows-1,Math.floor((box.max.z-min.z)/step));
   for(let z=near;z<=far;z++)for(let x=left;x<=right;x++){
    const i=z*cols+x;heights[i]=Math.max(heights[i],box.max.y);
   }
  }
  scene.updateMatrixWorld(true);
  scene.traverseVisible(o=>{
   if(!o.isMesh||!o.geometry.boundingBox||o.userData.stickerPlane)return;
   if(o.isInstancedMesh){
    if(!o.userData.parts&&o.name!=='water-16x16')return;
    for(let i=0;i<o.count;i++){o.getMatrixAt(i,temp);cover(o.geometry,temp.premultiply(o.matrixWorld))}
   }else if(o.userData.part!=null)cover(o.geometry,o.matrixWorld);
  });
  const n=Math.min(small?11500:26500,Math.ceil((max.x-min.x)*(max.z-min.z)*8));
  const points=new Float32Array(n*6),data=new Float32Array(n*6);
  for(let i=0;i<n;i++){
   const x=Math.random()*(max.x-min.x),z=Math.random()*(max.z-min.z);
   const floor=heights[Math.floor(z/step)*cols+Math.floor(x/step)],seed=Math.random(),speed=11+Math.random()*6;
   for(let k=0;k<2;k++){
    const j=6*i+3*k;
    points[j]=min.x+x;points[j+1]=floor;points[j+2]=min.z+z;
    data[j]=seed;data[j+1]=speed;data[j+2]=k;
   }
  }
  if(!drops){
   const material=new T.ShaderMaterial({transparent:true,depthWrite:false,
    uniforms:{time,top:{value:0}},
    vertexShader:`attribute vec3 motion;uniform float time,top;varying float alpha;
     void main(){
      vec3 p=position; float h=max(.5,top-p.y);
      float t=fract(motion.x-time*motion.y/h);
      p.y+=h*t+motion.z*motion.y*.021;p.x+=motion.z*.045;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      alpha=(.12+.31*motion.z)*smoothstep(.4,2.,-mv.z)*(1.-smoothstep(36.,95.,-mv.z));
      gl_Position=projectionMatrix*mv;
     }`,
    fragmentShader:`varying float alpha;void main(){gl_FragColor=vec4(.75,.87,1.,alpha);}`});
   drops=new T.LineSegments(new T.BufferGeometry(),material);
   drops.name='weather-rain';drops.frustumCulled=false;drops.renderOrder=5;scene.add(drops);
  }else{drops.geometry.dispose();drops.geometry=new T.BufferGeometry()}
  drops.material.uniforms.top.value=max.y;
  drops.geometry.setAttribute('position',new T.BufferAttribute(points,3));
  drops.geometry.setAttribute('motion',new T.BufferAttribute(data,3));
 }
 function animate(now){
  frame=requestAnimationFrame(animate);
  if(now-last<40||document.hidden)return;
  time.value+=Math.min(now-last,100)/1000;last=now;
  // The main menu already renders on its own during a camera orbit.
  if(!document.body.hasAttribute('data-orbiting'))render();
 }
 function set(active,refresh=false){
  if(active&&(!drops||refresh))rebuild();
  if(!drops)return;
  drops.visible=active;
  if(active&&!frame)frame=requestAnimationFrame(animate);
  if(!active){cancelAnimationFrame(frame);frame=0}
 }
 return {set};
}
