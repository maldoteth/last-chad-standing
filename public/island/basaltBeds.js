// Both chambers use local metres. Let a fracture travel across adjacent
// rock meshes, with a different scale for the much taller outer volcano.
export const basaltBeds=`
  float bedLight;
  {
  vec2 bedPlane=vec2(dot(bedSite.xz,vec2(.73,-.68)),
                     bedSite.y+.19*bedSite.x+.07*bedSite.z);
  vec2 bedding=texture2D(map,bedPlane*.051+vec2(.37,.16)).rg;
  float shear=sin(dot(bedSite.xz,vec2(.45,.32))+.23*bedSite.y);
  float faultSlip=smoothstep(-.16,.11,shear+.82*(bedding.r-.14));
  float layer=bedPlane.y*.49+.38*faultSlip+.19*shear+
    .31*sin(.82*bedSite.y+.41*bedPlane.x)+.72*bedding.g+.48*bedGrain;
  // Open a joint only where the bed is exposed. Keep the lower lip
  // bright from below and fade out the bevel as it gets subpixel.
  float cut=fract(layer+.5)-.5;
  float spread=max(.012,fwidth(layer));
  float exposed=(1.-smoothstep(.10,.39,bedding.r))*(1.-smoothstep(.09,.42,spread));
  float splitRock=exposed*(1.-smoothstep(.021,.065+spread,abs(cut)));
  float rockLip=exposed*(1.-smoothstep(.012,.049+spread,abs(cut-.094)));
  bedLight=(.90+.10*faultSlip)*(1.-.61*splitRock+.29*rockLip);
  }
`
