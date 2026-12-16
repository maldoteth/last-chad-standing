// Keep the original chipped stone and its normal map across all courses.
export function courtyardStone(cement){
  const floor=cement.clone()
  floor.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 slab=(vMapUv-.5)*15.4;
      // Fold the cap into one octant. The joints converge at the seal
      // while the outside courses parallel the eight straight edges.
      float sector=.785398163;
      float angle=mod(atan(slab.y,slab.x)+6.283185307,sector)-.392699082;
      float radius=length(slab);
      vec2 tile=vec2(sin(angle),cos(angle))*radius;
      float aa=max(.002,min(.046,fwidth(radius)));
      float grit=dot(diffuseColor.rgb,vec3(.24,.61,.15));
      float wear=smoothstep(.024,.16,grit);
      float edge=abs(tile.y-6.43);
      float span=abs(tile.x)/max(tile.y,.01);
      vec2 cuts=vec2(span*8.0/.41421356,tile.y/.89);
      vec2 joint=abs(fract(cuts+.5)-.5);
      float gap=min(joint.x*tile.y*.052,joint.y*.89);
      float bevel=smoothstep(.002,.012+aa,gap);
      float inlay=1.-smoothstep(.305,.31+aa,edge);
      float line=1.-smoothstep(.015,.02+aa,abs(edge-.335));
      float band=abs(fract(tile.x/.53+.5)-.5)*.53+edge;
      float diamond=1.-smoothstep(.014,.024+aa,abs(band-.209));
      float dotTile=1.-smoothstep(.065,.07+aa,band);
      vec3 brass=vec3(1.56,1.06,.45);
      vec3 mosaic=mix(vec3(.091,.247,.273),brass,max(diamond,dotTile));
      vec3 pigment=mix(vec3(1.),mosaic,inlay*wear);
      pigment=mix(pigment,brass,line*wear);
      float stone=.958+.072*cos(dot(floor(cuts),vec2(27.3,81.7)));
      float grout=mix(.53,1.,bevel);
      diffuseColor.rgb*=pigment*mix(1.,stone*grout,smoothstep(2.8,3.45,radius));
    `)
  }
  return floor
}
