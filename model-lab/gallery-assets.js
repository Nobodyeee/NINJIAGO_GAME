// Leave the large payloads as inert text until a particular view needs them.
function inlineBytes(name){
 const text=document.getElementById('asset-'+name).textContent;
 const raw=atob(text),bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 return bytes;
}
async function unpack(name){
 const bytes=onlineAsset?await onlineAsset(name):inlineBytes(name);
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function textAsset(name){
 return new TextDecoder().decode(await unpack(name));
}
window.districtStickers=async code=>JSON.parse(await textAsset('stickers-'+code));
let modelIndex;
// GLTFLoader checks instanceof ArrayBuffer inside the viewer. Allocate in that
// frame's realm so the final GLB can be passed to it without cloning the file.
window.districtModel=async (code,Bytes=Uint8Array)=>{
 modelIndex??=textAsset('models').then(JSON.parse).catch(e=>{modelIndex=null;throw e});
 const [size,copies]=(await modelIndex)[code];
 if(onlineAsset){
  const names=['header-'+code,...Object.keys(copies)];
  if(code!=='figures')names.push('stickers-'+code);
  await onlineAsset.prepare(names);
 }
 const file=new Bytes(size);
 file.set(await unpack('header-'+code));
 for(const [name,ranges] of Object.entries(copies)){
  const data=await unpack(name);
  // Restore uint32 indices before copying. Repeated parts can reference the
  // same block in different orders in different models.
  let bytes=data;
  if(name[0]==='i'){
   const count=data.length/2,indices=new Uint32Array(count);
   let value=0;
   for(let k=0;k<count;k++)indices[k]=value=(value+data[k]+(data[count+k]<<8))&65535;
   bytes=new Uint8Array(indices.buffer);
  }
  for(let i=0;i<ranges.length;i+=3)file.set(bytes.subarray(ranges[i],ranges[i]+ranges[i+2]),ranges[i+1]);
 }
 return file.buffer;
};
