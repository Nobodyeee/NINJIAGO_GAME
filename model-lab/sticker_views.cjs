// Optional offline close-ups for the sticker proof page, from the packaged viewer itself.
// Run after district.package(). Requires playwright and Edge or Chromium.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const dir=__dirname;
const sizes={'70620':55,'70657':56,'71741':66,'71799':72,'71837':80,figures:1};
const previewsOnly=process.argv.includes('--previews-only');
const requested=process.argv.slice(2).filter(arg=>arg!=='--previews-only');
const scenes=requested.length?requested:Object.keys(sizes);
async function capture(){
 const {T,model,renderer,scene}=window.audit;
 const V=(...a)=>new T.Vector3(...a);
 const pieces=[],marks=[];
 model.updateMatrixWorld(true);
 model.traverse(m=>{
  if(!m.isMesh)return;
  if(m.userData.stickerPlane)marks.push(m);
  else {
   if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
   const b=m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
   pieces.push([m,b]);
  }
 });
 const camera=new T.OrthographicCamera();
 renderer.setPixelRatio(1);
 renderer.setSize(448,344,false);
 renderer.setClearColor(0xe9efec,1);
 const output=[];
 for(const mark of marks){
  const {ref,art}=mark.userData;
  const geo=mark.geometry;
  const normal=V(),pos=geo.getAttribute('position'),ns=geo.getAttribute('normal');
  const points=Array.from({length:pos.count},(_,i)=>{
   normal.add(V().fromBufferAttribute(ns,i));
   return V().fromBufferAttribute(pos,i).applyMatrix4(mark.matrixWorld);
  });
  normal.normalize().transformDirection(mark.matrixWorld);
  const up=Math.abs(normal.y)>.82?V(0,0,-1):V(0,1,0);
  // Match the view in Docks step 192. The lamp is on the left.
  const cards=mark.userData.set==='70657'&&['43','44'].includes(art);
  if(cards)up.set(-.87,0,-.5);
  const right=up.clone().cross(normal).normalize();
  up.crossVectors(normal,right).normalize();
  const center=new T.Box3().setFromPoints(points).getCenter(V());
  const radius=Math.max(...points.map(p=>p.distanceTo(center)));
  if(cards)center.x+=art==='43' ? .16 : -.16;
  const span=cards?1.32:Math.max(1.42,3.5*radius);
  const look=normal.clone().addScaledVector(right,.12).addScaledVector(up,.12).normalize();
  const depth=Math.max(...points.map(p=>p.clone().sub(center).dot(look)));
  const front=depth+Math.min(.17,radius*.34);
  for(const [m,b] of pieces){
   const close=b.distanceToPoint(center)<span*1.3;
   m.visible=close&&(m===mark.parent||b.getCenter(V()).sub(center).dot(look)<front);
   if(cards&&['101','102','103','104','105','106','107'].includes(String(m.userData.ref)))m.visible=false;
  }
  // Hide foreground pieces only in this isolated proof render. Cast from
  // the actual print surface to handle closed boxes and stacked posters.
  const near=pieces.filter(([m,b])=>m.visible&&m!==mark.parent&&b.distanceToPoint(center)<radius+front+.15);
  const ray=new T.Raycaster(V(),look,.001,front+radius+.1);
  const cols=geo.parameters.widthSegments,rows=geo.parameters.heightSegments;
  for(const u of [.09,.32,.5,.68,.91])for(const v of [.09,.32,.5,.68,.91]){
   const i=Math.floor(u*cols),j=Math.floor(v*rows);
   const row=k=>points[k*(cols+1)+i].clone().lerp(points[k*(cols+1)+i+1],u*cols-i);
   const at=row(j).lerp(row(j+1),v*rows-j);
   ray.ray.origin.copy(at);
   ray.far=front-at.sub(center).dot(look)+.05;
   for(const [m,b] of near){
    if(!m.visible||!ray.ray.intersectsBox(b))continue;
    if(ray.intersectObject(m,false).length)m.visible=false;
   }
  }
  camera.up.copy(up);
  camera.position.copy(center).addScaledVector(look,15);
  camera.lookAt(center);
  camera.left=-span*448/688;camera.right=-camera.left;
  camera.top=span*.5;camera.bottom=-camera.top;
  camera.near=15-front;camera.far=15+span*1.32;
  camera.updateProjectionMatrix();
  renderer.render(scene,camera);
  output.push([ref,art,renderer.domElement.toDataURL('image/webp',.89).split(',')[1]]);
 }
 return output;
}
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try {
  for(const scene of scenes){
   const code=scene==='figures'?'71837':scene;
   const folder=path.join(dir,'stickers',code,'views');
   fs.mkdirSync(folder,{recursive:true});
   const page=await browser.newPage({viewport:{width:672,height:904}});
   page.on('pageerror',e=>console.error(e.message.slice(0,220)));
   const file=path.join(dir,'..',scene+'.html');
   const html=fs.readFileSync(file,'utf8').replace("document.body.dataset.loaded='full';","window.audit={T,renderer,scene,model};document.body.dataset.loaded='full';");
   await page.setContent(html,{waitUntil:'domcontentloaded',timeout:60000});
   await page.waitForFunction(()=>!!window.audit,null,{timeout:45000});
   if(scene!=='figures'){
    await page.addStyleTag({content:'body > :not(canvas){display:none!important}'});
    await page.screenshot({path:path.join(dir,'previews',code+'.png')});
   }
   if(previewsOnly){await page.close();continue}
   const result=await page.evaluate(capture);
   if(result.length!==sizes[scene])throw Error('Missing stickers on '+scene);
   for(const [ref,key,data] of result)fs.writeFileSync(path.join(folder,key+'-'+ref+'.webp'),Buffer.from(data,'base64'));
   console.log(scene,result.length);
   await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,450));process.exitCode=1});
