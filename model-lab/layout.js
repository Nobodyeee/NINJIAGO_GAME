// Coordinates are integer studs at the upper-left corner in plan view.
const boardSize={width:192,depth:128,step:16};
function layoutExtent(items){
 const rects=items.map(box);
 const x=Math.min(...rects.map(p=>p.x)),z=Math.min(...rects.map(p=>p.z));
 return {x,z,w:Math.max(...rects.map(p=>p.x+p.w))-x,d:Math.max(...rects.map(p=>p.z+p.d))-z};
}
const defaultLayout=[
 {"id":"70657","x":48,"z":0,"r":0},
 {"id":"71741","x":0,"z":0,"r":2},
 {"id":"70620","x":96,"z":0,"r":3},
 {"id":"71837","x":96,"z":32,"r":0},
 {"id":"71799","x":32,"z":32,"r":0}
];
function box(p){
 const [w,d]=catalog[p.id].size;
 return {...p,w:p.r%2?d:w,d:p.r%2?w:d};
}
function adjacent(a,b){
 const dx=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x);
 const dz=Math.min(a.z+a.d,b.z+b.d)-Math.max(a.z,b.z);
 if(dx>0&&dz>0)return -1;
 if(!dx && dz===Math.min(a.d,b.d) && (a.z===b.z||a.z+a.d===b.z+b.d))return dz;
 if(!dz && dx===Math.min(a.w,b.w) && (a.x===b.x||a.x+a.w===b.x+b.w))return dx;
 return 0;
}
function check(arr){
 if(!Array.isArray(arr)||arr.length<1||arr.length>Object.keys(catalog).length)return '布局中需保留至少一套模型。';
 if(arr.some(p=>!p||typeof p!=='object'))return '布局数据有误。';
 if(new Set(arr.map(p=>p.id)).size!==arr.length)return '每套模型只放置一次。';
 for(const p of arr){
  if(!Object.hasOwn(catalog,p.id)||typeof p.id!=='string'||![0,1,2,3].includes(p.r)||
    ![p.x,p.z].every(v=>Number.isSafeInteger(v)&&v%boardSize.step===0&&Math.abs(v)<512))return '坐标、套装编号或方向不正确。';
 }
 const span=layoutExtent(arr);
 if(span.w>boardSize.width||span.d>boardSize.depth)return '布局超过 192 × 128 格底板，请换一条边或旋转套装。';
 const a=arr.map(box),visited=new Set([0]);
 for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){
  if(adjacent(a[i],a[j])<0)return '底板与'+catalog[a[j].id].name+'或'+catalog[a[i].id].name+'重叠，请换一条边。';
 }
 for(let k of visited)for(let j=0;j<a.length;j++)if(adjacent(a[k],a[j])>0)visited.add(j);
 return visited.size===a.length?'':'会使街区断开，请换一条边或先移动相邻套装。';
}
function snap(p,anchor,side,end){
 const a=box(anchor),b=box(p);
 const horizontal=side==='E'||side==='W';
 const x=horizontal?(side==='E'?a.x+a.w:a.x-b.w):a.x+(end?a.w-b.w:0);
 const z=horizontal?a.z+(end?a.d-b.d:0):(side==='S'?a.z+a.d:a.z-b.d);
 return {id:p.id,r:p.r,x,z};
}
function normalize(arr){
 const x=Math.min(...arr.map(p=>p.x)),z=Math.min(...arr.map(p=>p.z));
 return arr.map(p=>({id:p.id,x:p.x-x,z:p.z-z,r:p.r}));
}
