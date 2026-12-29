// 70657, step 220. The imported lid floats .50 stud above its seat.
// Leave the barrel at its original height (only .125 clearance at full drop).
function alignSetParts(parts,unit){
 const barrel=parts.get(978),lid=parts.get(917),hook=parts.get(916);
 // The .20 lip nests in the .20 recess under the .40 lid.
 lid.position.copy(barrel.position);
 lid.position.y+=.4*unit;
 // Keep the hook bend seated through the lifting eye, clear of the boom.
 hook.position.copy(lid.position);
 hook.position.y+=3.175*unit;

 // The two 30153 gems are 1.10 tall each. Stagger their stems in the
 // 1.60-deep bore so their crowns clear both the rim and the centre post.
 for(const [id,sign] of [[979,-1],[920,1]]){
  const gem=parts.get(id);
  gem.position.copy(barrel.position).addScaledVector(V(.328*sign,-.8+.045*sign,.09*sign),unit);
  gem.quaternion.setFromEuler(new T.Euler(0,2.49,-.3904+(sign<0?Math.PI:0),'YZX'));
 }
}
