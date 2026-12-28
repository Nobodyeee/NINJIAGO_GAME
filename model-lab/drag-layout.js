// All proposals use stud coordinates. Only a candidate passing check() may be saved.
function locate(arr,id){return arr.find(p=>p.id===id)}
function sameLayout(a,b){
 return a.length===b.length&&a.every(p=>{
  const q=locate(b,p.id);
  return q&&q.r===p.r&&q.x===p.x&&q.z===p.z;
 });
}
function axisOf(arr){
 const boxes=arr.map(box);
 if(boxes.length<2)return null;
 if(boxes.every(b=>b.z===boxes[0].z&&b.d===boxes[0].d))return 'x';
 if(boxes.every(b=>b.x===boxes[0].x&&b.w===boxes[0].w))return 'z';
 return null;
}
function packLine(arr,axis,origin){
 const extent=axis==='x'?'w':'d';
 return arr.map(item=>{
  const p={...item,[axis]:origin};
  origin+=box(p)[extent];
  return p;
 });
}
function seams(piece,anchors){
 const options=new Map();
 for(const a of anchors)for(const side of 'EWNS')for(const end of [false,true]){
  const p=snap(piece,a,side,end);
  options.set(p.x+','+p.z,p);
 }
 return [...options.values()];
}
function compact(arr,id){
 const rest=arr.filter(p=>p.id!==id);
 if(!rest.length||!check(rest))return rest;
 const axis=axisOf(arr);
 if(axis)return packLine(rest.sort((a,b)=>a[axis]-b[axis]),axis,Math.min(...arr.map(p=>p[axis])));
 // Removing a bridge can split a corner layout. Translate connected groups as units.
 const pending=new Set(rest),groups=[];
 while(pending.size){
  const group=[pending.values().next().value];
  pending.delete(group[0]);
  for(const p of group)for(const other of pending){
   if(adjacent(box(p),box(other))>0){group.push(other);pending.delete(other)}
  }
  groups.push(group);
 }
 groups.sort((a,b)=>b.length-a.length);
 let fixed=groups.shift();
 while(groups.length){
  let best=null;
  for(const group of groups)for(const p of group)for(const dest of seams(p,fixed)){
   const dx=dest.x-p.x,dz=dest.z-p.z,score=dx*dx+dz*dz;
   if(best&&score>=best.score)continue;
   const test=fixed.concat(group.map(q=>({...q,x:q.x+dx,z:q.z+dz})));
   if(!check(test))best={score,group,test};
  }
  if(!best)return null;
  fixed=best.test;
  groups.splice(groups.indexOf(best.group),1);
 }
 return fixed;
}
function placements(arr,piece){
 const id=piece.id,current=locate(arr,id),list=[];
 const keep=(items,kind)=>{
  if(!check(items))list.push({items,p:locate(items,id),kind});
 };
 const axis=axisOf(arr);
 if(current&&axis){
  const sorted=[...arr].sort((a,b)=>a[axis]-b[axis]);
  const rest=sorted.filter(p=>p.id!==id);
  for(let i=0;i<=rest.length;i++){
   const order=rest.slice();
   order.splice(i,0,piece);
   keep(packLine(order,axis,sorted[0][axis]),'排入街道');
  }
 }
 if(current)keep(arr.map(p=>p.id===id?piece:p),'原位');
 const base=compact(arr,id);
 if(!base)return list;
 if(!base.length){keep([piece],'原位');return list}
 for(const dest of seams(piece,base))keep([...base,dest],'边沿吸附');
 if(current&&!axis){
  for(const other of base){
   const test=arr.map(p=>p.id===id?{...piece,x:other.x,z:other.z}:p.id===other.id?{...p,x:current.x,z:current.z}:p);
   keep(test,'互换位置');
  }
 }
 return list;
}
