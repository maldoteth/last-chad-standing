// Use one continuous projection across the cut faces. The stock mesh
// UVs restart on each column and squeeze the relief along tall shafts.
export function basaltFace(shader,origin,frequency){
  return shader.replace('#include <map_fragment>',`
    vec3 rockSite=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition-${origin};
    vec3 rockAxis=abs(normalize(cross(dFdx(rockSite),dFdy(rockSite))));
    vec3 rockWeight=rockAxis*rockAxis;
    rockWeight*=rockWeight;
    rockWeight/=max(.0001,dot(rockWeight,vec3(1.)));
    // Broad folds bend the grain before it reaches the next tile.
    // Both maps follow the same fold even at a corner or overhang.
    vec3 grainSite=rockSite*${frequency};
    grainSite+=.19*sin(grainSite.zxy*1.63+grainSite.yzx*.77)
              +.11*sin(grainSite.yzx*2.39-grainSite.xyz*.64);
    vec3 rockGrain=texture2D(map,grainSite.zy).rgb*rockWeight.x+
      texture2D(map,grainSite.xz+vec2(.31,.67)).rgb*rockWeight.y+
      texture2D(map,grainSite.xy+vec2(.71,.23)).rgb*rockWeight.z;
    diffuseColor.rgb*=mix(rockGrain,vec3(.18,.115,.076),.23);
  `).replace('#include <normal_fragment_maps>',`
    #ifdef USE_NORMALMAP
      vec2 reliefX=texture2D(normalMap,grainSite.zy).xy*2.-1.;
      vec2 reliefY=texture2D(normalMap,grainSite.xz+vec2(.31,.67)).xy*2.-1.;
      vec2 reliefZ=texture2D(normalMap,grainSite.xy+vec2(.71,.23)).xy*2.-1.;
      vec3 relief=vec3(0.,reliefX.y,reliefX.x)*rockWeight.x+
        vec3(reliefY.x,0.,reliefY.y)*rockWeight.y+
        vec3(reliefZ,0.)*rockWeight.z;
      vec3 slope=mat3(viewMatrix)*relief;
      normal=normalize(normal+normalScale.x*(slope-normal*dot(normal,slope)));
    #endif
  `)
}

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
