// Only the Pages build uses the network. A completed chunk is shared between
// views; switching screens or retrying never restarts the whole download.
const webFiles=@FILES@;
const onlineAsset=(()=>{
 const cache=new Map(),queue=[],meter=document.createElement('div');
 meter.id='transfer';meter.setAttribute('role','status');meter.hidden=true;
 meter.style.cssText='position:fixed;z-index:10;max-width:92vw;bottom:12px;right:12px;padding:7px 14px;background:#171517ed;color:#fff1d9;border-radius:4px;font:13px/1.4 system-ui;pointer-events:none';
 document.body.append(meter);
 let active=0,scheduled=0,received=0,retrying=0,lastError=false;
 function progress(){
  meter.hidden=active===0&&!queue.length;
  if(!meter.hidden)meter.textContent=(retrying?'连接较慢，正在重试':'正在加载')+' · '+Math.min(100,Math.floor(100*received/scheduled))+'%　'+(received/1e6).toFixed(1)+' / '+(scheduled/1e6).toFixed(1)+' MB';
 }
 async function download(url,size){
  for(let attempt=0;attempt<3;attempt++){
   const controller=new AbortController();let offset=0,timer;
   const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>controller.abort(),14000)};
   try{
    if(attempt){retrying++;progress();await new Promise(resolve=>setTimeout(resolve,attempt*650))}
    arm();
    const res=await fetch(url,{signal:controller.signal,cache:attempt?'reload':'default'});
    if(!res.ok)throw Error('资源请求失败 '+res.status);
    const bytes=new Uint8Array(size),reader=res.body.getReader();
    for(;;){
     const {value,done}=await reader.read();if(done)break;
     arm();bytes.set(value,offset);offset+=value.length;received+=value.length;progress();
    }
    if(offset!==size)throw Error('文件传输不完整');
    return bytes;
   }catch(error){
    controller.abort();received-=offset;
    if(attempt===2){cache.delete(url);lastError=true;throw error}
   }finally{clearTimeout(timer);if(attempt)retrying--}
  }
 }
 function pump(){
  while(active<4&&queue.length){
   const job=queue.shift();active++;
   download(job.url,job.size).then(job.resolve,job.reject).finally(()=>{active--;pump()});
  }
  progress();
 }
 function file([url,size]){
  if(!cache.has(url)){
   if(!active&&!queue.length)scheduled=received=0;
   scheduled+=size;
   cache.set(url,new Promise((resolve,reject)=>queue.push({url,size,resolve,reject})));
   pump();
  }
  return cache.get(url);
 }
 async function read(name){
  const slices=webFiles[name];
  const chunks=await Promise.all(slices.map(file));
  if(chunks.length===1)return chunks[0].subarray(slices[0][2],slices[0][3]);
  const bytes=new Uint8Array(slices.reduce((sum,[,,start,end])=>sum+end-start,0));
  let offset=0;
  slices.forEach(([,,start,end],i)=>{bytes.set(chunks[i].subarray(start,end),offset);offset+=end-start});
  return bytes;
 }
 read.prepare=names=>Promise.all(names.flatMap(n=>webFiles[n]).map(file));
 read.failed=()=>lastError;
 read.resume=()=>{lastError=false};
 return read;
})();
