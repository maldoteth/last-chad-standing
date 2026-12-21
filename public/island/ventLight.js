import {Vector4} from 'three'
import {lips,vents,sprayCentre,sprayPower,fallMotion,channelPulse,feedRate} from './magma.js'
import {ridgeX,ridgeZ} from './scale.js'
import {basketLight} from './crossingFires.js'

// Two moving vents and the tall spill behind the fighting shelf.
// The same world positions serve every rig and both faces of the deck.
const sources=[new Vector4(),new Vector4(),new Vector4()]
const sheets=lips.map(([a,w,h])=>new Vector4(Math.sin(a),Math.cos(a),w,h))
const spurs=new Float32Array(lips.map(([,,,spur])=>spur??0))
const sheetScale={value:new Vector4(9,12,9,0)}
const lakeZ={value:0},calderaSite={value:new Vector4(ridgeX,12,ridgeZ,66)}
export const vaultShade=`
  float underArch(vec3 p){
    float depth=smoothstep(251.,326.,p.z)*(1.-smoothstep(553.,635.,p.z));
    return depth*(1.-smoothstep(43.,74.,abs(p.x)))*(1.-smoothstep(146.,176.,p.y));
  }
`
const [angle,,drop]=lips.reduce((a,b)=>a[2]>b[2]?a:b)

export function updateVentLight(clock,origin,scale,flowTime=clock){
  lakeZ.value=origin
  sheetScale.value.set(scale.x,scale.y,scale.z,flowTime)
  for(let i=0;i<vents.length;i++){
    const vent=vents[i]
    const age=(clock+vent.z)%vent.w
    sources[i].set(vent.x*scale.x,sprayCentre(age)*scale.y,origin+vent.y*scale.z,.15+1.83*sprayPower(age))
  }
  const radius=17.8+.43*3.9+.43**6*9.3
  // Sample the same moving band as the rock at 43% of the tallest fall.
  const metres=drop*scale.y
  const travel=(Math.sqrt(4+19.62*.57*metres)-2)/9.81
  const glow=.78+.12*Math.sin(feedRate(drop)*(travel-flowTime)+.73*metres)+.07*Math.sin(flowTime*4.9)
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
    shader.uniforms.lavaSheets={value:sheets}
    shader.uniforms.lavaSpurs={value:spurs}
    shader.uniforms.sheetScale=sheetScale
    shader.fragmentShader=vaultShade+fallMotion+channelPulse+`
      #if defined(LCS_VEHICLE) || (defined(LCS_ROSTER_PASS) && LCS_ROSTER_PASS != 3)
      ${basketLight}
      #endif
      uniform vec4 ventLights[3],calderaSite;
      uniform float lakeZ;
      uniform vec4 lavaSheets[${sheets.length}],sheetScale;
      uniform float lavaSpurs[${sheets.length}];
      float spillReflection(vec3 ray,vec3 mirror,vec3 face,float halfWidth,float roughBlur){
        float distanceToFall=max(.01,length(ray));
        vec3 incomingRay=ray/distanceToFall;
        float width=clamp(halfWidth/distanceToFall,.008,.18);
        float spread=width+roughBlur;
        float angularError=1.-clamp(dot(incomingRay,mirror),0.,1.);
        float facing=smoothstep(-.05,.31,dot(face,incomingRay));
        return facing*exp(-angularError/(spread*spread))*width/spread;
      }
    `+shader.fragmentShader.replace(
      '#include <lights_fragment_end>',`
      #include <lights_fragment_end>
      // Other material hooks share main(). Confine the vent calculations
      // to this block and pass only the resulting light to later stages.
      {
      vec3 fireSite=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec3 tunnel=fireSite-vec3(0.,0.,lakeZ);
      #if defined(LCS_VEHICLE) || (defined(LCS_ROSTER_PASS) && LCS_ROSTER_PASS != 3)
      // Match the pair of flames at each crossing pier. The front and
      // back of a turning fighter see different sources at mid-span.
      float pier=fireStation(tunnel);
      if(pier>0.){
        vec3 eyeRay=normalize(vViewPosition);
        float glossiness=1.-clamp(roughnessFactor,0.,1.);
        for(int bankIndex=0;bankIndex<2;bankIndex++){
          float flank=bankIndex==0?-1.:1.;
          vec3 ray=basketRay(tunnel,pier,flank);
          vec3 lightDir=mat3(viewMatrix)*ray*inversesqrt(max(.001,dot(ray,ray)));
          vec3 radiance=basketGlow(ray,sheetScale.w*.61,pier+flank);
          float facingFlame=dot(normal,lightDir);
          float specularDot=clamp(dot(reflect(-eyeRay,normal),lightDir),0.,1.);
          float reflection=pow(specularDot,5.+24.*glossiness)*smoothstep(0.,.26,facingFlame);
          reflectedLight.directDiffuse+=radiance*diffuseColor.rgb*max(0.,facingFlame);
          reflectedLight.directSpecular+=radiance*reflection*(.12+.63*glossiness);
        }
      }
      #endif
      float vaultOcclusion=underArch(tunnel);
      if(vaultOcclusion>0.){
        reflectedLight.directDiffuse*=1.-.81*vaultOcclusion;
        reflectedLight.directSpecular*=1.-.76*vaultOcclusion;
        reflectedLight.indirectDiffuse*=1.-.58*vaultOcclusion;
        reflectedLight.indirectSpecular*=1.-.78*vaultOcclusion;
        vec3 n=normal*mat3(viewMatrix);
        float sideGlow=.18+.69*abs(n.x)+.31*max(0.,-n.y);
        float pulse=.9+.1*sin(tunnel.z*.32+ventLights[2].w*7.);
        reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.52,.087,.013)*sideGlow*pulse*vaultOcclusion;
        #if defined(LCS_VEHICLE) || (defined(LCS_ROSTER_PASS) && LCS_ROSTER_PASS == 2)
        // Intersect the reflected sightline with the near or far
        // stream. Evaluate the grade at the reflection, not the eye.
        vec3 channelRay=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
        float bankSide=channelRay.x<0.?-1.:1.;
        float acrossBank=26.-bankSide*tunnel.x;
        float runToBank=acrossBank/max(.04,abs(channelRay.x));
        float bankZ=tunnel.z+channelRay.z*runToBank;
        float channelRange=smoothstep(260.,286.,bankZ)*(1.-smoothstep(621.,650.,bankZ));
        float shine=1.-clamp(roughnessFactor,0.,1.);
        float reflectionWeight=channelRange*vaultOcclusion*shine*
          smoothstep(.04,.18,abs(channelRay.x))*smoothstep(0.,3.,acrossBank);
        if(reflectionWeight>.001){
          float channelY=120.095-93.*smoothstep(271.,773.,bankZ);
          float missY=tunnel.y+channelRay.y*runToBank-channelY;
          float spread=.65+runToBank*(.016+.183*roughnessFactor*roughnessFactor);
          float sheen=exp(-missY*missY/(spread*spread));
          float shift=bankZ+87.*bankSide;
          float heat=.82+.11*sin(.32*shift-.55*sheetScale.w)+.07*sin(.79*shift-1.36*sheetScale.w);
          heat+=fractureHeat(vec2(bankSide*26.,bankZ),sheetScale.w);
          reflectedLight.directSpecular+=vec3(1.43,.235,.026)*heat*sheen*reflectionWeight;
        }
        #endif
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
      #if defined(LCS_VEHICLE) || defined(LCS_BRIDGE_STONE) || (defined(LCS_ROSTER_PASS) && LCS_ROSTER_PASS != 3)
      // The north-west opening is visible from both decks. Let its
      // reflection travel over the posed skin and equipment as they turn.
      vec3 basinSite=fireSite-calderaSite.xyz;
      float smallOpening=(1.-smoothstep(20.,32.,length(basinSite.xz)))*
        (1.-smoothstep(4.,13.,abs(basinSite.y)));
      float largeOpening=hearth*(1.-smoothstep(186.,260.,tunnel.z));
      float skylightWeight=max(smallOpening,largeOpening);
      #ifdef LCS_BRIDGE_STONE
        // The underside receives lake bounce above. Keep the narrow
        // reflection on the tread and fade it into distant rock.
        skylightWeight*=crown*(1.-smoothstep(42.,114.,length(vViewPosition)));
      #endif
      if(skylightWeight>.001){
        vec3 viewer=normalize(vViewPosition);
        float grazing=pow(1.-clamp(dot(viewer,normal),0.,1.),2.);
        float polish=1.-clamp(roughnessFactor,0.,1.);
        vec3 basinNormal=normal*mat3(viewMatrix);
        #ifndef LCS_BRIDGE_STONE
        vec3 gapRay=smallOpening>0.?
          vec3(-17.,calderaSite.w-calderaSite.y,-9.)-basinSite:
          vec3(-147.,577.,-82.)-tunnel;
        vec3 gapLight=mat3(viewMatrix)*normalize(gapRay);
        float exposureToSky=smoothstep(-.12,.87,dot(normal,gapLight));
        float reflection=clamp(dot(reflect(-viewer,normal),gapLight),0.,1.);
        float highlight=pow(reflection,4.+15.*polish)*(.09+.33*polish);
        // The environment map describes the open coast. The rim hides
        // most of that sky at deck level, especially below the horizon.
        float openSky=smoothstep(.04,.96,basinNormal.y);
        float shadeFromRim=skylightWeight*(.72-.45*openSky);
        reflectedLight.indirectDiffuse*=1.-shadeFromRim;
        reflectedLight.indirectSpecular*=1.-.84*shadeFromRim;
        vec3 skyLightColor=vec3(.49,.72,1.)*skylightWeight;
        reflectedLight.directDiffuse*=1.-.19*exposureToSky*skylightWeight;
        reflectedLight.directDiffuse+=skyLightColor*diffuseColor.rgb*.52*exposureToSky;
        reflectedLight.directSpecular+=skyLightColor*exposureToSky*(highlight+grazing*(.16+.24*polish));
        #endif
        // Reflect a strip of the falling stream instead of a fixed
        // point. Project the view reflection onto its height, then
        // bend the sampled strip back toward the lip of the cliff.
        vec3 basin=smallOpening>0.?vec3(basinSite.x,fireSite.y,basinSite.z):tunnel;
        vec3 sizeOfUnit=smallOpening>0.?vec3(1.):sheetScale.xyz;
        vec3 mirrorRay=reflect(-viewer,normal)*mat3(viewMatrix);
        float risePerMetre=mirrorRay.y/max(.08,length(mirrorRay.xz));
        float streaks=0.,fallIrradiance=0.;
        for(int j=0;j<${sheets.length};j++){
          vec4 spillBand=lavaSheets[j];
          vec2 offset=spillBand.xy*19.7*sizeOfUnit.xz-basin.xz;
          float height=spillBand.w*sizeOfUnit.y;
          float horizontal=max(.1,length(offset));
          float bottom=3.15*sizeOfUnit.y-basin.y;
          float u=clamp((horizontal*risePerMetre-bottom)/height,.03,.97);
          // Integrate the vertical strip between the lake and the lip.
          // The difference in elevation sines gives its vertical extent
          // on the unit sphere. Foreshorten sheets seen edge-on.
          vec2 levels=vec2(bottom,bottom+height);
          #ifdef LCS_BRIDGE_STONE
          // The tread hides everything below the plane of the deck.
          // Leave the light on the vertical column faces to spillLight.
          levels=max(levels,vec2(0.));
          #endif
          vec2 elevations=levels*inversesqrt(levels*levels+horizontal*horizontal);
          vec2 bearing=offset/horizontal;
          float projectedWidth=spillBand.z*sizeOfUnit.x*max(0.,dot(bearing,spillBand.xy));
          float solidAngle=(elevations.y-elevations.x)*min(.85,projectedWidth/horizontal);
          float midY=.5*(elevations.x+elevations.y);
          float incidence=dot(basinNormal.xz,bearing)*sqrt(max(0.,1.-midY*midY))+basinNormal.y*midY;
          #ifdef LCS_BRIDGE_STONE
          // Sample the middle of the visible drop independently of the
          // mirror ray so an orbit never changes the diffuse light.
          float visibleDrop=.5*(levels.y-levels.x);
          float radiance=.91+.09*sin(lavaPhase(visibleDrop,height,sheetScale.w));
          fallIrradiance+=solidAngle*max(0.,incidence)*radiance;
          #else
          fallIrradiance+=solidAngle*max(0.,(incidence+.23)/1.23);
          #endif
          // Use the crest's phase at the reflected elevation. The
          // centre bulges toward the chamber as the hot band widens.
          float swell=.5+.5*sin(lavaPhase(height*(1.-u),height,sheetScale.w));
          float fan=smoothstep(.03,.34,1.-u)*(1.-smoothstep(.76,1.,1.-u));
          float ring=17.8+3.9*u+9.3*pow(u,6.);
          ring-=fan*.31*swell;
          vec3 pointOnFall=vec3(spillBand.x*ring,3.15+u*spillBand.w,spillBand.y*ring)*sizeOfUnit;
          vec3 ray=pointOnFall-basin;
          float bandWidth=spillBand.z+fan*(.64+.95*swell);
          float halfWidth=.27*bandWidth*sizeOfUnit.x;
          float roughBlur=.028+.25*(1.-polish)*(1.-polish);
          float sheen=spillReflection(ray,mirrorRay,basinNormal,halfWidth,roughBlur);
          // Sample the two convex channels separately below a spur.
          // Fade back to the full sheet as they reunite at the lake.
          float spur=lavaSpurs[j];
          if(spur>0.){
            float divided=smoothstep(-.085,.054,spur-u)*smoothstep(.035,spur-.18,u);
            if(divided>.001){
              float pair=0.;
              for(int k=0;k<2;k++){
                float side=k==0?-1.:1.;
                float branchSide=side*sign(spillBand.x);
                float across=.146*bandWidth+divided*(.19*spillBand.z+.21+.18*branchSide)*.955;
                float bow=divided*(.88+.67*branchSide+.139*spillBand.z);
                vec3 branchRay=ray;
                branchRay.xz+=(vec2(spillBand.y,-spillBand.x)*side*across-spillBand.xy*bow)*sizeOfUnit.xz;
                pair+=spillReflection(branchRay,mirrorRay,basinNormal,.5*halfWidth,roughBlur);
              }
              sheen=mix(sheen,pair,divided);
            }
          }
          float pulse=.64+.36*swell;
          streaks+=sheen*pulse;
        }
        #ifdef LCS_BRIDGE_STONE
        // Let the chipped banks catch the warm return before the
        // fighter shadows are applied. Keep the fissure cores emissive.
        float deckReturn=skylightWeight*crust*(1.-fracture)*(1.-.56*bevel);
        float hotStone=deckReturn*(1.-exp(-2.6*fallIrradiance));
        reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(2.42,.59,.117)*hotStone;
        // Rough patches scatter the reflection. The bevel and chipped
        // banks expose smoother faces, interrupted by glowing seams.
        float polishedRock=(.11+.42*chipped+.21*grain)*(1.-.81*fracture);
        float fireTrace=skylightWeight*(1.-exp(-streaks))*polishedRock;
        reflectedLight.directSpecular+=vec3(1.,.185,.023)*fireTrace*(.46+1.6*grazing);
        #else
        // Keep the broad return independent of view direction. Only
        // the sharper reflection slides when the camera orbits.
        float amber=skylightWeight*(1.-exp(-2.8*fallIrradiance));
        reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.48,.29,.052)*amber;
        // On the narrow span the shoulders can see the lake beyond
        // either edge while the ankles remain in the deck's shadow.
        bool innerDeck=smallOpening>0.;
        float deckY=innerDeck?12.:121.03;
        float halfSpan=innerDeck?2.85:6.;
        float shelfR=innerDeck?8.67:32.;
        float onSpan=smoothstep(shelfR-.5,shelfR+1.5,basin.z);
        float lakeR=24.*sizeOfUnit.x;
        float lakeReach=sqrt(max(0.,lakeR*lakeR-basin.z*basin.z));
        float aboveDeck=max(0.,basin.y-deckY);
        float poolDrop=deckY-3.4*sizeOfUnit.y;
        float fillFromBelow=0.;
        for(int bank=0;bank<2;bank++){
          float sideSign=bank==0?-1.:1.;
          float lateral=sideSign*basin.x;
          float toEdge=max(.01,halfSpan-lateral);
          float toBank=max(.01,lakeReach-lateral);
          float clearance=aboveDeck-(aboveDeck+poolDrop)*toEdge/toBank;
          float visibleLake=smoothstep(-.08,.72,clearance);
          vec2 lightRay=normalize(vec2(sideSign*toBank,-poolDrop-aboveDeck));
          fillFromBelow+=visibleLake*max(0.,dot(basinNormal.xy,lightRay));
        }
        reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.69,.105,.017)*fillFromBelow*onSpan*skylightWeight;
        float glint=(1.-exp(-streaks))*(.21+.53*polish+.43*grazing);
        reflectedLight.directSpecular+=vec3(1.,.216,.036)*skylightWeight*glint;
        #endif
      }
      #endif
      }
    `)
  }
}
