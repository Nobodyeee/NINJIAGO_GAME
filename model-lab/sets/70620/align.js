function alignSetParts(parts,unit){
 // Book 2, step 122 shows two yellow plate layers below the toothed strip.
 // The GLB has only one here. Match the racks above and below, representing
 // both layers with the existing backers while keeping their wall faces fixed.
 const rackX=parts.get(598).position.x;
 for(const ref of [1347,1344,1346])parts.get(ref).position.x=rackX;
 for(const ref of [1343,1345]){
  const plate=parts.get(ref);
  plate.position.x=rackX+.4*unit;
  plate.scale.y=2; // local +Y points towards -X
 }
 // At rest one tooth points along +X. Centre it in the nearest rack gap.
 const gear=parts.get(156),pitch=.4;
 const offset=(parts.get(1347).position.y-gear.position.y)/unit;
 gear.rotation.z=(offset/pitch-Math.round(offset/pitch))*2*Math.PI/16;
}
