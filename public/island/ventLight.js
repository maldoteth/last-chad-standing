import {Vector4,MathUtils} from 'three'
import {lips,vents} from './magma.js'
import {ridgeX,ridgeZ} from './scale.js'

// Two moving vents and the tall spill behind the fighting shelf.
// The same world positions serve every rig and both faces of the deck.
const sources=[new Vector4(),new Vector4(),new Vector4()]
const lakeZ={value:0},calderaSite={value:new Vector4(ridgeX,12,ridgeZ,66)}
export const vaultShade=`
  float underArch(vec3 p){
    float depth=smoothstep(251.,326.,p.z)*(1.-smoothstep(553.,635.,p.z));
    return depth*(1.-smoothstep(43.,74.,abs(p.x)))*(1.-smoothstep(146.,176.,p.y));
  }
`
const smooth=MathUtils.smoothstep
const [angle,,drop]=lips.reduce((a,b)=>a[2]>b[2]?a:b)

export function updateVentLight(clock,origin,scale,flowTime=clock){
  lakeZ.value=origin
  for(let i=0;i<vents.length;i++){
    const vent=vents[i]
    // Track the luminous centre of the spray. The first droplets leave
    // the pool before the bulk of the plume and cool on the way down.
    const age=(clock+vent.z)%vent.w
    const t=Math.max(0,age-.245)
    const rise=Math.max(0,t*(12.4-4.905*t))
    const pulse=smooth(age,0,.32)*(1-smooth(age,1.35,2.77))
    sources[i].set(vent.x*scale.x,(3.43+rise)*scale.y,origin+vent.y*scale.z,.15+1.83*pulse)
  }
  const radius=17.8+.43*3.9+.43**6*9.3
  // Sample the same moving band as the rock at 43% of the tallest fall.
  const metres=drop*scale.y
  const travel=(Math.sqrt(4+19.62*.57*metres)-2)/9.81
  const glow=.78+.12*Math.sin(3.72*(travel-flowTime)+.73*metres)+.07*Math.sin(flowTime*4.9)
  sources[2].set(Math.sin(angle)*radius*scale.x,(3.15+.43*drop)*scale.y,
    origin+Math.cos(angle)*radius*scale.z,glow)
}

// Use the posed surface normals and roughness. The broad streams have
// softer glints than the moving jets. Avoid adding scene lights to every
// material on the island or changing the number of lights mid-match.
export function catchFirelight(material){
  const compile=material.onBeforeCompile
  const key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-furnace'
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.ventLights={value:sources}
    shader.uniforms.lakeZ=lakeZ
    shader.uniforms.calderaSite=calderaSite
    shader.fragmentShader=vaultShade+'uniform vec4 ventLights[3],calderaSite;uniform float lakeZ;\n'+shader.fragmentShader.replace(
      '#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      // Other material hooks share main(). Confine the vent calculations
      // to this block and pass only the resulting light to later stages.
      {
      vec3 fireSite=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec3 tunnel=fireSite-vec3(0.,0.,lakeZ);
      float vaultOcclusion=underArch(tunnel);
      if(vaultOcclusion>0.){
        reflectedLight.directDiffuse*=1.-.81*vaultOcclusion;
        reflectedLight.directSpecular*=1.-.76*vaultOcclusion;
        reflectedLight.indirectDiffuse*=1.-.58*vaultOcclusion;
        vec3 n=normal*mat3(viewMatrix);
        float sideGlow=.18+.69*abs(n.x)+.31*max(0.,-n.y);
        float pulse=.9+.1*sin(tunnel.z*.32+ventLights[2].w*7.);
        reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.52,.087,.013)*sideGlow*pulse*vaultOcclusion;
      }
      float hearth=1.-smoothstep(194.,277.,length(fireSite.xz-vec2(0.,lakeZ)));
      hearth*=1.-smoothstep(186.,280.,fireSite.y);
      if(hearth>0.){
        vec3 toEye=normalize(vViewPosition);
        float fresnel=pow(1.-clamp(dot(normal,toEye),0.,1.),4.);
        #ifdef LCS_BRIDGE_STONE
        // The underside sees the entire lake between the piers.
        // Fade the bounce along the sides before it reaches the deck.
        float belowLip=1.-smoothstep(112.,121.,fireSite.y);
        float facingLake=clamp(.24-.76*(normal*mat3(viewMatrix)).y,0.,1.);
        float bounce=hearth*belowLip*facingLake*(.78+.22*ventLights[2].w);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(3.8,.51,.035)*bounce;
        #endif
        for(int i=0;i<3;i++){
          vec3 delta=ventLights[i].xyz-fireSite;
          float d2=max(dot(delta,delta),.01);
          vec3 sourceRay=delta*inversesqrt(d2);
          vec3 toward=mat3(viewMatrix)*sourceRay;
          float facingFire=dot(normal,toward);
          float wrap=max(0.,(facingFire+.14)/1.14);
          float rough=clamp(roughnessFactor,.24,1.);
          float exponent=mix(i==2?38.:83.,6.,rough*rough);
          vec3 halfRay=toward+toEye;
          float gloss=clamp(dot(normal,halfRay)*inversesqrt(max(.0001,dot(halfRay,halfRay))),0.,1.);
          float spec=pow(gloss,exponent)*smoothstep(-.04,.18,facingFire);
          float falloff=1./(1.+d2*(i==2?.000019:.000098));
          // Below the deck lip the slab shields boots from the lake.
          float mask=mix(smoothstep(120.9,122.,fireSite.y),1.,smoothstep(-.38,.04,sourceRay.y));
          #ifdef LCS_BRIDGE_STONE
          mask=max(mask,belowLip);
          #endif
          vec3 light=vec3(1.,.165,.019)*hearth*ventLights[i].w*falloff*mask;
          reflectedLight.directDiffuse+=diffuseColor.rgb*light*wrap*.61;
          reflectedLight.directSpecular+=light*spec*(.39+.65*fresnel)*(1.-.73*rough);
        }
      }
      #if defined(LCS_ROSTER_PASS) && LCS_ROSTER_PASS != 3
      // The north-west opening is visible from both decks. Let its
      // reflection travel over the posed skin and equipment as they turn.
      vec3 basinSite=fireSite-calderaSite.xyz;
      float smallOpening=(1.-smoothstep(20.,32.,length(basinSite.xz)))*
        (1.-smoothstep(4.,13.,abs(basinSite.y)));
      float largeOpening=hearth*(1.-smoothstep(186.,260.,tunnel.z));
      float skylightWeight=max(smallOpening,largeOpening);
      if(skylightWeight>.001){
        vec3 gapRay=smallOpening>0.?
          vec3(-17.,calderaSite.w-calderaSite.y,-9.)-basinSite:
          vec3(-147.,577.,-82.)-tunnel;
        vec3 gapLight=mat3(viewMatrix)*normalize(gapRay);
        vec3 viewer=normalize(vViewPosition);
        float exposureToSky=smoothstep(-.12,.87,dot(normal,gapLight));
        float grazing=pow(1.-clamp(dot(viewer,normal),0.,1.),2.);
        float reflection=clamp(dot(reflect(-viewer,normal),gapLight),0.,1.);
        float polish=1.-clamp(roughnessFactor,0.,1.);
        float highlight=pow(reflection,4.+15.*polish)*(.09+.33*polish);
        vec3 skyLightColor=vec3(.49,.72,1.)*skylightWeight;
        reflectedLight.directDiffuse*=1.-.19*exposureToSky*skylightWeight;
        reflectedLight.directDiffuse+=skyLightColor*diffuseColor.rgb*.52*exposureToSky;
        reflectedLight.directSpecular+=skyLightColor*exposureToSky*(highlight+grazing*(.16+.24*polish));
      }
      #endif
      }
    `)
  }
}
