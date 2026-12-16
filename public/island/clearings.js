// World-space centres of the two fighting clearings. Sunlight, the
// character surface and the understory share the same coordinates.
export const clearings=[[-78,130,1],[221,-65,1.16]]
const position=([x,z])=>'vec2('+x.toFixed(1)+','+z.toFixed(1)+')'
export const lightSites=`
  const vec2 groveSite=${position(clearings[0])};
  const vec2 jungleSite=${position(clearings[1])};
  float gladeDistance(vec2 p){
    return min(distance(p,groveSite),distance(p,jungleSite));
  }
`
