// World-space centres of the two fighting clearings. Sunlight, the
// character surface and the understory share the same coordinates.
export const clearings=[[-78,130,1],[221,-65,1.16]]
const position=([x,z])=>'vec2('+x.toFixed(1)+','+z.toFixed(1)+')'
export const lightSites=`
  vec3 gladeSun(){return normalize(vec3(-.52,.87,-.44));}
  // The floating point scene target retains values above opaque alpha.
  // Byte targets clamp to one and keep the depth-based lighting path.
  float gladeAlpha(vec3 direction){
    return 1.625+.5*clamp(dot(direction,gladeSun()),-1.,1.);
  }
  float gladeIncidence(float a){return clamp(2.*(a-1.625),-1.,1.);}
  const vec2 groveSite=${position(clearings[0])};
  const vec2 jungleSite=${position(clearings[1])};
  float gladeDistance(vec2 p){
    return min(distance(p,groveSite),distance(p,jungleSite));
  }
`
