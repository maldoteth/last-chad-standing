import {guardSurface,gloveSurface,bootGuard,prepareBodyCover,intercept} from './guard.js'
import {shelfShadows} from './causeway.js'
import {regions,inLake,inRampFlow,summitZ,crossingWalk} from './highlands.js'
import {pineContact} from './pines.js'
import {boxContact} from './boxContact.js'
import {waterLevel,driftRiver} from './current.js'
import {poolInset,poolLevel} from './pools.js'
import {hotelArcade} from './scale.js'
import {valleyCeiling} from './valley.js'
import {pressCeiling} from './west.js'
import {freightPass} from './southern.js'
import {freightWalk} from './freightWalk.js'
import {islandRadar} from './islandRadar.js'
import {gateDistance,circuitStart,foundryStop} from './roads.js'
import {followRim} from './rimTrail.js'
import {cameraDamper} from './cameraDamping.js'
import {boundary} from './boundary.js'
import {garden as inGarden,plant as underTruss,bay as passage,bayLevel as section,coast,initialWall,warning,closing,pier,molten} from './scale.js'
import {land as height,location as district,terrainLevel,earth,groundBelowSpan,riverUnderpass} from './field.js'
import {spanHeight,spanUnderside} from './viaduct.js'
import {beachHeight,swashHeight} from './sandTracks.js'
import {soundscape} from './soundscape.js'
import {garage} from './drive.js'
import {rockfall} from './impact.js'
import {islandMap} from './islandMap.js'
import {palmOrbit,palmContact} from './palmOrbit.js'
import {iris,lens,spotlight} from './lens.js'
import {bleed,drain,plunge,wade} from './shallows.js'
import {impactFrames} from './fury.js'
import {clashes} from './clash.js'
import * as T from 'three'
import {kickPlant,kickSettle} from './motion.js'
import {build,V,cos,sin,PI,tau,clamp,gallery,bank} from './world.js'
import {fighter,loadRoster,warmRoster,studioLight} from './fighters.js'
import {makePortal} from './portal.js'
import {tape} from './replay.js'
import {xray} from './xray.js'
import {styles,punch,leadKick,formOf,aimsLow,limb,strikeAt,twice,flying,leaps,kneeing,parryWindow,raise} from './styles.js'
import {fightHud} from './fightHud.js'
import {moveList} from './moveList.js'
import {fighterSelect} from './fighterSelect.js'
import {gamepad} from './gamepad.js'
import {levels,think} from './rival.js'
import {newBout,rollCall,stages} from './bout.js'
import {arenaFloor} from './arenaFloor.js'
import {cage} from './cage.js'
import {newLadder} from './ladder.js'
import {sideView} from './sideView.js'
import {clearing} from './clearing.js'
import {cutaway} from './cutaway.js'
import {breakables} from './breakables.js'
import {torn} from './strikes.js'
import {flipbook} from './flipbook.js'
import {ringside} from './crowd.js'
import {meadow} from './meadow.js'
import {onlineMatch} from './online.js'

const $=id=>document.getElementById(id), low=matchMedia('(pointer:coarse)').matches
const renderer=new T.WebGLRenderer({canvas:$('world'),antialias:false,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04
const scene=new T.Scene(),cam=new T.PerspectiveCamera(62,1,.06,16000)
// Start at full detail and give up resolution only while the device
// cannot hold the frame rate.
let sharpness=1
function resize(){
  cam.aspect=innerWidth/innerHeight
  cam.updateProjectionMatrix()
  const most=Math.sqrt((low?1.3e6:3.7e6)/(innerWidth*innerHeight))
  renderer.setPixelRatio(Math.max(.75,Math.min(low?devicePixelRatio:Math.max(1.25,devicePixelRatio),most)*sharpness))
  renderer.setSize(innerWidth,innerHeight)
}
window.onresize=resize;resize()
let resized=false
window.addEventListener('resize',()=>{resized=true})
const drawn=flipbook(scene,low),turf=torn(scene,low)
const stands=ringside(scene,{height,clear:p=>free(p,.36),low}),ringCentre=new V()
const scree=rockfall(scene,low)
// Start the roster transfers before generating the terrain. Neither
// the landscape nor the district meshes depend on a loaded skeleton.
performance.mark('island-start')
const fightersReady=loadRoster((n,total)=>{
  if(!$('go').disabled)return
  $('go').textContent=n===total?'FINISHING ISLAND…':'LOADING FIGHTERS  '+n+' / '+total
},low)
const world=build(scene,low),portal=makePortal(scene,renderer,low)
const draw=lens(renderer,cam,low,world.weather)
const fury=impactFrames(cam)
performance.mark('island-geometry')
const [models]=await Promise.all([fightersReady,world.ready,drawn.ready])
const freightRoutes=freightWalk(world.blocks)
performance.mark('island-assets')
// Keep foreground shadows intact while revealing the fighters through foliage.
const foreground=scene.children.filter(o=>o.userData.canopy||o.userData.cliff)
const framePalms=palmOrbit(world.blocks)
const opponentSight={value:new T.Vector4(0,0,0,0)}
function revealRival(rival,range){
  if(!rival||range>=4.6)return null
  const cover=1-T.MathUtils.smoothstep(range,3.25,4.6)
  opponentSight.value.set(rival.p.x,rival.p.y+(rival.fall?.51:1.22),rival.p.z,cover)
  return rival
}
const vehicleView={value:new T.Matrix4()},vehicleBounds={value:new V()},palmNear={value:0}
// Two poses, each with a chest, head and two elbow/hand/knee/heel/toe chains.
// Update after the contact solve so the mask follows the actual guard.
const palmPose={value:Array.from({length:24},()=>new V())}
function trackPalmPose(actor,start){
  if(!actor?.root.visible)return
  const pose=palmPose.value,{head,chest,arms,legs,feet}=actor.targets
  chest.getWorldPosition(pose[start])
  head.getWorldPosition(pose[start+1])
  for(let i=0;i<2;i++){
    const k=start+2+5*i,foot=feet[i]
    arms[i][1].getWorldPosition(pose[k])
    arms[i][2].getWorldPosition(pose[k+1]).lerp(pose[k],-.17)
    legs[i][1].getWorldPosition(pose[k+2])
    if(foot.valid){
      pose[k+3].copy(foot.rear)
      pose[k+4].lerpVectors(foot.rear,foot.front,1.15)
    }else{
      legs[i][2].getWorldPosition(pose[k+3])
      pose[k+4].copy(pose[k+3])
    }
  }
}
for(const o of foreground){
  const m=o.material
  if(m.userData.flyover)continue
  const clip={value:0},sight={value:new T.Vector4()},compile=m.onBeforeCompile
  m.userData.flyover=clip;m.userData.sight=sight
  const key=m.customProgramCacheKey()
  const woodland=o.userData.canopy&&!o.userData.palm
  m.customProgramCacheKey=()=>key+(woodland?'-woodland-pose':o.userData.palm?'-palm-pose':'-pose')
  m.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.flyover=clip;shader.uniforms.sight=sight
    if(woodland){
      // Fade a whole branch across a band of camera depths on the
      // map. Its tips share the centre's weight through the orbit.
      shader.vertexShader='uniform float flyover; varying float branchFade;\n'+shader.vertexShader.replace(
        '#include <project_vertex>',`
          #include <project_vertex>
          branchFade=0.;
          if(flyover>0.){
            float branchDepth=-(viewMatrix*instanceMatrix[3]).z;
            branchFade=1.-smoothstep(flyover-2.,flyover+2.,branchDepth);
            if(branchFade>=1.)gl_Position=vec4(2.,2.,2.,1.);
          }
        `)
      shader.fragmentShader='varying float branchFade;\n'+shader.fragmentShader
    }
    {
      shader.uniforms.opponentSight=opponentSight
      shader.uniforms.palmPose=palmPose
      shader.uniforms.vehicleView=vehicleView
      shader.uniforms.vehicleBounds=vehicleBounds
      shader.uniforms.palmNear=palmNear
      // Project foreground fragments onto the fighter's depth plane.
      // Keep the rest of the silhouette and its shadow.
      shader.fragmentShader=`
        uniform vec4 sight,opponentSight;
        uniform vec3 palmPose[24];
        uniform mat4 vehicleView;
        uniform vec3 vehicleBounds;
        uniform float palmNear;
        // Begin at the leaf, not the lens. Foliage behind the car
        // stays visible even when looking straight down the bonnet.
        float vehicleCover(vec3 leaf,vec3 ray,vec3 centre,vec3 radii){
          vec3 a=(leaf-centre)/radii,b=ray/radii;
          float t=max(0.,-dot(a,b)/max(.00001,dot(b,b)));
          return (1.-smoothstep(.94,1.22,length(a+t*b)))*smoothstep(0.,.21,t);
        }
        float chassisCover(vec3 p){
          vec3 leaf=(vehicleView*vec4(p,1.)).xyz;
          vec3 ray=mat3(vehicleView)*normalize(p);
          vec3 size=vehicleBounds;
          float body=vehicleCover(leaf,ray,vec3(0.,.57,0.),vec3(size.x*1.28,.83,size.z*1.22));
          float cabin=vehicleCover(leaf,ray,vec3(0.,size.y*.67,-.16),vec3(size.x,.46*size.y,size.z*.71));
          return max(body,cabin);
        }
        vec3 palmJoint(int i){return (viewMatrix*vec4(palmPose[i],1.)).xyz;}
        float limbCover(vec3 p,vec3 joint,vec3 endPoint){
          if(p.z<=min(joint.z,endPoint.z))return 0.;
          // Measure the ray at each endpoint's depth. Interpolate the
          // gap in metres, so a kick toward the lens still has width.
          vec2 ray=p.xy/p.z;
          vec2 startGap=joint.xy-ray*joint.z;
          vec2 stepGap=endPoint.xy-ray*endPoint.z-startGap;
          float u=clamp(-dot(startGap,stepGap)/max(.0001,dot(stepGap,stepGap)),0.,1.);
          float lead=p.z-mix(joint.z,endPoint.z,u);
          float gap=length(startGap+stepGap*u);
          float mask=(1.-smoothstep(.24,.51,gap))*smoothstep(0.,.18,lead);
          // A fist can pass in front of a frond while the elbow is
          // still behind it. The closest point on the projected arm
          // then has no cover, even if the sleeve is hidden. Test
          // the deeper section up to the end of the fade as well.
          float dz=endPoint.z-joint.z;
          if(lead<.18&&abs(dz)>.0001&&gap<.51){
            float depthU=clamp((p.z-.18-joint.z)/dz,0.,1.);
            float behind=p.z-mix(joint.z,endPoint.z,depthU);
            float edgeGap=length(startGap+stepGap*depthU);
            mask=max(mask,(1.-smoothstep(.24,.51,edgeGap))*smoothstep(0.,.18,behind));
            float midway=.5*(max(0.,lead)+behind);
            float middle=clamp((p.z-midway-joint.z)/dz,0.,1.);
            float middleGap=length(startGap+stepGap*middle);
            mask=max(mask,(1.-smoothstep(.24,.51,middleGap))*smoothstep(0.,.18,midway));
          }
          return mask;
        }
        float palmCover(vec3 p,vec4 actor,int first){
          if(actor.w<=0.)return 0.;
          vec3 centre=(viewMatrix*vec4(actor.xyz,1.)).xyz;
          float lead=p.z-centre.z;
          if(lead< -1.6)return 0.;
          // Skip the limb tests outside the fighter's reach, even when
          // the camera looks obliquely across a trunk at arm's length.
          vec3 separation=centre-p*max(1.,dot(centre,p)/dot(p,p));
          if(dot(separation,separation)>6.25)return 0.;
          vec2 offset=p.xy*(centre.z/p.z)-centre.xy;
          offset.y=max(0.,abs(offset.y)-.54);
          float torso=(1.-smoothstep(.42,.93,length(offset)))*smoothstep(0.,.26,lead);
          if(torso>=1.)return actor.w;
          vec3 hip=centre-mat3(viewMatrix)*vec3(0.,.29,0.);
          vec3 chest=palmJoint(first);
          float cover=max(torso,limbCover(p,chest,palmJoint(first+1)));
          for(int i=0;i<2;i++){
            if(cover>=1.)break;
            int k=first+2+5*i;
            vec3 elbow=palmJoint(k),knee=palmJoint(k+2);
            cover=max(cover,limbCover(p,chest,elbow));
            cover=max(cover,limbCover(p,elbow,palmJoint(k+1)));
            cover=max(cover,limbCover(p,hip,knee));
            vec3 heel=palmJoint(k+3);
            cover=max(cover,limbCover(p,knee,heel));
            if(cover<1.)cover=max(cover,limbCover(p,heel,palmJoint(k+4)));
          }
          return actor.w*cover;
        }
      `+shader.fragmentShader.replace('#include <alphatest_fragment>',`
        #include <alphatest_fragment>
        float branchMasking=${woodland?'branchFade':'0.'};
        ${o.userData.palm?`
          // During a district pass the near plane moves independently
          // of the player. Feather the last metre before it clips a palm.
          if(palmNear>0.){
            branchMasking=1.-smoothstep(.055,.81,vViewPosition.z-palmNear);
            ${m.userData.palmBlade?`
              // Fade the entire leaflet before its nearest edge clips.
              branchMasking=max(branchMasking,1.-smoothstep(.19,.97,bladeDepth-palmNear));
            `:''}
          }
        `:''}
        if(sight.w>0.&&vViewPosition.z<24.){
          vec3 leafEye=-vViewPosition;
          float fade=${m.userData.palmBlade?
            'max(1.-smoothstep(.13,.41,-leafEye.z),1.-smoothstep(.36,1.08,bladeDepth))':
            '1.-smoothstep(.23,.82,-leafEye.z)'};
          if(fade<1.)fade=max(fade,vehicleBounds.x>0.?chassisCover(leafEye):palmCover(leafEye,sight,0));
          if(fade<1.)fade=max(fade,palmCover(leafEye,opponentSight,12));
          branchMasking=max(branchMasking,fade);
        }
        if(branchMasking>0.){
          // A stable screen-space threshold keeps depth writes and
          // avoids sorting thousands of overlapping transparent leaves.
          float threshold=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.005837))));
          if(branchMasking>threshold)discard;
        }
      `)
    }
  }
}
const roster=models.map((model,id)=>fighter(scene,id,model))
const poseBatch=[]
function needsPose(f){
  // Keep the simulation and root travel continuous. Only isolated distant
  // runners can reuse a pose between staggered animation samples.
  if(f===me||f.attack||f.heldBy||f.stun>0||f.evade>0||f.block||f.fall>0||
    f.p.distanceToSquared(cam.position)<90**2)return true
  if(alive.some(b=>b!==f&&(b.attack?.target===f||b.p.distanceToSquared(f.p)<12**2)))return true
  const bucket=Math.floor(elapsed*15+f.id*.618)
  if(f.poseBucket===bucket)return false
  f.poseBucket=bucket
  return true
}
performance.mark('island-rigs')
let me=roster[0],selection=0,crowd=0,duel=0,manualUntil=0,kickView=0,kickRate=0,wideUntil=0,handView=0
let landingPartner=null,landingUntil=0
let punchPartner=null,punchUntil=0,punchArc=0,kickAngle=0
const shot=new V(),bridgeAim=new V()
let bridgeShoulder=0
// How far the lens stands to the side while closing in on a rival, and on which side.
let flank=0,flankSide=1,felled=0
const portraits=styles.map(s=>s.name)
function select(step){
  selection=(selection+step+portraits.length)%portraits.length
  me=roster[selection]
  stage(null)
  menu.show(selection)
}
// Where the menus stand their fighters, and the way they face.
const podium=[-275,4,1.57]
// Face the podium from this far away, sliding sideways across it.
function menuCamera(distance,eyeX,eyeY,aimX,aimY,spot=podium){
  const [x,z,turn]=spot,ahead=new V(sin(turn),0,cos(turn)),across=new V(cos(turn),0,-sin(turn))
  cam.position.set(x,eyeY,z).addScaledVector(ahead,distance).addScaledVector(across,eyeX)
  cam.lookAt(x+across.x*aimX,aimY,z+across.z*aimX)
}
// Stand the chosen fighter there, or face them off with a rival.
function stage(id){
  poser=id==null?me:roster[id]
  for(const f of roster){
    f.root.visible=f===me||f===poser
    f.bar.visible=false
  }
  const pair=poser!==me
  const [x,z,turn]=podium,side=pair?.72:0
  place(me,x-side*cos(turn),z+side*sin(turn))
  me.preview=true;me.root.rotation.y=turn+(pair?.8:-.12)
  if(pair){
    place(poser,x+side*cos(turn),z-side*sin(turn))
    poser.preview=true;poser.root.rotation.y=turn-.8
  }
  posing=0
  flourish(poser)
  // A key light over the camera's shoulder keeps faces out of the shade.
  const y=height(x,z)
  world.portrait.position.set(x+sin(turn-.9)*3.2,y+1.9,z+cos(turn-.9)*3.2)
  world.portrait.target.position.set(x,y+1.05,z)
}
let level=levels[localStorage.getItem('lcs-level')]??levels.normal
// On the ladder the rung sets how well a rival fights.
const skill=()=>climb.on?climb.level:level
const climb=newLadder(styles.length,stages.length)
const menu=fighterSelect(styles,{
  climb,
  levels,
  get level(){return level},
  set level(value){level=value;localStorage.setItem('lcs-level',Object.keys(levels).find(k=>levels[k]===value))},
  pick:id=>select(id-selection),
  oppose:stage,
  busy:()=>state!=='menu'||$('cover').inert||!!$('lobby')&&!$('lobby').hidden,
  stages,
  fight(rival,stage){
    const [name,x,z,tx,tz]=stages[stage??Math.floor(Math.random()*stages.length)]
    drop={spawn:[x,z],aim:[tx,tz],pair:true,rival,name}
    $('go').click()
  }
})
// Throw the signature move soon after a fighter steps up, then again
// every few seconds. The mark stands out of reach so nothing bends.
const mark={p:new V(),hp:0,evade:0,fall:0}
let poser=me,posing=0
function showOff(dt){
  const f=poser,before=posing
  posing+=dt
  if(f.attack){
    f.attack.age+=dt
    if(f.attack.age>=f.attack.duration)f.attack=null
  }
  if(f.wind){
    f.wind.age+=dt
    if(f.wind.age<f.wind.time)return
    const {move}=f.wind,kick=move.key==='k'
    f.wind=null
    f.attack={kind:kick?'k':'j',round:kick&&move.kick!=='front',rib:move.kick==='rib',
      ...punch(move.hand),special:true,age:0,duration:kick?.86:.6,damage:0,reach:1,target:mark,done:true}
    return
  }
  if(Math.floor((before+5.2)/6)===Math.floor((posing+5.2)/6))return
  mark.p.set(f.p.x+sin(f.root.rotation.y)*2.6,f.p.y,f.p.z+cos(f.root.rotation.y)*2.6)
  const {special}=styles[f.id]
  // A tackle needs someone to tackle, so swing instead.
  const move=special.key==='f'?{...special,key:'j',hand:'high'}:special
  f.wind={age:0,time:move.time,move,target:mark}
}
const ctx=$('map').getContext('2d'),input=new Set(),stick=new V()
const drawIsland=islandRadar()
const outerPins=regions.slice(2).map(([,x,z])=>({x,z}))
let finish=null,faced=null,bout=null
// What the big button does after a ladder fight, and the time since a win.
let onward=null,crown=null,hero=null
// The controls show at the start of the first few bouts.
let coached=Number(localStorage.getItem('lcs-bouts'))||0
// A one on one is filmed from the side. `ringView` is on once a bout starts.
const profile=sideView({height:(x,z)=>height(x,z),open:p=>free(p,.2,false,true)})
let ringView=null
// The last two in a battle royale settle it the same way. `paired` is on
// while they are close enough for it, `called` once it has been called.
let paired=false,called=false
const single=()=>!!bout||paired
const cut=cutaway({height:(x,z)=>height(x,z)})
const thicket=clearing(scene)
const panel=fightHud(low),moveset=moveList($('moves'),low),lawn=meadow(scene,low,world),mat=arenaFloor(scene,(x,z)=>height(x,z),low),pen=cage(scene,low)
let unfaced=false
const stageAt=(x,z)=>stages.reduce((best,s,i)=>Math.hypot(s[1]-x,s[2]-z)<Math.hypot(stages[best][1]-x,stages[best][2]-z)?i:best,0)
let paraded=false
// Between fights they stand on thick grass too.
function parade(){
  if(paraded)return
  const [x,z]=podium
  closeRing();thicket.open(x,z,9);lawn.tend(x,z,15,1)
  paraded=true
}
function openRing(x,z){
  paraded=false
  stands.gather(x,z);thicket.open(x,z,13)
  const stage=stageAt(x,z),laid=mat.has(stage)
  mat.lay(stage,x,z)
  if(stages[stage][5]==='gym')pen.raise(x,height(x,z),z)
  lawn.tend(x,z,laid?5.7:8.5,laid?0:1);unfaced=true
  iris.value=low?1.25:1.75
}
function closeRing(){paraded=false;fury.clear();closeup=null;spotlight.value.z=0;stands.leave();thicket.close();mat.lift();pen.lift();lawn.tend(0,0,0);iris.value=1}
// The solo cage takes twenty minutes to cross the island. Online
// matches start inside a smaller ring and close on a shared clock.
const soloZone={wall:initialWall,warn:warning,close:closing}
let zone=soloZone,self=null,watching=false
let state='menu',time=0,elapsed=0,radius=initialWall,yaw=0,pitch=.15,ttl=0,cool=0,notice=0,ko=0
let sound,mix,muted=false,impactTime=0,impactAt=-1,jolt=0,heat=0,closeup=null,aftermath=null,alive=[]
let poseCarry=0
const impactAxis=new V()
const footfalls=new Map(),listenerRight=new V()
const soundRay=new V(),soundView=new T.Quaternion()
function soundPan(point){
  soundRay.subVectors(point,cam.position).applyQuaternion(soundView.copy(cam.quaternion).invert())
  // Follow the visible contact across the screen. Keep a little
  // sound in the far ear for strikes just outside the picture.
  return T.MathUtils.clamp(.82*soundRay.x*cam.projectionMatrix.elements[0]/Math.max(1.3,-soundRay.z),-.88,.88)
}
function bagSound(action,tip,speed){
  if(state==='fight'&&mix&&!muted)mix.bag(action,soundPan(tip),speed)
}
function strokeSound(point,speed,entering){
  if(state!=='fight'||!mix||muted)return
  const gain=1-T.MathUtils.smoothstep(point.distanceTo(me.p),1.9,10)
  if(gain>.025)mix.stroke?.(soundPan(point),gain*Math.min(1,speed/4.2),entering)
}
const pendingFalls=new Map(),fallSite=new V()
function surfaceSound(pad,y){
  const beach=beachHeight(pad.x,pad.z,earth,height,world.onBeach)
  const wash=beach===null?null:swashHeight(pad.x,pad.z,time)-beach
  const wet=soilAt(pad)==='water'||(wash===null
    ? y<Math.max(.14,waterLevel(pad.x,pad.z)+.035)&&!passage(pad.x,pad.z)
    : wash>=0)
  return {wet,wash}
}
// Tear up whatever they are standing on.
function soilAt(p){
  const natural=Math.abs(height(p.x,p.z)-earth(p.x,p.z))<.08,here=stages[stageAt(p.x,p.z)]
  if(bout&&Math.hypot(here[1]-p.x,here[2]-p.z)<12&&/lake|quay/.test(here[5]))return here[5]==='lake'?'water':'wet'
  return lawn.thickness(p.x,p.z)>.15?'turf':!natural?'grit':here[5]==='volcano'&&Math.hypot(here[1]-p.x,here[2]-p.z)<30?'ash':
    beachHeight(p.x,p.z,earth,height,world.onBeach)!=null?'sand':'grit'
}
function dig(p,force,travel){
  const soil=soilAt(p)
  if(!/^w/.test(soil))return turf.burst(p,force,soil,travel)
  // A wet floor only gives up a thin sheet.
  if(soil==='wet')force*=.45
  plunge(p,force);drawn.spray(p,force,travel)
}
// Whatever stands around a falling body is solid. Low things like rails and
// crates are not: they go down with it.
const upright=b=>!b.rail&&!b.deck&&!b.span&&!b.palm&&!b.piles&&!b.loose
function brace(f){
  if(f.down==null&&f.fall<=0)f.walls=null
  else f.walls??=[...pen.on?pen.walls:[],...world.blocks.filter(b=>upright(b)&&
    Math.abs(f.p.x-b.x)<b.w+9&&Math.abs(f.p.z-b.z)<b.d+9)]
}
// Someone flew into a wall: it stops them dead, dust jumps off it, and they
// slide down.
function hitWall(f){
  const {at,x,z,speed,through}=f.slam,force=clamp((speed-1.6)/5,.25,1)
  f.slam=null
  if(through)return crash(f,through,at,new V(x,0,z),speed)
  if(!f.root.visible||state!=='fight'&&state!=='finish')return
  const near=f===me||faced===f||finish?.loser===f,gain=near?1:.5*(1-T.MathUtils.smoothstep(at.distanceTo(me.p),2,12))
  const wired=pen.on&&pen.past(at,.5)>0
  if(wired)pen.hit(at,.45+.55*force)
  drawn.wall(at,new V(x,0,z),.7+.6*force,wired)
  if(near){
    jolt=Math.max(jolt,.6+.5*force)
    controller.rumble(.5+.5*force,190)
    if(state==='fight'){
      impactTime=Math.max(impactTime,.05+.07*force);impactAt=time
    }
  }
  if(wired&&!muted&&mix&&gain>.025)mix.cage(soundPan(at),gain*(.6+.4*force))
  else if(!muted&&mix&&gain>.025)mix.wall(soundPan(at),gain*(.6+.4*force),world.blocks.some(b=>(b.freightWall||b.rail)&&Math.abs(at.x-b.x)<b.w+.5&&Math.abs(at.z-b.z)<b.d+.5))
}
// Someone flew into a table or a stack of crates and went straight through.
function crash(f,block,at,way,speed){
  if(way.lengthSq()<1e-6)way.set(block.x-at.x,0,block.z-at.z)
  way.normalize()
  if(!props.smash(block,at,way,speed)||!f.root.visible)return
  const near=f===me||faced===f||finish?.loser===f,gain=near?1:.6*(1-T.MathUtils.smoothstep(at.distanceTo(me.p),2,14))
  const force=clamp(speed/6,.55,1),floor=height(at.x,at.z)
  drawn.boards(at,way,.75+.45*force)
  for(const [ahead,up] of [[0,0],[.45,.25]])turf.burst(new V(at.x+way.x*ahead,floor,at.z+way.z*ahead),force,'wood',way.clone().multiplyScalar(1.4),Math.max(.05,at.y-floor+up-.1))
  if(near){
    jolt=Math.max(jolt,.75+.4*force)
    controller.rumble(1,240)
    if(state==='fight'){impactTime=Math.max(impactTime,.09);impactAt=time}
  }
  if(!muted&&mix&&gain>.025)mix.smash(soundPan(at),gain)
}
function soundLandings(){
  if(state!=='fight'&&state!=='finish'){
    pendingFalls.clear()
    return
  }
  for(const [f,event] of pendingFalls){
    const age=f.down??(1.88-f.fall)
    const latest=f.down!=null?1.44:event.way?.88:.71
    if(!f.root.visible||age>latest+(f.down==null?.05:.11)){
      pendingFalls.delete(f)
      continue
    }
    // Measure the posed rib cage after the camera and the fall have
    // advanced. Slow motion and hit stop can stretch the release.
    f.targets.chest.getWorldPosition(fallSite)
    const floor=height(fallSite.x,fallSite.z)
    const gap=fallSite.y-(Math.abs(floor-f.p.y)<.42?floor:f.p.y)
    if(age<.14||gap>.32&&age<latest)continue
    pendingFalls.delete(f)
    if(event.thrown&&f.slammed&&event.personal){
      if(state==='fight'){
        impactTime=.1;impactAt=time
        fury.show(f,nearest(f)??null,fallSite,{flash:.5})
      }
      controller.rumble(1,220)
    }
    // Someone who flew in shakes the screen and ploughs up the ground.
    if(event.way&&event.personal&&state==='fight'){
      impactTime=Math.max(impactTime,.07);impactAt=time
      jolt=Math.max(jolt,.7)
      controller.rumble(.8,150)
    }
    if(floor-(f.water??-9)>.05){
      const soil=soilAt(fallSite),hard=event.thrown||event.way||f.down!=null
      if(me.launched===f&&$('notice').textContent===catchThem)notice=0
      fallSite.setY(floor)
      if(hard)drawn.ring(fallSite,soil,event.thrown||f.down!=null?1.15:.95)
      else drawn.puffs(fallSite,5,soil,.85)
      if(event.way)drawn.puffs(fallSite,3,soil,1.2,event.way.clone().normalize())
      dig(fallSite,event.thrown||f.flung||f.down!=null?1:.6,event.way??f.v)
      if(event.way)dig(fallSite.addScaledVector(event.way,.35).setY(height(fallSite.x,fallSite.z)),.7,event.way)
    }
    if(muted||!mix)continue
    const gain=event.personal?1:.48*(1-T.MathUtils.smoothstep(fallSite.distanceTo(me.p),1.8,11))
    if(gain<=.025)continue
    const {wet,wash}=surfaceSound(fallSite,floor)
    mix.landing(fallSite,soundPan(fallSite),gain,event.thrown||!!event.way,wet,wash)
  }
}
function hearFeet(dt){
  if(!mix||muted||ride.active||dt<=0){
    footfalls.clear()
    return
  }
  listenerRight.set(1,0,0).applyQuaternion(cam.quaternion)
  for(const f of alive){
    const distance=f.p.distanceTo(me.p)
    if(distance>9||f.swim>0||f.fall>0||f.heldBy||!f.root.visible){
      footfalls.delete(f)
      continue
    }
    let pair=footfalls.get(f)
    if(!pair){
      pair=[{},{}]
      footfalls.set(f,pair)
    }
    for(let i=0;i<2;i++){
      const foot=f.targets.feet[i],state=pair[i]
      if(!foot.valid){
        state.gap=null
        continue
      }
      const {rear,front}=foot
      const heel=rear.y-height(rear.x,rear.z),toe=front.y-height(front.x,front.z)
      const gap=Math.min(heel,toe)
      const pad=heel<toe?rear:front
      if(state.gap==null||Math.hypot(pad.x-state.x,pad.z-state.z)>1.65){
        state.high=0
        state.last=elapsed
        state.gap=gap
      }
      // One sound per lift. A pivot with the toe still grounded is
      // silent even if the heel rises well above the path.
      state.high=Math.max(state.high,gap)
      if(gap<.023&&state.high>(f.block?.039:.05)){
        if(elapsed-state.last>.135){
          const drop=clamp((state.gap-gap)/dt/3)
          const force=clamp(.17+.37*f.moving+.28*drop+.34*clamp(state.high/.38))
          const gain=f===me?1:.73*(1-T.MathUtils.smoothstep(distance,1.8,9))
          const offset=(pad.x-me.p.x)*listenerRight.x+(pad.z-me.p.z)*listenerRight.z
          const pan=clamp(offset/Math.max(1.35,distance),-.86,.86)
          const {wet,wash}=surfaceSound(pad,pad.y)
          if(gain>.025)mix.step(pad,wet,force*gain,i?1:-1,pan,wash)
          state.last=elapsed
        }
        state.high=0
      }
      state.gap=gap;state.x=pad.x;state.z=pad.z
    }
  }
}
const facing=()=>new V(sin(yaw),0,-cos(yaw))
// The keys or the stick: right, then away from the camera.
const steering=()=>{
  const on=(...keys)=>Number(keys.some(k=>input.has(k)))
  return [on('d','arrowright')-on('a','arrowleft')+stick.x,on('w','arrowup')-on('s','arrowdown')-stick.z]
}
const steer=(x,z)=>facing().multiplyScalar(z).addScaledVector(new V(cos(yaw),0,sin(yaw)),x).clampLength(0,1)
function note(freq){
  mix?.cue?.(freq)
}
function message(text,time=1.7){$('notice').textContent=text;notice=time}
const normals=Array.from({length:8},(_,i)=>new V(sin(i*PI/4),0,cos(i*PI/4)))
const {fence,update:drawFence}=boundary(scene,normals)
let waitingCar=null
const startCars=document.createElement('div')
const roam=document.createElement('button')
roam.hidden=true
roam.textContent='FREE ROAM'
roam.onclick=()=>{
  drop={spawn:[-78,130],aim:[-78,115],route:'roam'}
  $('go').click()
}
$('explore').append(roam)
startCars.id='garage'
const carName=sport=>sport==='buggy'?'BUGGY':sport?'SPORTS CAR':'SUV'
function carStatus(sport,status){
  const button=startCars.children[Number(sport)]
  button.disabled=status==='loading'
  const label=sport&&status==='ready'&&ride.gtReady?'ISLAND GT':carName(sport)
  button.textContent=(status==='loading'?'LOADING ':status==='ready'?'DRIVE ':'RETRY ')+label
  if(status==='loading'||waitingCar?.sport!==sport)return
  const request=waitingCar
  waitingCar=null
  vehicleControls()
  if(state!=='fight'||ride.active)return
  if(status!=='ready'){message(low?'Car unavailable • Tap Drive to retry':'Car unavailable • G for buggy');return}
  if(request.site.distanceToSquared(me.p)>1||elapsed-request.at>6){
    message(low?'Car ready • Tap Drive':'Car ready • Press '+(sport?'R':'E'))
    return
  }
  drive(sport)
}
const ride=garage(scene,free,normals,carStatus,(speed,front)=>mix?.joint?.(speed,front))
$('explore').append(startCars)
for(const sport of [false,true,'buggy']){
  const button=document.createElement('button')
  button.textContent='LOADING '+carName(sport)
  button.disabled=true
  button.onclick=()=>{
    if(!ride.ready(sport)){ride.preload(sport);return}
    drop={spawn:[0,-263],aim:[0,-410],route:'drive',sport}
    $('go').click()
  }
  startCars.append(button)
}
const driveButton=document.createElement('button')
driveButton.textContent='Drive'
driveButton.onclick=()=>press('e')
$('top').prepend(driveButton)
const touchKeys=Array.from(document.querySelectorAll('#touch [data-key]'))
const labels=touchKeys.map(b=>b.textContent.trim())
let parking=false
function vehicleControls(){
  driveButton.hidden=!!self
  driveButton.textContent=waitingCar?'Cancel drive':parking?'Cancel stop':ride.active?'Exit car':'Drive'
  touchKeys.forEach((b,i)=>{
    b.hidden=ride.active&&(i===1||i===6)
    b.lastChild.textContent=ride.active?[ride.guided?'Manual':'Assist','','Look back','Reverse','Brake','Gas'][i]:labels[i]
  })
  $('touch').classList.toggle('driving',ride.active)
}
let arrival=null
function dismount(park=false){
  parking=false
  let exit=null
  if(park){
    // Test the path from the sill as well as the landing. A thin rail
    // or a gap beside a bridge must not let the driver exit through it.
    const right=new V(cos(ride.angle),0,sin(ride.angle))
    const ahead=new V(right.z,0,-right.x)
    const step=new V()
    function doorClear(side,along,across,pad){
      step.copy(me.p).addScaledVector(right,side*across).addScaledVector(ahead,along)
      step.y=height(step.x,step.z)
      return step.y>=.13&&Math.abs(step.y-me.p.y)<=.39&&free(step,pad)&&
        !molten(step.x,step.z)&&!inLake(step.x,step.z)&&
        !normals.some(n=>step.dot(n)>radius-1)&&
        !alive.some(f=>f!==me&&f.p.distanceToSquared(step)<2.56)
    }
    doors: for(const along of [0,-.9,.76,-.46,.38]){
      for(const side of [-1,1]){
        if(!doorClear(side,along,1.31,.34))continue
        if(doorClear(side,along,1.86,.59)||doorClear(side,along,1.62,.45)){
          exit=step
          break doors
        }
      }
    }
    if(!exit){
      vehicleControls()
      message('Both doors blocked • Move the car and try again')
      return
    }
  }
  ride.leave(!!exit,exit)
  if(exit){
    me.p.copy(exit)
    if(!reducedCamera.matches){
      arrival={eye:cam.position.clone(),aim:cam.getWorldDirection(new V()).multiplyScalar(7).add(cam.position),age:0}
      boom=Infinity
    }
    message(low?'Parked • Tap Drive to get back in':'Parked • E to get back in')
  }
  // The three touch pedals share buttons with grab, kick and punch.
  // Require a fresh press after returning to the fighter.
  for(const key of ['f','k','j',' ','v','b','w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'])input.delete(key)
  stick.setScalar(0);$('stick').firstChild.style.transform=''
  drag=null
  me.root.visible=true
  me.root.rotation.y=PI-yaw
  me.v.setScalar(0)
  vehicleControls()
  mix?.motor?.(null)
}
function drive(sport){
  if(waitingCar){
    const cancel=waitingCar.sport===sport||!sport
    waitingCar=null
    vehicleControls()
    if(cancel){message('Drive cancelled');return}
  }
  if(ride.active){
    if(parking){
      parking=false
      vehicleControls()
      message('Stop cancelled')
    }else if(Math.abs(ride.speed)>.35){
      parking=true
      vehicleControls()
      message(low?'Braking • Tap Cancel stop to keep driving':'Braking • E to keep driving')
    }else dismount(true)
    return
  }
  if(me.hp<=0)return
  if(me.attack||me.fall>0||me.evade>0||me.stun>0||me.heldBy){
    message('Finish the move before driving');return
  }
  const parked=ride.nearby?.(me.p,sport)?ride.parkedAt:null
  if(alive.some(f=>f!==me&&(f.p.distanceToSquared(me.p)<16||parked&&f.p.distanceToSquared(parked)<16))){
    message('Move clear of the fight to drive');return
  }
  if(!parked&&!ride.ready(sport)){
    waitingCar={sport,site:me.p.clone(),at:elapsed}
    vehicleControls()
    message('Loading '+carName(sport)+' • Stay close')
    ride.preload(sport)
    return
  }
  // Avoid choosing a lane that would immediately force a dismount.
  const traffic=(x,y,z)=>alive.some(f=>f!==me&&
    (f.p.x-x)**2+(f.p.y-y)**2+(f.p.z-z)**2<7.29)
  const reason=ride.enter(me.p,yaw,radius,sport,traffic,cam,me.driver)
  if(reason){message(reason);return}
  yaw=ride.angle
  drag=null
  arrival=null
  me.root.visible=false;me.block=false;me.link=null;me.moving=0;me.v.setScalar(0)
  portal.gate.visible=false
  duel=kickView=handView=0
  vehicleControls()
  if(ride.reverseExit)message(low?'Hold Reverse to back out':'Hold S or ↓ to back out')
  else if(drop?.route==='steel')message(low?'Hold Gas • Brake at the foundry':'W to drive • Space to brake at the foundry • E to exit')
  else message(low?'Stick to steer • Assist follows the road':'WASD or arrows • Q road assist • Space brake • E exit')
}
const wallContact={x:0,z:0,depth:0}
function tunnelContact(p,pad,contact,slide=false){
  if(p.z< -199-pad||p.z> -155+pad||Math.abs(p.x-130)>19+pad||p.y>18)return false
  for(const b of world.tunnel){
    if(p.y>=b.top||Math.abs(p.z-b.z)>=b.radius+pad)continue
    if(!boxContact(p.x-b.x,p.z-b.z,b.w,0,b.radius+pad,contact))continue
    if(!slide)return true
    p.x+=contact.x*contact.depth
    p.z+=contact.z*contact.depth
  }
  return false
}
// The rail bounds stop at the board edge. Tower bases project beyond
// it, and the swimmer and camera can pass through the bays between.
function riverPile(b,p,pad,actor=null){
  if(Math.abs(p.x-b.x)>b.w+pad+.32||Math.abs(p.z-b.z)>b.d+pad+.32)return false
  for(const post of b.piles){
    const dx=p.x-post.x,dz=p.z-post.z,r=pad+post.radius
    const d2=dx*dx+dz*dz
    if(d2>=r*r)continue
    if(!actor)return true
    const d=Math.sqrt(d2)
    const nx=d>1e-6?dx/d:1,nz=d>1e-6?dz/d:0
    p.x+=nx*(r-d);p.z+=nz*(r-d)
    // Let the swimmer glide along the post without repeatedly pushing
    // into it after releasing the movement input.
    if(actor.swim){
      const inward=Math.min(0,nx*actor.glide.x+nz*actor.glide.z)
      actor.glide.x-=nx*inward;actor.glide.z-=nz*inward
    }
    return true
  }
  return false
}
function free(p,pad=.65,overRail=false,camera=false,contact=null,swimView=false,through=false){
  if(tunnelContact(p,pad,contact))return false
  if(pen.on&&!camera&&pen.past(p,pad)>0)return false
  if(!camera&&inRampFlow(p.x,p.z,pad))return false
  if(ride.obstruction?.(p,pad,false,0,contact))return false
  if(!camera&&world.coastRocks.blocked(p.x,p.z,pad,terrainLevel))return false
  return !pineContact(p,pad)&&!world.blocks.some(b=>{
    if(swimView&&b.piles)return riverPile(b,p,pad)
    // Boards fade out for the lens, and someone sent flying breaks them.
    if(b.brittle&&(camera||through))return false
    if(b.palm&&b.stem)return !camera&&palmContact(b,p,pad,contact)
    return !(camera&&b.palm)&&!(overRail&&b.rail)&&(!b.deck||p.y<4.59)&&
      boxContact(p.x-b.x,p.z-b.z,b.w,b.d,pad,contact)&&!(camera&&b.span&&p.y+pad<spanUnderside(p.x,p.z,pad))
  })
}
// A steep bank can cut across both map axes. Keep the component of
// the step along its contour without adding speed or crossing lava.
function followBank(p,x,z,clear){
  if(clear(p.x,p.z))return
  const dx=p.x-x,dz=p.z-z
  const run=Math.hypot(dx,dz)
  p.x=x;p.z=z
  if(run<1e-6)return
  const reach=T.MathUtils.clamp(run,.065,.42)
  const gx=height(x+reach,z)-height(x-reach,z)
  const gz=height(x,z+reach)-height(x,z-reach)
  const slope=gx*gx+gz*gz
  let best=0
  function tryStep(u,v){
    const progress=u*dx+v*dz
    if(progress<=best||!clear(x+u,z+v))return
    // The projected step can reach a different rock or parked car
    // than the original movement tested before the slope check.
    const end=new V(x+u,p.y,z+v)
    if(!free(end,.4))return
    best=progress
    p.x=end.x;p.z=end.z
  }
  if(slope>1e-9){
    const along=(dx*gz-dz*gx)/slope
    tryStep(gz*along,-gx*along)
  }
  // Flat shelf edges and bridge corners may have no usable gradient.
  tryStep(0,dz)
  tryStep(dx,0)
}

// Stay on the surface approached by the player. A swimmer entering
// from the side must never snap up onto the road near an abutment.
function channelClear(x,z){
  const ceiling=spanUnderside(x,z,.4)
  return ceiling===Infinity||ceiling>Math.max(1.13,groundBelowSpan(x,z)+1.98)
}
function place(f,x,z){
  f.p.set(x,height(x,z),z)
  f.swim=f.stroke=f.paddle=f.surfaceY=0
  f.waveSlope=new V()
  f.water=waterLevel(x,z)
  f.glide=new V()
  f.wakeVelocity=new V()
  f.wakePower=0
  f.reading=null
  f.mind=null;f.held=false
  f.guardImpact=null
  f.atEase=0;f.cheer=f.joy=f.sprawl=f.landing=null;f.slammed=f.flung=f.glare=false;f.hurled=f.launched=null
  f.holdCrossing=false
  f.lastMove=null
  f.resetUntil=0
  f.dashed=f.spreeEnd=f.provoked=-9
  f.prey=null;f.waits=false
  f.shortStep=false
  Object.assign(f,{hp:100,en:100,cd:0,evade:0,stun:0,fall:0,flinch:0,taunt:0,warmed:0,down:null,heldBy:null,round:false,kicks:0,nextRear:true,alertness:0,lookYaw:0,lookLift:0,combo:0,attack:null,block:false,
    hype:0,wind:null,open:0,blockAt:-9,sweep:null,swept:null,rush:null,caught:0,streak:0,streakEnd:0,fired:null,splat:null,slapped:-9,remote:false,net:null,sent:null})
  f.root.visible=true;f.v.setScalar(0)
}
function openGate(preview=false){
  if(!preview&&(me.fall>0||me.heldBy||me.attack||cool>0||radius<9||me.stun>0))return
  const front=facing(),start=me.p.clone().addScaledVector(front,2.4)
  let dest
  for(let i=0;i<16;i++){
    const goal=me.p.clone().multiplyScalar(-.78)
    goal.y=0
    if(goal.length()<10)goal.copy(front).multiplyScalar(radius*.65)
    goal.applyAxisAngle(new V(0,1,0),i*.43).clampLength(0,Math.min(coast-5,radius-5))
    if(!inLake(goal.x,goal.z)&&!molten(goal.x,goal.z)&&free(goal,1.4)&&goal.distanceTo(me.p)>5){dest=goal;break}
  }
  if(!dest||!free(start,.85)||normals.some(n=>start.dot(n)>radius-.5)){message('Turn toward open ground');return}
  dest.y=height(dest.x,dest.z)
  portal.destination.copy(dest)
  portal.gate.position.set(start.x,height(start.x,start.z)+1.55,start.z)
  portal.gate.visible=true;ttl=7;cool=16
  if(!preview){note(180);message('Through to '+district(dest.x,dest.z)[0])}
}
let drop=null,descent=null
function takeControl(){
  if(!descent)return
  cam.clearViewOffset()
  descent=null
}
function safePoint(x,z){
  for(let i=0;i<130;i++){
    const r=.52*Math.sqrt(i),a=i*2.4
    const p=new V(x+r*sin(a),0,z+r*cos(a))
    if(Math.hypot(p.x,p.z)<coast&&!molten(p.x,p.z)&&!inLake(p.x,p.z)&&free(p,.68))return [p.x,p.z]
  }
  return [0,0]
}
// Choose a clear approach at the selected district. Test the whole
// run-in so the two fighters never start on opposite sides of a wall.
function approach(distances,from=me.p,heading=yaw){
  const p=new V()
  let best=null,score=Infinity
  for(const distance of distances){
    for(let i=0;i<32;i++){
      const angle=heading+Math.ceil(i*.5)*(i%2?1:-1)*PI/16
      const n=Math.ceil(distance/.22)
      let y=from.y,grade=0,clear=true
      for(let j=1;j<=n;j++){
        p.set(from.x+sin(angle)*distance*j/n,0,from.z-cos(angle)*distance*j/n)
        p.y=height(p.x,p.z)
        grade=Math.max(grade,Math.abs(y-p.y))
        if(grade>.21||!free(p,.47)||Math.hypot(p.x,p.z)>coast-.4){clear=false;break}
        y=p.y
      }
      if(!clear)continue
      const cost=grade*3+Math.abs(y-from.y)*.56+.041*i+.29*(distances[0]-distance)
      if(cost<score){
        score=cost;best=p.clone()
      }
    }
    if(best)break
  }
  return best
}

let boom=Infinity,railLift=0,headroom=0,facePan=0,faceTilt=0,craterView=0,spanView=0,gateView=0
const restoreBoom=cameraDamper(.091,32)
const frameGate=cameraDamper(.21),dampBridgeView=cameraDamper(.19),frameCrater=cameraDamper(.18)
function shotZoom(value){
  if(cam.zoom===value)return
  cam.zoom=value
  cam.updateProjectionMatrix()
}
// A battle royale starts on open ground with everyone already in sight. The
// nearest rival is a few steps away, the last ones run in from the edges.
// Each spot has at least 15 m of sunlit ground round it: the resort lawn, the
// lawn by the pool, the lake shore, the west meadow and the beach.
const fields=[[108,76],[62,-22],[-280.4,0],[24,62],[-60,258]]
// A battle royale has eight fighters: the player and one rival per rank.
const ranks=[7,13,17,23,28,34,40]
// Which way the sun stands. The first rivals come from the other side, so the
// light falls on their faces and on the side of the fight the camera is on.
const sunward=Math.atan2(world.sun.x,world.sun.z)
const shaded=(x,z)=>world.blocks.some(b=>{
  if(b.w>.5||b.d>.5||b.brittle)return false
  const dx=b.x-x,dz=b.z-z,along=dx*sin(sunward)+dz*cos(sunward)
  return along>-1.5&&along<9&&Math.abs(dx*cos(sunward)-dz*sin(sunward))<3.4
})
let matches=0
// The roll call before a battle royale. Nobody moves until the call.
let roll=null
const held=()=>!!(roll||bout?.held)
function gather(others){
  const {x,z}=me.p,taken=[me.p],way=Math.random()<.5?-1:1
  // How far a straight run from the middle stays clear.
  const clear=(a,limit)=>{
    let y=me.p.y
    for(let d=.8;d<=limit;d+=.8){
      const spot=new V(x+d*sin(a),0,z+d*cos(a))
      spot.y=height(spot.x,spot.z)
      if(!Number.isFinite(spot.y)||Math.abs(spot.y-y)>.4||spot.y<.15||!free(spot,.47)||inLake(spot.x,spot.z)||molten(spot.x,spot.z))return d-1.6
      y=spot.y
    }
    return limit
  }
  others.sort(()=>Math.random()-.5).forEach((f,i)=>{
    let best=null
    for(let k=0;k<20;k++){
      const a=sunward+PI+way*([.95,-.2,-1.15][i]??i*2.4)+(k%2?-1:1)*Math.ceil(k/2)*.31,d=clear(a,ranks[i]),spot=new V(x+d*sin(a),0,z+d*cos(a))
      const room=Math.min(...taken.map(p=>Math.hypot(p.x-spot.x,p.z-spot.z)))
      if(d<3||room<3)continue
      const dark=shaded(spot.x,spot.z),score=d+Math.min(room,7)-(dark?8:0)
      if(!best||score>best.score)best={spot,score}
      if(d>=ranks[i]&&room>=7&&!dark)break
    }
    const spot=best?.spot??new V(x+4*sin(i),0,z+4*cos(i))
    place(f,...safePoint(spot.x,spot.z))
    taken.push(f.p)
  })
}
function reset(){
  // Everyone starts the match fresh. Between rounds the marks stay.
  for(const f of roster)f.wear.clean()
  if(ride.active)dismount()
  ride.clearParked?.()
  arrival=null
  takeControl()
  shotZoom(1)
  film.clear();$('replay').hidden=true;inside.hide()
  finish=ringView=roll=null;paired=called=false
  elapsed=0;zone=soloZone;self=null;watching=false;vehicleControls();radius=zone.wall;ko=0;yaw=.36;pitch=.15;cool=ttl=impactTime=0;impactAt=-1
  poseCarry=0
  clash.clear()
  footfalls.clear()
  pendingFalls.clear();turf.clear();drawn.clear();props.reset();thrown.length=0
  let launch=null
  if(drop?.route==='steel'){
    const [x,z]=drop.spawn
    for(const offset of [0,4,8]){
      const spawn=[x-offset,z]
      if(ride.canStart(spawn,drop.aim,radius)){launch={spawn,aim:drop.aim};break}
    }
  }else if(drop?.route==='circuit'){
    const [,x,z]=drop.zone
    launch=circuitStart(x,z,(p,aim)=>ride.canStart(p,aim,radius))
  }else if(drop?.route==='drive'){
    for(const z of [-263,-274,-286,-300,-312,-326,-348,-363]){
      const spawn=[0,z],aim=[0,z-16]
      if(ride.canStart(spawn,aim,radius)){launch={spawn,aim};break}
    }
  }
  // A pedestrian search at sea level can move a validated bridge
  // launch off the lane. Keep the tested position and heading paired.
  if(launch&&drop.route!=='steel')Object.assign(drop,launch)
  const field=!drop&&!online.active?fields[matches%fields.length]:null
  place(me,...(launch?launch.spawn:drop?safePoint(...drop.spawn):field?safePoint(...field):[-78,130]))
  if(drop){
    const [tx,tz]=drop.aim||drop.zone.slice(1)
    yaw=Math.atan2(tx-me.p.x,me.p.z-tz)
    if(drop.route==='rim')pitch=.095
  }
  boom=Infinity;railLift=0;headroom=0;facePan=0;faceTilt=0;crowd=0;duel=0;kickView=0;wideUntil=0;handView=0;manualUntil=0;shot.set(0,0,0)
  punchPartner=null;punchUntil=0;punchArc=0
  const spawns=[[-76.96,127.3],[-212,83],[-136,-110],[-97,-202],[137,-20],[199,113],[104,250]]
  craterView=spanView=gateView=kickRate=kickAngle=0
  frameGate(0,0,0,true)
  dampBridgeView(0,0,0,true)
  frameCrater(0,0,0,true)
  landingPartner=null;landingUntil=0
  bridgeShoulder=0;bridgeAim.setScalar(0);flank=felled=0
  scree.clear()
  if(online.active){startOnline();return}
  const pair=drop?.pair
  const rival=roster[drop?.rival??(selection+1)%portraits.length]
  const others=roster.filter(f=>f!==me).sort(()=>Math.random()-.5)
    .sort((a,b)=>(b===rival)-(a===rival)).slice(0,ranks.length)
  const exploring=drop?.route==='roam'
  const lineup=exploring?[me]:pair?[me,rival]:[me,...others]
  if(pair){
    const p=approach([2.85,2.35,1.82,1.4])
    const [x,z]=p?[p.x,p.z]:safePoint(me.p.x+2.45,me.p.z)
    place(rival,x,z)
    yaw=Math.atan2(x-me.p.x,me.p.z-z)
  }else if(field){
    gather(others)
    // Over the shoulder on the sunny side, so the first rival isn't hidden
    // behind the player.
    yaw=Math.atan2(others[0].p.x-me.p.x,me.p.z-others[0].p.z)
    yaw-=.24*Math.sign(sin(sunward+yaw))
  }else if(!exploring){
    if(drop&&Math.hypot(me.p.x,me.p.z)>350){
      for(let i=0;i<spawns.length;i++){
        const [, , , ,x,z]=regions[i+2]
        spawns[i]=[x,z]
      }
    }
    spawns.forEach(([x,z],i)=>{
      const receiving=drop?.route==='steel'&&x===-212
      if(receiving){x=foundryStop-6.8;z=93.4}
      if(drop&&Math.hypot(x-me.p.x,z-me.p.z)<5){x=-x;z=-z}
      place(others[i],...safePoint(x,z))
      if(receiving)others[i].holdCrossing=true
    })
    // On the long approach, let the player see the bridge before the
    // first exchange. Use an existing entrant, even on a mid-flight drop.
    const roadStart=drop?.route==='drive'
    if((roadStart||drop?.route==='furnace')&&others.length){
      // Drivers can cross the entire bridge before meeting the rival.
      // Leave space to brake on the shelf without blocking the lane.
      const station=roadStart?-9:Math.min(153,me.p.z-summitZ-68)
      const x=roadStart?-10:0
      const z=summitZ+station
      const start=new V(x,height(x,z),z)
      if((roadStart||station>=36)&&free(start,.85)&&!inLake(x,z)){
        const entrant=others.reduce((a,b)=>a.p.distanceToSquared(me.p)>b.p.distanceToSquared(me.p)?a:b)
        place(entrant,x,z)
        entrant.holdCrossing=true
      }
    }
    // Remote drops can leave a lone fighter waiting for the cage.
    // Redirect a distant entrant to an open lane near that start.
    if(drop&&!drop.route&&others.every(f=>f.p.distanceTo(me.p)>8)){
      const p=approach([6.8,5.7,4.65])
      if(p&&others.every(f=>f.p.distanceTo(p)>2.6)){
        const far=others.reduce((a,b)=>a.p.distanceToSquared(me.p)>b.p.distanceToSquared(me.p)?a:b)
        place(far,p.x,p.z)
      }
    }
  }
  for(const f of roster){
    f.poseBucket=-1
    f.root.visible=lineup.includes(f);f.preview=false;f.bar.visible=f!==me;f.clock=0;f.moving=0
    f.link=null
    if(!f.root.visible){f.down=null;f.attack=null;f.heldBy=null}
  }
  alive=lineup.slice();portal.gate.visible=false
  for(const f of lineup){
    f.root.rotation.y=f===me?PI-yaw:pair?-yaw:field?Math.atan2(me.p.x-f.p.x,me.p.z-f.p.z):f.holdCrossing?0:Math.atan2(-f.p.x,-f.p.z)
    f.pose(0,0,cam)
  }
}
function cover(title,body,button,ink=''){
  roam.hidden=true
  if(waitingCar){waitingCar=null;vehicleControls()}
  startCars.hidden=true
  $('leave').hidden=false
  $('leave').textContent=drop?.route==='roam'?'CHOOSE ANOTHER DROP':state==='over'?'CHANGE FIGHTER':'LEAVE MATCH'
  moveset.hide()
  $('cover').classList.toggle('result',state==='over')
  $('cover').classList.toggle('resting',state==='paused')
  $('cover').classList.toggle('signed',!!ink)
  $('title').style.setProperty('--ink',ink)
  $('hud').hidden=true;$('cover').hidden=false;$('title').innerHTML=title;$('summary').textContent=body;$('go').textContent=button
  input.clear();me.link=null;stick.setScalar(0);$('stick').firstChild.style.transform=''
}
function pause(){
  if(state!=='fight')return
  if(online.active){online.menu();return}
  state='paused'
  const roaming=drop?.route==='roam'
  if(roaming)cover('Free <b>roam</b>','Resume here or choose another drop on the island.','RESUME')
  else cover('Time <b>out</b>','The fight waits for you.','RESUME')
  $('label').textContent=$('status').textContent
  moveset.show(me.label||styles[me.id].name,styles[me.id],{roam:roaming,duel:!!bout,held:controller.held})
}
function streetParking(){
  const sites=[
    [-76,121,0],[-104.54,104,PI,true],[-248,89.25,1.77,true,'foundry'],[-214.8,88.55,1.74,true,'foundry'],
    [-183,78,-1.56],[-136,-110,0],[-97,-202,1.6],
    [137,-20,3.14],[199,113,0],[104,250,-1.55],[-234,-20,1.55],[-156,173,0],
    [10,6,0],[221,-91,3.14],[-104,200,0],[-136,-124,3.14],[7,-1495,0]
  ]
  for(const {x,z} of outerPins){
    const start=circuitStart(x,z)
    if(!start)continue
    const {spawn:[px,pz],aim:[tx,tz]}=start
    const heading=Math.atan2(tx-px,pz-tz)
    const shoulder=Math.random()<.5?-6:6
    sites.push([px+cos(heading)*shoulder+sin(heading)*9,pz+sin(heading)*shoulder-cos(heading)*9,heading,false,'circuit'])
  }
  // Fill gaps only where the other parking attempts left no car nearby.
  sites.push([-112,176,PI,true,'local'],[-112,-38,0,true,'local'],
    [6,-266,PI,true,'local'],[-6,269,0,true,'local'],
    [209,-61,PI,false,'local'],[14,38,1.56,false,'local'])
  ride.scatter?.(sites,radius,alive,me.p)
}
// Browsers only allow sound after a tap or a key. Start loading then, so
// the announcer is ready for the first round.
function wakeSound(){
  if(!sound&&window.AudioContext)sound=new AudioContext()
  sound?.resume()
  if(sound&&!mix){
    mix=soundscape(sound)
    mix.mute(muted)
    setTimeout(()=>{if(state==='menu'&&!$('choose').hidden&&!$('cover').inert)announce('choose_your_character')},1100)
  }
}
const announce=line=>{
  mix?.say(line)
  if(line==='fight')excite(.65)
}
for(const type of ['click','keydown'])addEventListener(type,wakeSound,{once:true})
$('go').onclick=()=>{
  wakeSound()
  if(state==='over'&&onward&&!online.active){onward();return}
  onward=crown=null
  const restart=state!=='paused'
  if(restart&&(!drop?.pair||online.active))climb.leave()
  roam.hidden=true
  if(restart){
    reset();note(740)
    bout=online.active?online.match.duel?newBout(()=>online.waiting(bout.round)):null:drop?.pair?newBout():null
    if(bout)localStorage.setItem('lcs-bouts',++coached)
    const other=bout&&alive.find(f=>f!==me)
    if(other)openRing((me.p.x+other.p.x)/2,(me.p.z+other.p.z)/2)
    else closeRing()
    if(!drop&&!online.active){
      // Thick grass all round, and somewhere else next time.
      lawn.tend(me.p.x,me.p.z,36,1)
      matches++
      if(!reducedCamera.matches)callRoll()
    }
    panel.wins(bout?.wins)
    $('hud').classList.toggle('duel',!!bout)
    if(bout&&online.active)online.set(1)
  }
  $('leave').hidden=true
  $('atlas').hidden=true
  $('online').hidden=true
  menu.open(false)
  state='fight';$('hud').hidden=false;$('cover').hidden=true
  if(restart&&drop?.route==='drive')drive(drop.sport)
  if(restart&&(drop?.route==='steel'||drop?.route==='circuit')){
    drive('buggy')
    if(ride.active&&ride.toggleGuide(me.p)){
      vehicleControls()
      message(low?'Hold Gas • Steer to take over':'Hold W • Steer to take over')
    }
  }
  if(restart&&!drop?.pair&&!online.active)streetParking()
}
// Sound and music each have a switch in the fight and on the menus.
let tuneless=localStorage.getItem('lcs-music')==='off'
function switches(){
  for(const b of document.querySelectorAll('[data-switch]'))
    b.setAttribute('aria-pressed',b.dataset.switch==='music'?tuneless:muted)
}
for(const b of document.querySelectorAll('[data-switch]'))b.onclick=()=>{
  if(b.dataset.switch==='music')localStorage.setItem('lcs-music',(tuneless=!tuneless)?'off':'on')
  else mix?.mute(muted=!muted)
  switches()
}
switches()
// Every stage has its own tune. Battle royale borrows the bridge's and a
// drive round the island the lawn's.
function tune(){
  if(state==='menu'||state==='map')return 'menu'
  if(!bout)return state==='over'?'menu':drop?.route?'lawn':'bridge'
  return bout.tune??=stages[stageAt(me.p.x,me.p.z)][5]
}
function mood(){
  if(state==='menu'||state==='map'||state==='over'&&!bout)return 'menu'
  if(state==='finish')return 'off'
  if(state!=='fight')return 'rest'
  if(held())return 'hold'
  return called||bout&&(Math.min(...bout.wins)>0||alive.some(f=>f.hp<=25))?'last':'fight'
}
$('pause').onclick=pause
window.onblur=()=>{if(online.active)input.clear();else pause()}
document.onvisibilitychange=()=>{
  if(!document.hidden)sound?.resume()
  else if(!online.active){pause();sound?.suspend()}
}
const moves={j:[.34,6,5,1.42],k:[.62,12,9,1.78],f:[.92,20,15,1.2]}
const handReset=.14
// How close two standing bodies can get.
const apart=.98
function nearest(f){
  // Someone they just sent flying comes first, for as long as they can be
  // caught in the air. Someone else may well be standing closer.
  const b=f.launched
  if(b?.hp>0&&b.flung&&!b.smashed&&b.fall>1.2)return b
  return f.prey?.hp>0&&f.prey!==f?f.prey:closest(f)
}
// The picture stays with them until they have landed.
function subject(f){
  const b=f.launched
  return b?.hp>0&&b.flung&&b.fall>.9&&b.p.distanceTo(f.p)<7?b:nearest(f)
}
// In a crowd the rivals take turns. One goes for a player, the others pair
// off with each other or keep their distance until it is their go.
const played=b=>b===me&&!watching||b.human
function hunt(f){
  if(bout||f===me||f.remote||alive.length<3||drop?.route==='roam'){f.prey=null;f.waits=false;return}
  let best=null,least=Infinity
  for(const b of alive)if(b!==f&&b.hp>0){
    const near=b.p.distanceTo(f.p)
    const taken=played(b)&&alive.some(o=>o!==f&&o!==b&&!o.remote&&o.prey===b&&!o.waits&&o.p.distanceTo(b.p)<Math.max(3,near))
    const cost=near+(taken&&elapsed>f.provoked?9:0)-(f.prey===b?1.5:0)
    if(cost<least){least=cost;best=b;f.waits=taken&&elapsed>f.provoked}
  }
  f.prey=best
}
function closest(f){
  let best=null,d=Infinity,visible=null,close=3*3
  for(const b of alive)if(b!==f&&b.hp>0){
    const n=b.p.distanceToSquared(f.p)
    if(n<d){best=b;d=n}
    if(n<close&&!freightRoutes.separates(f.p,b.p)){visible=b;close=n}
  }
  return visible??best
}
// Estimate the entry once, before the shoulders turn. A high cover
// shortens the available stroke by the depth of the blocking forearm.
// Leave a little bend at contact and never move a close fighter back.
function straightEntry(f,target,strike){
  if(!target.block||target.en<=7)return 1
  const axis=target.p.clone().sub(f.p)
  axis.y=0
  const gap=axis.length()
  if(gap<1)return 1
  axis.normalize()
  const goal=target.targets[aimsLow(strike)?'chest':'head'].getWorldPosition(new V()).addScaledVector(axis,-.205)
  goal.y+=.025
  intercept(target.targets.arms,goal,axis)
  const [shoulder,elbow,wrist]=f.targets.arms[strike.cross?1:0].map(b=>b.getWorldPosition(new V()))
  const span=shoulder.distanceTo(elbow)+elbow.distanceTo(wrist)
  const other=f.targets.arms[strike.cross?0:1][0].getWorldPosition(new V())
  // Both shoulders change places on a cross. Measure the lead from
  // the centreline so a loaded rear shoulder doesn't shorten the step.
  const lead=.37*shoulder.distanceTo(other)
  const origin=shoulder.lerp(other,.5).addScaledVector(axis,lead)
  const offset=goal.sub(origin)
  const along=offset.dot(axis)
  const sideways=offset.addScaledVector(axis,-along).lengthSq()
  const reach=Math.sqrt(Math.max(0,(span*.94)**2-sideways))
  return T.MathUtils.clamp(gap+reach-along,1,1.18)
}
// Slip the way the stick points, or straight back.
function dodgeWay(){
  const way=steer(...steering())
  if(ringView&&way.lengthSq()>.05)return way.normalize()
  const from=ringView&&nearest(me)
  return from?me.p.clone().sub(from.p).setY(0).normalize():facing().negate()
}
// Dust jumps off the ground round a fighter who is picked, and round the winner.
function flourish(f){
  drawn.clear()
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  drawn.ring(f.p,soilAt(f.p),.7)
}
function rouse(f){
  f.fired=0
  panel.call('Fired up',f===me,styles[f.id].ink,1000)
  fury.show(f,nearest(f),null)
  drawn.ring(f.p,soilAt(f.p),1)
  if(mix&&!muted)mix.charge(soundPan(f.p))
  excite(.7)
}
// A knockdown takes them through the air, onto the ground and back up.
const fallPace=f=>(f.slammed||f.flung?1:1.3)*(f.fall>1.3?f.hurled?.8:1:!f.sprung?1.12:f.fall>.98?2.6:1.65)
// A tap on dodge while down springs them up as soon as they land.
function spring(f){
  if(f.sprung||f.hp<=0||f.en<12)return
  f.sprung=true;f.en-=12
  online.emit('v',{f:f.id,u:1})
}
function act(f,k,special=null,quick=null){
  if(online.frozen||held()||clash.has(f)&&!quick)return
  if(f.swim>0)return
  if(f===me&&pursue(f,k,nearest(f)))return
  if(k==='v'&&f.fall>0)return spring(f)
  if(f.heldBy||f.fall>0||f.cd>0||f.stun>0||f.hp<=0||f.wind)return
  const style=styles[f.id]
  if(k==='x'){
    const target=nearest(f),move=style.special
    if(f.hype<100||!target||target.swim>0||target.fall>0||f.p.distanceTo(target.p)>4.6||
      freightRoutes.separates(f.p,target.p)){
      if(f===me)message(f.hype<100?'Land hits to charge '+move.name:target?.fall>0?'Let them get up first':'Get closer for '+move.name)
      return
    }
    f.hype=0;f.block=false;f.attack=null;f.link=null
    f.wind={age:0,time:move.time,move,target}
    windUp(f)
    online.emit('w',{f:f.id,t:target.id})
    return
  }
  if(k==='v'&&f.en>=22){
    f.block=false;f.evade=.24;f.cd=.52;f.en-=22
    // Slip outside a straight punch, duck under anything else.
    const threat=nearest(f)?.attack
    f.slip=threat?.target===f&&threat.kind==='j'&&!threat.hook&&!aimsLow(threat)
    f.v.copy(f===me?dodgeWay():new V(cos(f.root.rotation.y),0,-sin(f.root.rotation.y))).multiplyScalar(12)
    online.emit('v',{f:f.id,s:f.slip?1:0})
  }else if(moves[k]&&f.en>=moves[k][1]||special&&moves[k]){
    if(!special&&!quick&&dashIn(f,k,nearest(f)))return
    const [duration,cost,base,range]=moves[k],target=special?.target??nearest(f)
    const own=special?special.move.damage:base*(k==='j'?style.hand:k==='k'?style.kick:style.grab)
    // Rivals go a little easier on each other, so there is someone left to beat.
    const damage=f===me||online.active?own:own*(target===me?skill().power:.7)
    const reach=special?range+.3:range
    if(!target||target.swim>0||target.fall>0&&!special?.air)return
    if(f.p.distanceToSquared(target.p)<9&&freightRoutes.separates(f.p,target.p))return
    f.block=false;f.en-=special||quick?0:cost;f.cd=duration
    const combo=k==='j'&&elapsed<f.chainEnd?f.combo%style.hands.length:0
    f.combo=k==='j'?(combo+1)%style.hands.length:0
    f.nextRear=punch(style.hands[f.combo]).cross
    let token=quick??(special?special.move.hand:style.hands[combo])
    const hand=k==='j'?punch(token):{}
    const {hook=false,cross=false,upper=false,high=false}=hand
    if(hook)f.cd=.47
    else if(upper)f.cd=.46
    else if(cross)f.cd=.37
    f.chainEnd=elapsed+f.cd+.42
    let rib=false
    if(k==='k'){
      token=quick??(special?special.move.kick:style.kicks[f.kicks++%style.kicks.length])
      f.round=!leadKick(token)
      if(f.round){
        // Commit at launch. A change of guard after the chamber must
        // never redirect the foot or bypass a block.
        rib=/^(rib|double)$/.test(token)||!special&&!quick&&target.block
        f.cd=token==='double'?.9:rib?.64:.67
      }
    }
    const form=k==='f'||rib&&token!=='double'?0:formOf(token),jump=leaps(token)
    if(quick)f.cd=k==='k'?.36:.29
    else if(jump)f.cd=k==='k'?.78:.7
    else if(!special)f.cd/=style.tempo
    f.attack={kind:k,round:k==='k'&&f.round,rib,cross,hook,upper,high,form,special:!!special&&!special.move.dash,dash:!!special?.move.dash,air:!!special?.air,rush:!!quick,age:0,duration:f.cd,damage,reach,target,done:false}
    f.lastMove=k
    sendAttack(f)
    if(k==='j')prepareHands(f,target)
  }
}
// Measure the stance once as a punch begins, on every machine that
// draws it, so the step under the glove starts from the visible feet.
function prepareHands(f,target){
  {
    {
      const hook=f.attack.hook
      if(!hook)f.attack.entry=straightEntry(f,target,f.attack)
      f.attack.start=f.p.clone()
      f.attack.feet=f.targets.legs.map(([, ,boot,sole],i)=>{
        const at=boot.getWorldPosition(new V())
        const toe=boot.children.find(o=>o.isBone)
        const lever=toe?.getWorldPosition(new V()).sub(at)
        const airborne=at.y-height(at.x,at.z)-sole>.085
        const pad=f.targets.feet?.[i]
        const pivot=!airborne&&pad?.valid&&pad.skinned&&
          Math.abs(pad.front.y-height(pad.front.x,pad.front.z))<.055?pad.front.clone():null
        return {at,toe,lever,airborne,pivot}
      })
    }
  }
}
// Keep one deliberate tap through late recovery. Held buttons use the
// same handoff, but release cancels an automatic repeat.
function strikeKey(k){return k==='j'||k==='k'}
function requestMove(k){
  if(ride.active)return
  if(clash.has(me)){if(k==='j')clash.tap();return}
  const a=me.attack
  if(strikeKey(k)&&a&&strikeKey(a.kind)&&me.cd>0&&me.cd<=.15){
    me.link={from:a,key:k,tapped:true}
    return
  }
  if(k==='c'||k==='v'||k==='f'||k==='x')me.link=null
  if(k==='j'||k==='k'||k==='f'||k==='v'||k==='x')act(me,k)
}
function followThrough(f){
  const a=f.attack
  if(f.stun>0||f.evade>0||f.fall>0||f.heldBy||f.hp<=0){
    f.link=null
    return
  }
  if(f.link&&(!f.link.tapped&&!input.has(f.link.key)||a&&a!==f.link.from||
    f.link.from.target.hp<=0||f.link.from.target.fall>0))f.link=null
  if(!f.link&&a&&strikeKey(a.kind)&&f.cd<=.15){
    const key=input.has('j')?'j':input.has('k')?'k':null
    if(key&&f.en>=moves[key][1])f.link={from:a,key,tapped:false}
  }
  if(f.link&&f.cd<=0){
    const {key,from}=f.link
    f.link=null
    if(nearest(f)===from.target)act(f,key)
  }
}
function press(k){
  if(state==='finish'){
    if(k==='escape'||k==='enter'||k===' ')showResult()
    return
  }
  if(state==='map'){if(k==='escape')atlas.exit();return}
  if(k==='h'&&state==='fight'){$('hud').hidden=!$('hud').hidden;return}
  if(k==='escape'){if(state==='paused')$('go').click();else pause();return}
  if(state!=='fight')return
  if(watching){if(k==='j'||k===' '||k==='d')watch(1);else if(k==='a')watch(-1);return}
  if(online.active&&(k==='e'||k==='r'||k==='g')){message('Cars are parked for online matches');return}
  if(bout&&/^[ergq]$/.test(k))return
  bout?.hurry();roll?.hurry()
  takeControl()
  if(k==='e'||k==='r'||k==='g'){drive(k==='g'?'buggy':k==='r');return}
  if(ride.active&&k==='q'){
    const active=ride.guided
    if(ride.toggleGuide?.(me.p))message(low?'Hold Gas • Steer to take over':'Hold W • Steer to take over')
    else message(active?'Manual steering':'Face the foundry, coastal road or volcano approach')
    vehicleControls()
    return
  }
  input.add(k)
  if(ride.active)return
  if(k==='q')openGate()
  else requestMove(k)
}
window.onkeydown=e=>{
  if(/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName))return
  if(online.key(e))return
  if(ride.active&&state==='fight'&&(e.key===' '||e.key.startsWith('Arrow')))e.preventDefault()
  if(!e.repeat)press(e.key.toLowerCase())
}
window.onkeyup=e=>input.delete(e.key.toLowerCase())
const controller=gamepad({
  press:k=>{if(state==='menu'||state==='over'){if(state==='menu'&&!$('versus').hidden){if(k==='v')$('versus').click();else if(k==='j')menu.step(1);else if(k==='k')menu.step(-1);else if(k==='c')menu.back()}else if(k==='v')$('go').click()}else press(k)},
  release:k=>input.delete(k),
  steer(x,z){stick.set(x,0,z)},
  look(x,y){
    if(state!=='fight'||ride.active)return
    manualUntil=elapsed+1.2
    if(ringView)profile.turn(x*2.9)
    yaw+=x*2.9;pitch=clamp(pitch+y*1.7,.08,.85)
  }
})
for(const b of document.querySelectorAll('[data-key]')){
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);press(b.dataset.key)}
  b.onlostpointercapture=()=>input.delete(b.dataset.key)
}
$('stick').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);moveStick(e)}
function moveStick(e){
  if(!e.currentTarget.hasPointerCapture(e.pointerId))return
  takeControl()
  const r=e.currentTarget.getBoundingClientRect()
  stick.set((e.clientX-r.x-56)/43,0,(e.clientY-r.y-56)/43).clampLength(0,1)
  $('stick').firstChild.style.transform='translate('+stick.x*40+'px,'+stick.z*40+'px)'
}
$('stick').onpointermove=moveStick
$('stick').onlostpointercapture=()=>{stick.setScalar(0);$('stick').firstChild.style.transform=''}
let drag
$('world').onpointerdown=e=>{
  if(state==='finish'){showResult();return}
  if(state!=='fight')return
  bout?.hurry();roll?.hurry()
  takeControl()
  e.currentTarget.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,total:0}
}
$('world').onpointermove=e=>{
  if(!drag||state!=='fight')return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  drag.total+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY
  if(ride.active){ride.look?.(dx,dy);return}
  if(drag.total>6)manualUntil=elapsed+2.5
  if(ringView)profile.turn(dx*.006)
  yaw+=dx*.006;pitch=clamp(pitch+dy*.004,.08,.85)
}
$('world').onpointerup=e=>{if(watching){if(drag&&drag.total<8)watch(1)}else if(drag&&drag.total<8&&state==='fight')requestMove(e.button===2?'k':'j');drag=null}
$('world').onpointercancel=()=>drag=null
window.oncontextmenu=e=>e.preventDefault()
// Both arms round the hips. From here to the ground takes a little longer
// than the reach did, so the weight can be seen.
function seize(f,b){
  const a=f.attack
  b.heldBy=f;b.attack=null;b.wind=null;b.block=false;b.v.setScalar(0)
  f.root.rotation.y=Math.atan2(b.p.x-f.p.x,b.p.z-f.p.z)
  b.root.rotation.y=f.root.rotation.y+PI
  if(!a||a.duration>=1.4)return
  a.age*=1.4/a.duration;a.duration=1.4
  f.cd=Math.max(f.cd,a.duration-a.age)
}
// A body only takes off with open ground behind it. With water, a drop or a
// rock there it goes down on the spot. A wall is fine if it may stop them.
function roomBehind(p,way,far=3.4,stopped=false){
  for(let d=.8;d<far;d+=.8){
    const spot=p.clone().addScaledVector(way,d)
    spot.y=height(spot.x,spot.z)
    if(stopped&&(pen.on&&pen.past(spot,.4)>0||world.blocks.some(b=>upright(b)&&!b.brittle&&boxContact(spot.x-b.x,spot.z-b.z,b.w,b.d,.4))))return true
    if(stands.near(spot)||Math.abs(spot.y-p.y)>.45||!free(spot,.4,false,false,null,false,true)||inLake(spot.x,spot.z)||molten(spot.x,spot.z))return false
  }
  return true
}
// What is close behind someone about to be knocked back: boards that give, or
// something that does not.
function backedUp(p,way,far){
  const spot=new V()
  for(let gap=.1;gap<=far;gap+=.1){
    spot.copy(p).addScaledVector(way,gap)
    spot.y=height(spot.x,spot.z)
    if(Math.abs(spot.y-p.y)>.45||inLake(spot.x,spot.z)||molten(spot.x,spot.z)||inRampFlow(spot.x,spot.z,.4))return null
    if(world.blocks.some(b=>b.brittle&&boxContact(spot.x-b.x,spot.z-b.z,b.w,b.d,.4)))return {gap,boards:true}
    if(!free(spot,.4))return {gap}
  }
  return null
}
// Their back meets the wall: the head cracks against it, the arms splay out,
// and they are open for a moment.
function pin(f){
  const s=f.splat,{way,speed,by,mild}=s
  if(f.hp<=0||f.evade>0||f.heldBy||f.down!=null||elapsed>s.at+.66){
    // They push off again.
    if(s.hit&&!f.remote&&f.hp>0&&f.fall<=0)f.v.addScaledVector(way,-1.3)
    f.splat=null
    return
  }
  if(s.hit||elapsed<s.at)return
  s.hit=true
  f.slam={at:f.targets.chest.getWorldPosition(new V()).addScaledVector(way,.12),x:-way.x,z:-way.z,speed:mild?2:speed}
  if(mild||f.fall>0){f.splat=null;return}
  f.attack=f.wind=null;f.block=false
  f.stun=.64
  f.v.setScalar(0)
  if(f===me||by===me)panel.call('Wall slam',by===me,styles[by.id].ink,800)
}
function resolve(f,a,tip,contact,told=null){
  const b=a.target
  // The machine that owns the attacker decides. Everyone else plays
  // the same reaction when the message arrives.
  if(f.remote&&!told)return
  if(b.hp<=0||!told&&(b.fall>0&&!a.air||b.evade>0||b.p.distanceTo(f.p)>a.reach))return
  if(!told&&freightRoutes.separates(f.p,b.p))return
  const direction=b.p.clone().sub(f.p).normalize()
  if(!told&&direction.dot(new V(sin(f.root.rotation.y),0,cos(f.root.rotation.y)))<.35)return
  if(!told&&a.kind==='f'&&b.heldBy!==f)return
  if(a.kind==='f'){
    direction.y=0
    direction.normalize().applyAxisAngle(new V(0,1,0),-.32)
  }
  a.landed=true
  b.heldBy=null
  // A strike that connects flows straight into the next one.
  if(a.kind!=='f'&&!a.special&&!a.rush&&!f.remote&&!twice(a))f.cd=Math.min(f.cd,a.kind==='k'?.28:a.hook||a.upper?.15:.1)
  let guard=told?told.guard:b.block&&!a.sure&&a.kind!=='f'&&b.en>7
  // A block raised on the beat turns the strike away and leaves the
  // attacker open. Both hands are always moving, so a counter has to be a
  // heavy blow that beats a strike already on its way.
  const parry=told?told.parry:guard&&!a.special&&((b===me&&!watching||b.remote&&b.human)&&b.sharp||b.mind?.answer==='parry')&&elapsed-b.blockAt<parryWindow
  const heavy=a.kind==='k'||a.hook||a.upper
  const counter=told?told.counter:!guard&&a.kind!=='f'&&!!(b.attack&&!b.attack.done&&b.attack.kind!=='f'&&heavy&&b.attack.age>b.attack.duration*.25||b.open>elapsed)
  const share=twice(a)?a.second?.65:.5:1
  // A heavy blow uses whatever stands behind them.
  const solid=(heavy||a.special)&&!guard&&!parry&&!a.rush&&!a.air&&!(twice(a)&&!a.second)?backedUp(b.p,direction.clone().setY(0).normalize(),a.kind==='k'||a.special?1:.7):null
  const damage=told?told.damage:Math.round(parry?0:guard?(a.special?a.damage*.4:1.5):a.damage*share*(counter?1.3:1)+(solid?3:0))
  // The blow that ends it goes straight through the guard.
  if(guard&&!b.remote&&damage>=b.hp)guard=false
  const felled=!guard&&!a.rush&&(a.kind==='f'||!!a.special||a.air||flying(a)||!!solid?.boards||counter&&a.kind==='k'&&a.round&&!a.rib||
    heavy&&!twice(a)&&f.streak>=5&&elapsed<f.streakEnd)
  if(told)a.air=told.air
  else online.emit('h',{f:f.id,t:b.id,guard,parry,counter,damage,k:a.kind,drop:felled,u:a.air?1:0})
  b.hp-=damage
  b.provoked=elapsed+4
  // The flurry leaves the last word to the signature move.
  if(b.remote||a.rush)b.hp=Math.max(1,b.hp)
  else if(b.hp<=0)online.emit('k',{f:b.id,by:f.id})
  if(!f.remote)f.hype=Math.min(100,f.hype+(a.special||a.rush?0:damage*(counter?2.3:1.7)))
  if(!b.remote)b.hype=Math.min(100,b.hype+(parry?24:damage*.9))
  // Nearly beaten, they dig in: the signature move is ready at once.
  if(bout&&b.hp>0&&b.hp<=25&&b.fired==null){
    b.fired=elapsed+(a.rush?1.4:.35)
    if(!b.remote)b.hype=100
  }
  if(!guard){
    f.streak=elapsed<f.streakEnd?f.streak+1:1
    f.streakEnd=felled?elapsed:elapsed+1.25
  }
  if(parry){
    // Swept aside: the attacker is dragged off balance after their own
    // strike while the defender is already free to answer.
    f.open=elapsed+.75
    f.swept={at:elapsed,across:limb(a)?1:-1};a.swept=true
    b.sweep={at:elapsed,low:aimsLow(a),high:!!a.high||a.kind==='k'&&!!a.round&&!a.rib,arm:limb(a)?0:1}
    f.stun=.6;f.caught=elapsed+.6
    const past=new V(direction.z,0,-direction.x).multiplyScalar(f.swept.across)
    f.v.addScaledVector(direction,1.6).addScaledVector(past,2.2)
    if(!f.remote){f.cd=Math.max(f.cd,.6);f.link=null}
    if(!b.remote){b.cd=0;b.en=Math.min(100,b.en+12)}
  }
  // Sample the incoming arc before either fighter moves away.
  const impulse=direction.clone()
  impulse.y=0
  impulse.normalize()
  // Keep the last part of the incoming swing even when the wrist
  // stops against the guard on the exact contact frame. Sample in
  // attack time so hit stop and audio settings cannot change the pose.
  const speed=a.contactVelocity?.length()??null
  const kick=a.kind==='k'
  const response=speed==null?1:.72+.41*T.MathUtils.smoothstep(speed,1.3,kick?10:7.5)
  const lift=speed?clamp(a.contactVelocity.y/Math.max(2,speed),-.65,.65):0
  if(tip&&a.approachTip){
    const arc=tip.clone().sub(a.approachTip)
    arc.y=0
    const travel=arc.length()
    if(travel>.001&&arc.normalize().dot(impulse)>-.25){
      const sweep=(a.hook||a.round)?.56:.29
      impulse.lerp(arc,sweep*T.MathUtils.smoothstep(travel,.008,.063)).normalize()
    }
  }
  const body=aimsLow(a)
  let cut=false
  if(guard){
    a.guarded=true;b.en-=parry?0:a.special?34:5;b.flinch=.18;b.guardArm=a.guardArm
    a.blockedAt=a.age
    // Measure the opposing moment about the attacker's planted foot
    // before the guard separates. A square catch has little twist.
    if(a.kind==='k'&&contact){
      const pivot=f.targets.legs[1-limb(a)][2].getWorldPosition(new V())
      const torque=(contact.x-pivot.x)*impulse.z-(contact.z-pivot.z)*impulse.x
      a.blockTurn=T.MathUtils.clamp(torque/.64,-1,1)
    }
    b.guardKick=a.kind==='k'
    b.guardLow=body
    const chest=b.targets.chest.getWorldPosition(new V())
    const lever=contact?contact.clone().sub(chest):null
    const turn=lever?T.MathUtils.clamp((lever.z*impulse.x-lever.x*impulse.z)/.24,-1,1):0
    const [left,right]=b.targets.legs.map(chain=>chain[2].getWorldPosition(new V()))
    const base=right.sub(left)
    base.y=0
    // Project the force onto the stance line so a square stance
    // shares the load and a staggered one settles onto the back leg.
    const shift=base.clone().multiplyScalar(base.dot(impulse)/Math.max(.09,base.lengthSq()))
    const straight=a.kind==='j'&&!a.hook
    // Keep only the preceding catch. Its weight may still be on the
    // rear foot when the opposite glove intercepts the next punch.
    const prior=b.guardImpact
    const previous=prior&&elapsed-prior.at<.35?prior:null
    if(previous)previous.previous=null
    // Glove contacts use a second segment starting at the wrist.
    // Its local zero is already at full leverage on the forearm.
    const leverage=a.blockSurface?.glove?1:(a.blockSurface?.along??null)
    b.guardImpact={impulse,at:elapsed,turn,shift,response,lift,leverage,straight,cross:straight&&a.cross,
      arm:a.guardArm,kick,low:body,previous}
    // The guard holds, but a heavy blow still drives its owner back.
    const shove=parry?0:a.special?8:kick?twice(a)?2:4.6:a.hook||a.cross||a.upper?2.3:.9
    b.v.addScaledVector(direction,shove)
    if(shove>3&&b.p.distanceTo(me.p)<9)dig(b.p,.05*shove,b.v)
  }
  else{
    b.guardImpact=null
    cut=!!tip&&b.wear.bruise(tip,a.special?.95:kick?.5:a.hook||a.upper?.42:a.cross?.34:.22,body)
    if(cut){
      // It gets everywhere.
      if(!kick)f.wear.stain(a.cross?1:0,a.special?.4:.24)
      f.wear.spatter(a.special?.12:.05);b.wear.spatter(a.special?.18:.08)
    }
    b.wear.sweat(.02)
    // Sample the defender before cancelling an interrupted stride.
    const raisedLeg=b.attack?.kind==='k'?limb(b.attack):-1
    const raised=b.targets.legs[raisedLeg]
    const punchArm=b.attack?.kind==='j'?(b.attack.cross?1:0):-1
    const punching=b.targets.arms[punchArm]
    b.footing=a.kind==='f'?null:{
      at:elapsed,origin:b.p.clone(),heavy:kick,rib:!!a.rib,impulse,response,lift,
      punch:punching?{index:punchArm,upper:punching[0].getWorldQuaternion(new T.Quaternion()),
        elbow:punching[1].quaternion.clone(),wrist:punching[2].quaternion.clone()}:null,
      interrupted:raised?{index:raisedLeg,thigh:raised[0].getWorldQuaternion(new T.Quaternion()),
        knee:raised[1].quaternion.clone(),boot:raised[2].getWorldQuaternion(new T.Quaternion())}:null,
      ankles:b.targets.legs.map(chain=>chain[2].getWorldPosition(new V()))
    }
    // Heavy blows keep a fighter reeling longer. A clean head kick into
    // an open swing puts them down.
    // Each further hit of a flurry holds them for less, so there is
    // always a way out.
    b.stun=(kick?a.rib?.38:.42:a.hook||a.upper?.35:a.cross?.29:.22)*Math.max(.6,1.12-.06*f.streak)
    if(a.rush){b.stun=.5;b.caught=elapsed+.3}
    // A light punch hurts but can't stop a special on its way.
    const winding=heavy||a.kind==='f'||a.rush||b.hp<=0||b.wind?.move.dash?null:b.wind
    if(winding){b.stun=0;b.footing=null}
    b.attack=null;b.combo=0
    const from=limb(a)?1:-1
    b.reactionSide=a.kind==='k'?a.round?from*(a.rib?.87:1):-.23:a.hook?1.14*from:a.cross?.72:-.63
    b.bodyHit=body;b.lofted=!!a.upper
    if(tip&&b.footing){
      const centre=(body?b.targets.chest:b.targets.head).getWorldPosition(new V())
      a.strikeHit={at:a.age,tip:tip.clone(),centre,impulse,body}
      const lever=tip.clone().sub(centre)
      const moment=lever.z*impulse.x-lever.x*impulse.z
      const turn=T.MathUtils.clamp(moment/(body?.21:.145),-1,1)
      // Retain some follow-through even for a strike through the centre.
      b.reactionSide=.57*b.reactionSide+.63*turn
    }
    // The big shot at the end of a long flurry puts them down as well.
    const drop=told?told.drop:felled
    b.wind=winding
    if(drop){
      b.footing=null
      b.fall=1.88;b.stun=0
      b.sprung=b===me||b.remote?a.air&&b.sprung:Math.random()<(online.active?levels.normal:skill()).spring
      if(b===me&&b.hp>0&&tips-->0)message((low?'Tap Dodge':'Press V')+' to spring up')
      b.flung=a.kind!=='f'&&b.hp>0&&(a.air||solid?.boards||roomBehind(b.p,direction,3.4,true))
      b.smashed=!!a.air
      if(!a.bowled)f.launched=b.flung?b:null
      b.hurled=b.flung&&!a.air?hurl(a,b,direction):null
      if(a.air){
        smash(b,a,direction)
        if(f===me)notice=0
        if(f===me||b===me)panel.call('Air smash',f===me,styles[f.id].ink,800)
      }
      else if(b.flung&&!solid?.boards&&f===me&&hints-->0)message(catchThem,.9)
      f.chaseAt=b.flung&&f!==me&&!f.remote&&!a.air&&Math.random()<(online.active?levels.normal:skill()).chase?elapsed+.16:null
      const away=b.hurled&&!pen.on&&props.toward(b.p,direction,3)||direction
      b.root.rotation.y=b.slammed?f.root.rotation.y+PI:Math.atan2(-away.x,-away.z)
    }
    if(drop)b.v.setScalar(0)
    // A slammed body carries the speed of the throw by itself.
    if(!b.slammed)b.v.addScaledVector(direction,a.rush&&b.hp>0?1.1:a.kind==='f'?10:a.special?9:a.kind==='k'?twice(a)&&!a.second?1.8:6.6:a.hook||a.upper?4.8:a.cross?3.6:2.2)
    if(solid&&!solid.boards&&!winding&&b.hp>0){
      // Fast enough to get there. The speed fades at eight a second.
      const way=direction.clone().setY(0).normalize(),speed=Math.max(8*solid.gap+3,Math.hypot(b.v.x,b.v.z))
      const mild=elapsed-b.slapped<2.2
      b.v.copy(way).multiplyScalar(speed)
      if(!mild)b.slapped=elapsed
      b.splat={way,speed,by:f,mild,hit:false,at:elapsed-Math.log(1-8*solid.gap/speed)/8}
    }
    if((drop&&b.flung||b.hp<=0)&&!b.slammed&&!a.air&&alive.length>2)thrown.push({b,by:f,at:elapsed,count:a.bowled??1})
    if(a.bowled&&(f===me||b===me))panel.call(['Two down','Three down','Four down'][Math.min(2,a.bowled-2)],f===me,styles[f.id].ink,900)
    // The one that ends it takes them off their feet.
    if(b.hp<=0&&!b.slammed){
      b.v.addScaledVector(direction,a.special?roomBehind(b.p,direction,5.2)?4:2:heavy?4.6:a.cross?3.9:3.2)
      if(!roomBehind(b.p,direction,4.4))b.v.clampLength(0,7.2)
      // Into the furniture, if there is any just off the line.
      const away=!pen.on&&props.toward(b.p,direction,a.special?4.6:3.6)
      if(away)b.v.copy(away.multiplyScalar(Math.max(9.4,Math.hypot(b.v.x,b.v.z)))).setY(0)
    }
    excite(b.hp<=0?1:drop?.85:counter?.7:kick||a.hook||a.upper?.4:.2)
  }
  const personal=f===me||b===me
  const at=contact??tip
  // Everyone near the lens gets their hits drawn, not only the player.
  const ends=b.hp<=0&&!b.remote
  const weight=ends?2.2:a.special?1.8:a.rush?.9:felled||a.dash||a.bowled?1.45:counter?1.25:kick?1.05:a.hook||a.upper?.92:a.cross?.74:.5
  const bleeds=!guard&&!body&&(cut?weight>.7:weight>=1.2)
  if(a.kind!=='f'&&at&&(!guard||contact)&&(personal||at.distanceTo(cam.position)<15)){
    drawn.hit(at,direction,{weight,guard,parry,body,cut,on:body?b.targets.chest:b.targets.head,floor:b.p,soil:weight>1?soilAt(b.p):null})
    if(bleeds){
      const spot=b.p.clone().addScaledVector(direction,.35+.9*Math.random()).setY(0)
      spot.y=height(spot.x,spot.z)
      const soil=soilAt(spot)
      if(soil==='water')bleed(spot,weight)
      else if(Math.abs(spot.y-b.p.y)<.12&&/grit|sand|wet/.test(soil))drawn.stain(spot,direction,.7+.45*weight)
    }
  }
  if(mix&&!muted){
    if(b.fall>0||a.special||b.hp<=0)pendingFalls.set(b,{personal,thrown:a.kind==='f',way:b.hurled||a.air&&b.flung?direction.clone().setY(0).setLength(1.6):null})
    const source=contact??tip??b.p
    const gain=personal?1:.48*(1-T.MathUtils.smoothstep(source.distanceTo(me.p),1.8,11))
    if(gain>.025){
      mix.hit(a,guard,soundPan(source),gain,speed,{from:f.id,to:b.id,parry,weight:bleeds?weight:0,special:!!a.special||!!a.air,last:b.hp<=0})
    }
  }
  if(personal){
    impactTime=b.slammed&&a.kind==='f'?0:guard?.03:heavy?.1:a.cross?.07:.045
    if(counter)impactTime=.15
    if(felled&&a.kind!=='f')impactTime=.18
    else if(a.dash&&!guard)impactTime=Math.max(impactTime,.13)
    // Follow the same incoming arc as the defender. Aim in radians
    // so the response stays small even with the camera against a wall.
    impactAt=time
    impactAxis.copy(impulse)
    impactAxis.y=a.kind==='f'?-.65:(body?-.23:.32)+.28*lift
    impactAxis.normalize().multiplyScalar(response*(guard?.006:kick?.024:a.hook||a.cross?.018:.012))
    // The camera takes the blow too, and works its way in as they trade.
    jolt=Math.min(1,Math.max(jolt*.5,parry?.55:guard?.16:felled||b.hp<=0?1:counter?.85:heavy?.62:a.cross?.4:.24))
    heat=Math.min(1,heat+(guard?.05:heavy?.2:.12))
    if(b===me)$('hurt').style.boxShadow='inset 0 0 48px #fa312566'
    if(a.special&&!guard&&!b.slammed)impactTime=a.ender?.27:.2
    if(parry)impactTime=.15
    if(a.rush)impactTime=.03
    if(b.hp<=0&&!b.remote)impactTime=.26
    // Light up the body that was struck. The biggest blows tear the whole
    // picture open, but only for the two people in the fight.
    const ended=b.hp<=0&&!b.remote
    if((ended||b.remote&&!guard)&&tip&&a.kind!=='f'){
      lastBlow={f,b,point:tip.clone(),time,body,on:body?b.targets.chest:b.targets.head,way:direction.clone(),spot:tip.clone(),force:clamp(.85+.1*damage/8,.9,1.25)}
      const by=f.targets[kick?'legs':'arms'][limb(a)],hue=styles[f.id].hue,{spot}=lastBlow,way=direction.clone()
      film.mark(()=>{
        drawn.hit(spot,way,{weight:1.5,body,cut,on:body?b.targets.chest:b.targets.head,floor:b.p})
        fury.show(b,f,spot,{white:true,by,dim:.55,wave:true,hold:.3,hue})
        if(mix&&!muted)mix.hit(a,false,0,.8,speed,{from:f.id,to:b.id,weight:bleeds?2.2:0,special:true,last:true})
        if(mix&&!muted&&inside.on)mix.fracture(finish.wound.body,.8)
      },ended)
    }
    // With others still fighting there is no time to hang around.
    if(!single())impactTime*=.55
    // The scenery drops away for a blink behind the biggest blows.
    if(!guard&&!(a.kind==='f'&&b.slammed&&!ended)&&(tip||ended)){
      const big=ended||a.special||felled
      fury.show(b,f,tip??null,{flash:big?1:a.rush||heavy||counter?.6:.4,white:(big||counter)&&!a.rush,by:a.kind==='f'?null:f.targets[kick?'legs':'arms'][limb(a)],dim:ended||a.special?1:felled||counter?.7:0,wave:big||counter,
        hold:!single()?.06:ended?.42:a.special?.2:.07,hue:ended||a.special?styles[f.id].hue:null})
    }
    // Bigger blows shake harder, and taking one shakes more than landing it.
    const weight=guard?.25:a.special||a.kind==='f'||b.hp<=0?1:kick||a.hook||a.cross?.6:.35
    controller.rumble(b===me?weight:weight*.6,60+150*weight)
    panel.hit({mine:f===me,damage,guard,parry,counter,special:a.special?styles[f.id].special.name:a.air?'Air smash':null,streak:f.streak})
    if(parry)fury.show(f,b,contact??tip??null,{flash:.6})
    if(b.hp<=0&&f===me&&!b.remote&&!online.active)scored(b)
  }
}
// The people round the ring answer what they see.
function excite(strength){
  if(!stands.active)return
  stands.react(strength)
  mix?.crowd(strength)
}
// Load the rear shoulder as a blocked jab comes back. Keep the link
// only while the same guard stays in reach. A slip, a counter or a
// change of opponent cancels the follow-up before the next swing.
function returnCross(f,target,dist){
  // The animation can finish one simulation step before the cooldown.
  // Preserve its identity across that boundary, as for a held input.
  const jab=f.attack??f.link?.from
  f.link=null
  if(jab?.kind!=='j'||jab.cross||jab.hook||!jab.guarded||jab.target!==target||
     f.cd>.15||f.en<moves.j[1]||f.heldBy||f.stun>0||f.evade>0||f.fall>0||
     !target.block||target.attack||target.evade>0||target.fall>0||target.en<=7||
     dist>1.24||dist<.74||f.p.length()>=radius-2)return false
  const line=target.p.clone().sub(f.p)
  const heading=f.root.rotation.y
  if(line.x*sin(heading)+line.z*cos(heading)<.85*dist)return false
  if(f.cd>0){
    f.link={from:jab,key:'j'}
    return false
  }
  act(f,'j')
  return !!f.attack&&f.attack!==jab
}
// Turn the rival's intent into footwork, checking the ground first.
function spar(f,target,dist,dt,walk){
  const line=target.p.clone().sub(f.p).setY(0).normalize(),across=new V(line.z,0,-line.x)
  const plan=think(f,target,dist,dt,elapsed,online.active?levels.normal:skill(),styles[f.id])
  const safe=step=>{
    const probe=f.p.clone().addScaledVector(step.clone().normalize(),.62)
    return free(probe,.47)&&Math.abs(height(probe.x,probe.z)-f.p.y)<.25&&probe.length()<radius-2&&
      !inLake(probe.x,probe.z)&&!molten(probe.x,probe.z)
  }
  walk.copy(across).multiplyScalar(plan.side)
  if(plan.side&&!safe(walk)){f.mind.turn*=-1;walk.setScalar(0)}
  const step=line.clone().multiplyScalar(plan.ahead)
  if(plan.ahead>0||plan.ahead&&safe(step))walk.add(step)
  f.reading=target
  f.block=plan.block&&f.en>0
  if(f.block&&!f.held)raise(f,elapsed)
  f.held=f.block
  if(plan.key)act(f,plan.key)
  else if(!f.attack&&!f.wind&&f.hype>=100&&dist<3.1&&target.fall<=0&&
    Math.random()<dt*skill().special*(target.stun>0||target.attack?.done?3:1))act(f,'x')
}
// Give a moving driver room to pass. Stay on the near verge instead
// of pursuing the car into its path. Keep the existing close encounter
// rule when there is no safe shoulder or the car comes to a stop.
function yieldLane(f,walk){
  const line=ride.passingLine(f.p)
  if(!line)return
  const gap=Math.abs(line.offset)
  if(gap>=3.55){walk.setScalar(0);return}
  const side=Math.sign(line.offset)||(f.id%2?1:-1)
  const reach=Math.min(.85,3.55-gap)
  const probe=f.p.clone()
  for(const direction of [side,-side]){
    if(direction!==side&&gap>.45)break
    probe.x=f.p.x+direction*line.x*reach
    probe.z=f.p.z+direction*line.z*reach
    probe.y=height(probe.x,probe.z)
    if(!Number.isFinite(probe.y)||Math.abs(probe.y-f.p.y)>.48||probe.y<.13||
       !free(probe,.47)||molten(probe.x,probe.z)||inLake(probe.x,probe.z)||
       normals.some(n=>probe.dot(n)>radius-1))continue
    walk.set(line.x,0,line.z).multiplyScalar(direction*Math.min(.94,reach*1.6))
    return
  }
  walk.setScalar(0)
}
// Out of arm's reach a punch or a kick starts with a sprint, so nobody has
// to walk the last few steps. Any hit on the way in stops it.
const dashOf=(f,k)=>({dash:true,key:k,wind:'rush',time:.1,damage:moves[k][2]*(k==='k'?styles[f.id].kick:styles[f.id].hand)*1.5,
  ...k==='k'?{kick:styles[f.id].dash.k}:{hand:styles[f.id].dash.j}})
function dashIn(f,k,b){
  if(!strikeKey(k)||!b||elapsed<f.dashed+1.4||f.en<moves[k][1]+12||f.swim>0||b.swim>0||b.fall>0)return false
  const line=b.p.clone().sub(f.p),rise=Math.abs(line.y),gap=line.setY(0).length(),heading=f.root.rotation.y
  if(gap<2.15||gap>5||rise>.7||line.x*sin(heading)+line.z*cos(heading)<.5*gap||freightRoutes.separates(f.p,b.p))return false
  for(const share of [.35,.7]){
    const spot=f.p.clone().addScaledVector(line,share)
    if(!free(spot,.42)||Math.abs(height(spot.x,spot.z)-f.p.y)>.5||inLake(spot.x,spot.z)||molten(spot.x,spot.z))return false
  }
  f.dashed=elapsed;f.en-=12;f.block=false;f.link=null;f.attack=null
  f.wind={age:0,time:.1,move:dashOf(f,k),target:b}
  sprintOff(f,b)
  online.emit('w',{f:f.id,t:b.id,d:k})
  return true
}
// Someone knocked off their feet can be caught once more before they land.
// They hang in the air while the attacker sprints in.
const catchThem='Hit again before they land'
let hints=3,tips=3,heartbeat=0
function pursue(f,k,b){
  if(!strikeKey(k)||!b?.flung||b.smashed||b.hp<=0||b.fall<1.2||
     f.heldBy||f.fall>0||f.stun>0||f.hp<=0||f.wind||f.en<moves[k][1])return false
  // Pressed while the first blow is still going through: go as soon as it is.
  if(b.fall>1.74||f.attack&&!f.attack.done){f.chaseAt=elapsed;f.chaseKey=k;return true}
  const line=b.p.clone().sub(f.p).setY(0)
  if(line.length()>4.6||freightRoutes.separates(f.p,b.p)||!roomBehind(f.p,line.clone().normalize(),line.length()))return false
  f.en-=moves[k][1];f.streakEnd=elapsed+1.5
  leap(f,k,b)
  online.emit('w',{f:f.id,t:b.id,d:k,u:1})
  return true
}
function leap(f,k,b){
  b.smashed=true
  const chest=b.targets.chest.getWorldPosition(new V())
  // Carry them at the height where the blow comes in.
  b.targets.air.float(.3,T.MathUtils.clamp((b.p.y+1.2-chest.y)/.4+.55,-.6,1.4))
  f.block=false;f.link=null;f.attack=null
  const move=dashOf(f,k)
  // A kick to the face goes over a body in the air. Bring the heel down on it.
  if(/flying|cartwheel/.test(move.kick))move.kick='axe'
  f.wind={age:0,time:.06,move,target:b,air:true}
  sprintOff(f,b)
}
// A blow with a run-up behind it sends them flying: metres a second back
// and up. The foot throws them furthest, the knee lifts them.
function hurl(a,b,direction){
  const [back,up,spin]=a.special?[4.6,2.7,2.2]:kneeing(a)?[3,3.2,1]:flying(a)?a.kind==='k'?[4.6,2.5,2.4]:[4.1,2.2,2.2]:a.bowled?[2.7,1.8,1.7]:[3.4,2.1,1.8]
  const far=roomBehind(b.p,direction.clone().setY(0).normalize(),4.2)?1:.6
  return {back:back*far,up,spin}
}
// A kick sends them further, a punch or a heel drives them into the ground.
function smash(b,a,direction){
  const way=direction.clone().setY(0).normalize(),far=roomBehind(b.p,way,4.2)?1:.45
  const kick=a.kind==='k'&&a.form!==formOf('axe')
  b.targets.air.strike(way.multiplyScalar((kick?5.4:3.6)*far).setY(kick?1.7:-4.2),kick?1.7:.6)
}
function sprintOff(f,b){
  if(f!==me&&f.p.distanceTo(me.p)>9)return
  const run=b.p.clone().sub(f.p).setY(0).normalize()
  drawn.puffs(f.p,3,soilAt(f.p),1.05,run.negate());dig(f.p,.35,f.v)
  if(mix&&!muted)mix.dash(soundPan(f.p),f===me||b===me?1:.5)
  if(f!==me&&b!==me)return
  jolt=Math.min(1,jolt*.5+.2)
}
const swinging=f=>!!f?.attack&&!f.attack.landed&&!f.attack.done
// Specials open with a readable wind-up: a sprint into range or a
// full turn on the spot. A clean hit during it cancels the move.
function windUp(f){
  if(f===me||f.p.distanceTo(me.p)<9){
    panel.call(styles[f.id].special.name,f===me,styles[f.id].ink)
    if(f===me)notice=0
    // Cut to their face for a blink, then back to the fight. Not while a
    // blow is on its way to that face.
    if(single()&&!reducedCamera.matches&&!swinging(f.wind?.target)){closeup={f,at:time};f.glare=true;fury.show(f,null,null,{flash:0,dim:.8,hold:.3,hue:styles[f.id].hue})}
    if(mix&&!muted)mix.charge(soundPan(f.p))
  }
  // One beat to see it coming, for both fighters.
  if(single()&&(f===me||f.wind.target===me)){
    impactTime=Math.max(impactTime,.36)
    if(f===me)controller.rumble(.4,130)
  }
}
function windStep(f,walk,dt){
  const w=f.wind,b=w.target
  if(f.stun>0||f.fall>0||f.heldBy||f.hp<=0||b.hp<=0){f.wind=null;return}
  w.age+=dt
  f.block=false
  // The sprint kicks up dust all the way in.
  if(w.move.dash&&!w.air&&w.age>(w.dusted??0)&&f.p.distanceTo(cam.position)<15){
    w.dusted=w.age+.09
    drawn.puffs(f.p,1,soilAt(f.p),.7,f.p.clone().sub(b.p).setY(0).normalize())
  }
  const line=b.p.clone().sub(f.p)
  line.y=0
  const gap=line.length(),bearing=Math.atan2(line.x,line.z)
  walk.copy(line).normalize()
  if(w.air)b.fall=Math.max(b.fall,1.3)
  // They got away. No swing at thin air.
  if(w.move.dash&&w.age>=w.time+.46&&gap>2){f.wind=null;f.cd=.12;return}
  // The body turns inside its own frame, so the line stays on the rival.
  f.root.rotation.y=bearing
  walk.multiplyScalar(w.move.wind==='spin'?gap>1.25?1.7:0:gap>1.15?w.move.dash?1.9:2.5:0)
  // A flying kick or knee takes off well before the rest.
  const leaves=w.move.dash&&leaps(w.move.kick??w.move.hand)?2.7:1.5
  if(w.age<w.time||gap>leaves&&w.age<w.time+(w.move.dash?.46:.38))return
  f.wind=null
  if(f.remote)return
  f.root.rotation.y=bearing
  f.cd=0
  // Catch them with their guard down and the signature move comes at the
  // end of a flurry.
  if(single()&&!w.move.dash&&gap<1.7&&!b.block&&b.evade<=0&&!b.fall)f.rush={from:w,target:b,step:0,wait:0}
  else act(f,w.move.key,w)
}
// Fists that meet in the air. Both arms bounce, sparks fly, and with
// punches the two of them go at it until one gives way.
const clash=clashes({
  strike(f,token){f.attack=null;f.cd=0;act(f,'j',null,token)},
  met({f,b,a,kind,step,rounds}){
    const tip=x=>(kind==='k'?x.targets.legs[limb(x.attack)]:x.targets.arms[limb(x.attack)])[2].getWorldPosition(new V())
    const at=tip(f).add(tip(b)).multiplyScalar(.5),first=step===0,last=step===rounds
    const push=last?3:.6,away=b.p.clone().sub(f.p).setY(0).normalize()
    for(const [x,side] of [[f,-1],[b,1]]){
      x.cd=.16
      if(x.remote)continue
      x.v.addScaledVector(away,side*push)
      x.hype=Math.min(100,x.hype+(first?8:2))
    }
    drawn.hit(at,away,{weight:first||last?1.2:.5,guard:true,parry:first||last})
    // Both colours meet in the middle and fly back at their owners.
    if(first||last)for(const [x,side] of [[f,-1],[b,1]])drawn.blast(at,away.clone().multiplyScalar(side),1.25)
    impactTime=(first?.13:last?.1:.035)*(single()?1:.55)
    jolt=Math.min(1,jolt*.5+(first||last?.75:.45))
    heat=Math.min(1,heat+.2)
    controller.rumble(first||last?.8:.4,90)
    excite(first||last?.7:.3)
    if(mix&&!muted)mix.clash(kind,soundPan(at),first||last?1:.72)
    if(first)panel.say(rounds?'Clash! Tap punch':'Clash','clash',rounds?1300:700)
  },
  over({f,b,taps,rounds}){
    if(!rounds||f.remote||b.remote)return
    // The rival taps too, as fast as their level allows.
    const theirs=skill().mash+Math.random()*2-1,own=f===me||b===me
    const winner=own?taps>theirs?me:f===me?b:f:Math.random()<.5?f:b,loser=winner===f?b:f
    loser.attack=null;loser.link=null
    loser.stun=.5;loser.open=elapsed+.7;loser.caught=elapsed+.5
    loser.swept={at:elapsed,across:1}
    winner.attack=null;winner.cd=0
    act(winner,'j',null,'high')
    const a=winner.attack
    if(!a)return
    Object.assign(a,{rush:false,won:true,duration:.4,damage:9*styles[winner.id].hand})
    winner.cd=.4
    if(own)panel.say(winner===me?'You broke through':'Overpowered',winner===me?'mine':'theirs',900)
  }
})
const kicked=token=>/^(front|side|axe|back|round|rib|switch|crescent)$/.test(token)
// The three nearest rivals land one strike each, then the player shows all three.
function callRoll(){
  const near=alive.filter(f=>f!==me).sort((a,b)=>b.p.distanceToSquared(me.p)-a.p.distanceToSquared(me.p)).slice(-3)
  for(const f of near)f.warmed=styles[f.id].warm.length-1
  roll=rollCall([...near,me],alive.length)
}
// Three quick strikes at the air as a fighter is introduced. The last one
// hangs in front of the camera while the name comes up.
function warmUp(f,rival,at,dt){
  const list=styles[f.id].warm
  if(at<0||!(roll??bout).posing)return
  const a=f.attack
  if(a?.shadow){
    const u=a.age/a.duration
    if(u<strikeAt(a))return
    if(a.last){
      if(f.warmed===list.length){
        // From here on the name is up.
        f.warmed++
        mix?.snap(a,f.id,soundPan(f.p))
        mix?.crowd(.75)
        if(!reducedCamera.matches&&a.sampleTip){
          fury.show(f,null,a.sampleTip,{flash:0,dim:.75,hold:.3,hue:styles[f.id].hue})
          drawn.blast(a.sampleTip,new V(sin(f.root.rotation.y),.1,cos(f.root.rotation.y)),1.5)
        }
      }
      a.held=(a.held??0)+dt
      a.tempo=a.held<.34?.07:1
      return
    }
    if((a.held=(a.held??0)+dt)<.045)return
  }
  if(f.warmed>=list.length)return
  const token=list[f.warmed++],kick=kicked(token),last=f.warmed===list.length
  f.attack={kind:kick?'k':'j',round:kick&&!leadKick(token),rib:false,...punch(kick?'':token),form:formOf(token),
    rush:true,shadow:true,last,age:0,duration:kick?.5:last?.42:.34,damage:0,reach:0,target:rival,done:false}
}
function flurry(f,dt){
  const r=f.rush,b=r.target,a=f.attack,list=r.from.move.rush
  if(!single()||f.stun>0||f.fall>0||f.heldBy||f.hp<=0||b.hp<=0){f.rush=null;return}
  f.link=null;f.block=false
  if(a&&!a.landed&&!a.done)return
  if(a?.landed&&(r.wait+=dt)<.045)return
  // Blocked, or out of reach: go straight to the last blow.
  const stopped=a&&(!a.landed||a.guarded)
  f.attack=null;f.cd=0;r.wait=0
  if(stopped||r.step>=list.length||b.p.distanceTo(f.p)>2){
    f.rush=null
    act(f,r.from.move.key,r.from)
    if(f.attack&&r.step>1){f.attack.ender=true;f.attack.damage*=.62}
    return
  }
  const token=list[r.step++]
  act(f,kicked(token)?'k':'j',null,token)
  if(f.attack)f.attack.damage=r.from.move.damage*.085
}
// Fighters driven by another machine. Ease toward the last reported
// position, carrying its velocity across short gaps in the stream.
function puppet(f,dt){
  const n=f.net
  if(f.attack){
    f.attack.age+=dt*(f.attack.tempo??1)
    if(f.attack.age>=f.attack.duration||f.attack.swept)f.attack=null
  }
  if(f.heldBy&&(!f.heldBy.attack||f.heldBy.hp<=0||f.heldBy.attack.target!==f))f.heldBy=null
  if(f.wind){
    f.wind.age+=dt
    if(f.wind.age>f.wind.time+.5)f.wind=null
  }
  if(!n){f.moving=0;return}
  n.age+=dt
  const lead=Math.min(n.age,.18)
  const goal=new V(n.x+n.vx*lead,n.y,n.z+n.vz*lead)
  if(goal.distanceToSquared(f.p)>36)f.p.copy(goal)
  else f.p.lerp(goal,1-Math.exp(-dt*15))
  const spin=f.wind?.move.wind==='spin'?40:16
  const turn=n.yaw-f.root.rotation.y
  f.root.rotation.y+=Math.atan2(sin(turn),cos(turn))*(1-Math.exp(-dt*spin))
  f.moving=f.attack||f.fall>0||f.stun>0?0:n.moving
  f.block=n.block&&!f.attack&&f.fall<=0
  f.shortStep=false
  f.v.multiplyScalar(Math.exp(-dt*12))
  f.swim=n.swim
  f.water=waterLevel(f.p.x,f.p.z)
  f.surfaceY=f.water
  f.paddle=n.swim?Math.min(1,n.moving):0
  f.stroke+=dt*(n.swim?2.45+3.1*f.paddle:0)
  f.clock+=dt*f.moving*(f.block?2*PI/.265:10)
}
function sendAttack(f){
  const a=f.attack
  online.emit('a',{f:f.id,t:a.target.id,k:a.kind,d:a.duration,
    m:[a.round,a.rib,a.cross,a.hook,a.upper,a.high,a.special,a.form,a.rush,!!a.air].map(Number)})
}
function watch(step){
  const list=alive.filter(f=>f.hp>0)
  if(!list.length)return
  if(bout)return
  if(!watching){
    watching=true
    input.clear()
    online.out(alive.length+1)
    $('hurt').style.boxShadow=''
    yaw=PI-(nearest(me)??list[0]).root.rotation.y
  }
  const at=list.indexOf(me)
  me=list[(at+step+list.length)%list.length]
}
function update(dt){
  elapsed+=dt
  elapsed+=online.drift(elapsed,dt)
  // A move away or a new exchange cancels entry, even if the player
  // returns to the same patch of ground before the download finishes.
  if(waitingCar&&(elapsed-waitingCar.at>6||waitingCar.site.distanceToSquared(me.p)>1||
      me.attack||me.fall>0||me.evade>0||me.stun>0||me.heldBy||me.block)){
    waitingCar=null
    vehicleControls()
    message('Drive cancelled')
  }
  const old=radius
  const exploring=drop?.route==='roam'
  radius=exploring?initialWall:zone.wall-(zone.wall-5.5)*clamp((elapsed-zone.warn)/zone.close)
  if(old>5.5&&radius<=5.5){message('Final octagon');note(920)}
  cool-=dt;ttl-=dt;notice-=dt
  if(ttl<=0||radius<9||normals.some(n=>Math.max(portal.gate.position.dot(n),portal.destination.dot(n))>radius-.6))portal.gate.visible=false
  if(ride.active){
    const turn=Number(input.has('d')||input.has('arrowright'))-Number(input.has('a')||input.has('arrowleft'))+stick.x
    const gas=Number(input.has('w')||input.has('arrowup')||input.has('j'))-
      Number(input.has('s')||input.has('arrowdown')||input.has('f'))-stick.z
    const brake=parking||input.has(' ')||input.has('k')
    const guided=ride.guided
    if(ride.step(me.p,dt,parking?0:clamp(gas,-1,1),clamp(turn,-1,1),brake,radius))mix?.collision?.()
    if(guided&&!ride.guided)vehicleControls()
    yaw=ride.angle
    // Let close encounters resolve on foot. The car cannot trap a
    // fighter against the cage or bypass the shrinking boundary.
    if(normals.some(n=>me.p.dot(n)>radius-2.5)||alive.some(f=>f!==me&&f.p.distanceToSquared(me.p)<7.29)){
      dismount();message('Back on foot')
    }else if(parking&&Math.abs(ride.speed)<=.35)dismount(true)
  }
  if(portal.gate.visible&&Math.hypot(me.p.x-portal.gate.position.x,me.p.z-portal.gate.position.z)<1.18){
    me.p.copy(portal.destination);yaw=Math.atan2(-me.p.x,me.p.z);portal.gate.visible=false
    message(district(me.p.x,me.p.z)[0]);note(860)
  }
  if(!held()&&!watching){
    // Online, one of the two machines calls it for both.
    const foe=me.attack?.target
    if(foe&&(!foe.remote||me.id<foe.id)&&clash.watch(me,foe,elapsed,!!bout||paired&&!online.active))online.emit('x',{f:me.id,t:foe.id})
    clash.step(dt,elapsed,input.has('j'))
  }
  // One more clean hit could end it.
  if(bout&&!bout.held&&me.hp>0&&me.hp<=25&&(heartbeat-=dt)<=0){
    heartbeat=.72
    if(mix&&!muted)mix.heart()
  }
  for(const f of alive){
    if(f.hp<=0)continue
    const lay=f.fall
    f.flinch=Math.max(0,f.flinch-dt);f.fall=Math.max(0,lay-dt*fallPace(f))
    f.wear.sweat(dt*(f.attack?.035:.005));f.wear.bleed(dt)
    if(lay>.98&&f.fall<=.98)f.wear.soil(.34)
    if(f.sprung&&lay>.98&&f.fall<=.98&&mix&&!muted)mix.dash(soundPan(f.p),f===me?.8:.45)
    if(!f.fall)f.sprung=false
    if(f.fired&&elapsed>=f.fired)rouse(f)
    f.cd-=dt;f.stun-=dt;f.evade-=dt
    if(f===me&&ride.active)continue
    if(!exploring)hunt(f)
    const walk=new V(),target=exploring?f:nearest(f)
    if(!target)continue
    const separation=exploring?Infinity:f.p.distanceTo(target.p)
    const dist=separation<4.3&&freightRoutes.separates(f.p,target.p)?Infinity:separation
    // Carry a boxing guard through the last few strides toward a rival.
    // This is visual readiness only. Damage still uses the block input.
    const bearing=f.root.rotation.y
    const ahead=(target.p.x-f.p.x)*sin(bearing)+(target.p.z-f.p.z)*cos(bearing)
    const squared=T.MathUtils.smoothstep(ahead/Math.max(.01,dist),.17,.78)
    const close=(1-T.MathUtils.smoothstep(dist,1.85,4.3))*squared
    f.alertness=T.MathUtils.lerp(f.alertness,close,1-Math.exp(-dt*(close>f.alertness?16:7)))
    // A rival closing from behind should also bring the hands up.
    // Lower them slowly once the exchange is over, including in free roam.
    const quiet=f.attack||f.link||f.block||f.stun>0||f.evade>0||f.fall>0||f.heldBy||f.swim>0
      ?0:T.MathUtils.smoothstep(dist,4.5,8)
    f.atEase=T.MathUtils.lerp(f.atEase,quiet,1-Math.exp(-dt*(quiet<f.atEase?19:3.6)))
    // Sample both fighters before posing either skeleton. Ease through
    // a change of rival and release the gaze when they pass behind.
    const across=(target.p.x-f.p.x)*cos(bearing)-(target.p.z-f.p.z)*sin(bearing)
    const rise=target.p.y-f.p.y+(target.targets?.headHeight??1.6)-(f.targets?.headHeight??1.6)
    const follow=1-Math.exp(-dt*13)
    f.lookYaw=T.MathUtils.lerp(f.lookYaw,close*T.MathUtils.clamp(Math.atan2(across,ahead),-.44,.44),follow)
    f.lookLift=T.MathUtils.lerp(f.lookLift,close*T.MathUtils.clamp(Math.atan2(rise,Math.max(.5,ahead)),-.25,.25),follow)
    const taunt=bout?.held?bout.taunt(f===me?0:1):0
    f.taunt=taunt<1?taunt:0
    if(held())warmUp(f,target,roll?roll.warmUp(f):bout.warmUp(f===me?0:1),dt)
    if(f.remote){puppet(f,dt);continue}
    f.block=false
    f.shortStep=false
    let squareUp=false
    if(f===me&&!watching){
      if(ringView)yaw=profile.heading
      const [x,z]=steering()
      // Follow bends on the marked trail only while the player is
      // pressing straight ahead or backing down the route. A manual
      // turn, sidestep or nearby opponent always takes priority.
      if(drop?.route==='rim'&&z&&Math.abs(x)<.15&&elapsed>manualUntil&&dist>4&&!reducedCamera.matches){
        const desired=followRim(f.p,Math.sign(z))
        if(desired!==undefined){
          const turn=Math.atan2(sin(desired-yaw),cos(desired-yaw))
          if(Math.abs(turn)<1.08)yaw+=turn*(1-Math.exp(-dt*12))
        }
      }
      walk.copy(steer(x,z))
      f.block=!watching&&!f.swim&&input.has('c')&&!f.attack&&!f.wind&&f.en>0
      if(f.block&&!f.held)raise(f,elapsed)
      f.held=f.block
      followThrough(f)
      if(!watching)for(const k of ['j','k','f'])if(input.has(k))act(f,k)
      if(input.has('shift')&&f.en>2&&walk.lengthSq()>.1){walk.multiplyScalar(1.52);f.en-=dt*14}
      else if((dist<2.6||ringView)&&!f.swim&&!f.block&&target.down==null&&!target.fall){
        // In range, circle and back off facing the rival. Sprinting
        // breaks away. Stepping in is a little quicker than giving ground.
        // In the ring the eyes never leave the rival, however far.
        squareUp=true
        const line=target.p.clone().sub(f.p).setY(0).normalize()
        const toward=walk.dot(line),run=.2*T.MathUtils.smoothstep(dist,2.2,3.4)
        // Side steps are the slowest, so the feet can carry them.
        walk.multiplyScalar(ringView?.36+(toward>0?.21+run:.1)*Math.abs(toward):.53+.06*toward+run)
      }
    }else{
      // Release once. Backing away during the encounter must never
      // freeze the rival, and the closing cage takes priority.
      if(f.holdCrossing){
        const driving=target===me&&ride.active
        const remainingPair=alive.length===2&&(!driving||me.p.z> -350)
        const approaching=driving&&ride.toFoundry&&me.p.x>foundryStop+.5
        if(dist<(approaching?5:driving?22:52)||remainingPair||radius<Math.hypot(f.p.x,f.p.z)+160||me.hp<=0)f.holdCrossing=false
      }
      if(Math.hypot(f.p.x,f.p.z)>radius-2)walk.copy(f.p).negate()
      else if(dist>(target.attack?.kind==='k'?1.24:1.04))walk.copy(target.p).sub(f.p)
      if(f.holdCrossing)walk.setScalar(0)
      else if(dist>2)crossingWalk(walk,f.p,target.p,Math.hypot(f.p.x,f.p.z)>radius-2)
      if(!f.holdCrossing&&dist>2&&Math.hypot(f.p.x,f.p.z)<=radius-2)
        freightRoutes.steer(f,target,walk,elapsed)
      if(dist>4&&Math.abs(f.p.x-130)<9&&f.p.z< -154&&f.p.z> -231){
        const out=target.p.z> -154||f.p.length()>radius-2
        if(out||target.p.z< -188||f.p.z< -188)walk.set(130-f.p.x,0,out?5:target.p.z-f.p.z)
      }
      // Run when there is ground to cover, then settle before the first blow.
      walk.y=0;walk.normalize().multiplyScalar(.66+.26*T.MathUtils.smoothstep(dist,3.5,7))
      const linked=returnCross(f,target,dist)
      if(linked)walk.setScalar(0)
      else if(!f.waits&&dist>2.3&&dist<4.8&&f.en>45&&f.cd<=0&&!f.attack&&!f.wind&&!f.holdCrossing&&target.down==null&&
        !(target===me&&ride.active)&&Math.random()<dt*(online.active?levels.normal:skill()).dash)act(f,Math.random()<.6?'j':'k')
      const near=dist<2.75&&!f.holdCrossing&&!(target===me&&ride.active)&&Math.hypot(f.p.x,f.p.z)<radius-2
      if(f.waits&&dist<5.5){
        // Circle just out of reach and wait for a turn.
        // Behind the pair for the camera, so nobody blocks the view.
        const spread=(f.id%2?1:-1)*(.35+.12*f.id),away=Math.atan2(target.p.x-cam.position.x,target.p.z-cam.position.z)
        const post=target===me?away+spread:Math.atan2(f.p.x-target.p.x,f.p.z-target.p.z)+.3*Math.sign(spread)
        walk.set(target.p.x+4*sin(post)-f.p.x,0,target.p.z+4*cos(post)-f.p.z)
        // Round the pair, not through it.
        if(dist<3)walk.addScaledVector(f.p.clone().sub(target.p).setY(0).normalize(),3*(3-dist))
        walk.multiplyScalar(.5).clampLength(0,.62)
        squareUp=f.shortStep=true;f.block=false
      }else if(!near)f.held=false
      else if(!linked&&target.down==null&&f.swim<=0&&squared>.3){
        spar(f,target,dist,dt,walk)
        squareUp=f.shortStep=true
      }
      // Two rivals at it drift clear of the player's own fight.
      if(!bout&&target!==me&&dist<2.75){
        const off=f.p.clone().sub(me.p).setY(0),room=off.length()
        if(room<4)walk.addScaledVector(off.normalize(),.4*(1-room/4))
      }
      if(target===me&&ride.active&&!f.holdCrossing&&!f.attack&&!f.heldBy&&
         f.fall<=0&&f.stun<=0&&f.evade<=0&&Math.hypot(f.p.x,f.p.z)<radius-2)
        yieldLane(f,walk)
    }
    if(f.swim>0){f.block=false;f.shortStep=false;f.link=null}
    if(f.cd<=0&&!f.block&&walk.length()<=1)f.en=Math.min(100,f.en+dt*30*styles[f.id].regen)
    if(f.heldBy&&(!f.heldBy.attack||f.heldBy.hp<=0||f.heldBy.attack.target!==f))f.heldBy=null
    if(f.heldBy){
      const grip=f.heldBy
      f.block=false
      const gap=grip.p.clone().sub(f.p);gap.y=0
      f.root.rotation.y=grip.root.rotation.y+PI
      // Off the ground, the body itself says where its owner is.
      if(f.landing)f.v.setScalar(0)
      else f.v.copy(gap).normalize().multiplyScalar((gap.length()-.72)*22)
    }
    if(f.fall>0||f.caught>elapsed)f.block=false
    if(clash.has(f)){walk.setScalar(0);f.block=false}
    if(held()){walk.setScalar(0);f.block=false}
    if(f.chaseAt&&elapsed>f.chaseAt){const key=f.chaseKey??(Math.random()<.5?'j':'k');f.chaseAt=f.chaseKey=null;pursue(f,key,nearest(f))}
    if(f.wind)windStep(f,walk,dt)
    if(f.rush)flurry(f,dt)
    if(f.stun>0||f.fall>0||f.evade>0||f.heldBy)walk.setScalar(0)
    // Include the strike entry and throw step in the terrain sweep.
    // A rejected move must restore the last grounded position.
    const oldX=f.p.x,oldZ=f.p.z
    if(f.attack){
      const a=f.attack;a.age+=dt*(a.tempo??1)
      const u=a.age/a.duration
      if(u<.4&&a.target.hp>0&&!a.clash){
        // In the air go for the body itself, which trails their footing.
        const spacing=a.air?a.target.targets.chest.getWorldPosition(new V()):a.target.p.clone()
        spacing.sub(f.p).y=0
        // A forearm catches the instep before the chest. Stop the
        // approach earlier instead of crowding the raised knee.
        const ideal=a.kind==='f'?.94:Math.max(apart,(f.targets.range(f,a)??1)-(a.air&&a.kind==='k'?.4:0))
        const step=spacing.length()-ideal
        if(a.air&&!a.done)a.target.fall=Math.max(a.target.fall,1.3)
        if(step>0&&spacing.length()<(flying(a)?3.6:2.2)&&a.target.evade<=0&&(!a.target.fall||a.air&&!a.done)){
          // Stay with a rival who gives ground, so a strike thrown in
          // range still gets there. Only a dodge leaves it behind.
          const pace=a.kind==='j'?2.5:a.kind==='f'?3.5:2
          const chase=a.kind==='f'?0:Math.min(flying(a)?8:5,step/Math.max(dt,.4*a.duration-a.age))
          f.p.addScaledVector(spacing.normalize(),Math.min(step,dt*Math.max(pace,chase)))
        }
        const bearing=Math.atan2(a.target.p.x-f.p.x,a.target.p.z-f.p.z)
        const delta=bearing-f.root.rotation.y
        f.root.rotation.y+=Math.atan2(sin(delta),cos(delta))*(1-Math.exp(-dt*34))
      }
      if(a.kind==='f'&&!a.tried&&u>=.28){
        a.tried=true
        const b=a.target
        if(b.hp>0&&!b.fall&&!b.heldBy&&b.evade<=0&&b.p.distanceTo(f.p)<=a.reach&&
           !freightRoutes.separates(f.p,b.p)){
          seize(f,b)
          online.emit('g',{f:f.id,t:b.id})
        }
      }
      if(!a.done&&a.kind==='f'&&u>=.67){
        a.done=true;resolve(f,a)
        if(a.target.heldBy===f)a.target.heldBy=null
      }
      if(a.kind==='f'&&a.target.heldBy===f&&u<.47){
        // Step in under the weight.
        const reach=a.target.p.clone().sub(f.p);reach.y=0
        const gap=reach.length()
        if(gap>.5)f.p.addScaledVector(reach.normalize(),Math.min(gap-.5,dt*2.6))
      }
      if(a.age>=a.duration||a.swept){
        if(f!==me&&a.kind==='k'&&a.guarded)f.resetUntil=elapsed+.16
        if(f!==me&&a.kind==='j'&&a.guarded&&(a.cross||a.hook)){
          f.resetUntil=elapsed+handReset
          f.combo=0
        }
        f.attack=null
      }
      // The approach above already accounts for the guard. Avoid a
      // second forward stride from pursuit while the glove extends.
      if(f!==me&&a.entry>1&&a.target===target&&(u<.74||target.block)){
        const line=target.p.clone().sub(f.p)
        line.y=0
        line.normalize()
        walk.addScaledVector(line,-Math.max(0,walk.dot(line)))
      }
      walk.multiplyScalar(a.kind==='j'?.4:0)
    }else if(!f.fall&&!f.heldBy&&f.stun<=0&&!f.wind){
      const moving=walk.lengthSq()>.01
      if(moving||dist<3){
        const heading=moving&&!f.block&&!squareUp?Math.atan2(walk.x,walk.z):Math.atan2(target.p.x-f.p.x,target.p.z-f.p.z)
        const delta=heading-f.root.rotation.y
        f.root.rotation.y+=Math.atan2(sin(delta),cos(delta))*(1-Math.exp(-dt*(moving?19:15)))
      }
    }
    const strideX=f.p.x,strideZ=f.p.z
    // Let the legs meet resistance as they submerge. At .74 m the
    // walking pace meets the shallow end of the swimming blend.
    const immersion=passage(f.p.x,f.p.z)?0:T.MathUtils.smoothstep(f.water-f.p.y,.035,.74)
    const pace=f.swim>0?3.6-1.42*f.swim:(f.block?2:5*styles[f.id].pace)*(1-.28*immersion)
    if(f.swim>0){
      // Each arm pulls once per cycle. Drag carries the swimmer through
      // recovery, then dissipates the remaining speed after release.
      const pull=1-.19*cos(2*f.stroke)
      const resistance=walk.lengthSq()>.001?5.8:2.65
      f.glide.lerp(walk.clone().multiplyScalar(pace*pull),1-Math.exp(-dt*resistance))
      f.p.addScaledVector(walk,dt*pace*(1-f.swim)).addScaledVector(f.glide,dt*f.swim)
      if(f.water>0&&f.water!==poolLevel)driftRiver(f.p,bank(oldX/6.5,oldZ/6.5),dt*f.swim,time)
    }else f.p.addScaledVector(walk,dt*pace)
    f.p.addScaledVector(f.v,dt)
    if(f.landing&&(f.heldBy||f.fall>0)){
      const follow=1-Math.exp(-dt*22)
      f.p.x+=(f.landing.x-f.p.x)*follow;f.p.z+=(f.landing.z-f.p.z)*follow
    }
    // Carry momentum until the back touches down, then brake on the ground.
    const drag=f.fall>1.59?6.4:f.fall>0?21:f.evade>0?3:f.stun>0?8:12
    f.v.multiplyScalar(Math.exp(-dt*drag))
    for(const b of alive)if(b!==f&&Math.abs(b.p.y-f.p.y)<1.9){
      const diff=f.p.clone().sub(b.p);diff.y=0
      if(f.heldBy||b.heldBy)continue
      // Give the chamber space before extension. Use planar separation
      // so the two bodies cannot overlap on opposite sides of a slope.
      const range=diff.length()
      const swing=a=>{
        if(a?.kind!=='k')return 0
        const u=a.age/a.duration
        return T.MathUtils.smoothstep(u,0,.36)*(1-T.MathUtils.smoothstep(u,.65,.95))
      }
      const kick=(f,a)=>swing(a)&&swing(a)*Math.max(0,.94*(f.targets.range(f,a)??1.2)-apart)
      const room=apart+Math.max(kick(f,f.attack),kick(b,b.attack))
      if(range<room){
        if(range<.0001)diff.set(f.id>b.id?1:-1,0,0)
        f.p.addScaledVector(diff.normalize(),(room-range)*(range<apart?.5:1-Math.exp(-dt*16)))
      }
    }
    const below=Math.abs(oldX)<7&&Math.abs(Math.abs(oldZ)-286)<40&&
      f.p.y<spanUnderside(oldX,oldZ,.4)&&channelClear(oldX,oldZ)
    // Someone knocked against a wall gets their back right up to it.
    const berth=.4-.13*(f.splat?clamp((f.splat.at+.66-elapsed)/.16):0)
    for(const b of world.blocks){
      if(b.span&&below)continue
      if(b.deck&&f.p.y>=4.34)continue
      const x=f.p.x-b.x,z=f.p.z-b.z,dx=b.w+berth-Math.abs(x),dz=b.d+berth-Math.abs(z)
      if(b.piles&&(f.swim>0||f.p.y<.35)){
        riverPile(b,f.p,.4,f)
        continue
      }
      if(b.palm&&b.stem?palmContact(b,f.p,berth,wallContact):
        dx>0&&dz>0&&boxContact(x,z,b.w,b.d,berth,wallContact)){
        const {x:nx,z:nz,depth}=wallContact
        const detour=f===me?0:dt*2
        f.p.x+=nx*depth-nz*detour
        f.p.z+=nz*depth+nx*detour
      }
    }
    if(pen.on)pen.keep(f.p,berth-.06)
    ride.obstruction?.(f.p,.4,true,f===me?0:dt*2)
    pineContact(f.p,berth,true)
    world.coastRocks.slide(f.p,oldX,oldZ,terrainLevel)
    if(below&&!channelClear(f.p.x,f.p.z)){
      if(channelClear(f.p.x,oldZ))f.p.z=oldZ
      else if(channelClear(oldX,f.p.z))f.p.x=oldX
      else {f.p.x=oldX;f.p.z=oldZ}
    }
    // Guide fighters up the inland ramp as the diagonal cage wall
    // sweeps the corridor. Keep the normal edge damage while inside.
    if(passage(f.p.x,f.p.z)){
      const limit=(radius-.38)*Math.SQRT2-f.p.x
      if(f.p.z>limit){
        f.p.z=Math.max(113.48,limit)
        f.hp-=dt*5
      }
    }
    const lastFloor=f.swim?height(oldX,oldZ):f.p.y
    const crater=Math.hypot(oldX-130,oldZ+221)
    if(crater<92){
      tunnelContact(f.p,.4,wallContact,true)
      const clear=(x,z)=>!molten(x,z)&&
        Math.abs(height(x,z)-lastFloor)<.008+Math.hypot(x-oldX,z-oldZ)*1.09
      followBank(f.p,oldX,oldZ,clear)
    }
    if(Math.abs(oldX)<940&&Math.abs(oldZ-summitZ)<950){
      const clear=(x,z)=>!inLake(x,z)&&!inRampFlow(x,z,.4)&&
        Math.abs(height(x,z)-lastFloor)<.045+Math.hypot(x-oldX,z-oldZ)*1.08
      followBank(f.p,oldX,oldZ,clear)
    }
    const r=Math.hypot(f.p.x,f.p.z)
    const onPier=pier(f.p.x,f.p.z)
    if(!onPier&&r>coast){f.p.x*=coast/r;f.p.z*=coast/r}
    for(const n of normals){
      let push=f.p.dot(n)-radius+.38
      if(push>0){
        if(Math.abs(f.p.x)<33&&Math.abs(f.p.z-summitZ)<240){
          f.p.x=T.MathUtils.lerp(f.p.x,0,Math.min(1,dt*6))
          f.p.z+=dt*3.4
        }else if(crater<66&&Math.abs(f.p.x-130)<9){
          f.p.x=T.MathUtils.lerp(f.p.x,130,Math.min(1,dt*5))
          f.p.z+=dt*3
        }else f.p.addScaledVector(n,-push)
        f.hp-=dt*15
      }
    }
    if(!exploring&&elapsed>zone.warn+zone.close+23)f.hp-=dt*5
    const deck=gallery(f.p.x,f.p.z)
    if(deck!==null&&deck-f.p.y>.43){
      if(gallery(oldX,f.p.z)==null)f.p.x=oldX
      else if(gallery(f.p.x,oldZ)==null)f.p.z=oldZ
      else {f.p.x=oldX;f.p.z=oldZ}
    }
    // Keep swimmers on the riverbed beneath the timber decks. Follow
    // the bed back up to the approaches if they turn along the span.
    if(bout)stands.contain(f.p,f.v)
    const underDeck=riverUnderpass(f.p.x,f.p.z)&&
      (f.swim>0||riverUnderpass(oldX,oldZ)&&f.p.y<height(oldX,oldZ)-.3)
    const bed=underDeck?earth(f.p.x,f.p.z):
      below&&spanHeight(f.p.x,f.p.z)!==null?groundBelowSpan(f.p.x,f.p.z):height(f.p.x,f.p.z)
    const water=waterLevel(f.p.x,f.p.z)
    const depth=passage(f.p.x,f.p.z)||molten(f.p.x,f.p.z)||inLake(f.p.x,f.p.z)?0:water-bed
    const swim=T.MathUtils.smoothstep(depth,.74,1.22)
    if(!f.swim&&swim>0){
      f.glide.copy(walk).multiplyScalar(Math.min(2.6,pace))
      if(f===me)message('Swimming • Move to stroke, release to glide')
    }
    f.swim=swim
    f.water=water
    // Keep buoyancy separate from the depth test and river current.
    f.surfaceY=water
    if(swim&&water===0){
      const {x,z}=f.p,swell=world.sea.swellHeight
      f.surfaceY=swell(x,z,time)
      // Average over the length of a floating torso. Filter in world
      // space so turning across the swell doesn't turn the wave with us.
      const dx=(swell(x+.71,z,time)-swell(x-.71,z,time))/1.42
      const dz=(swell(x,z+.71,time)-swell(x,z-.71,time))/1.42
      const follow=1-Math.exp(-dt*12)
      f.waveSlope.x+=(dx-f.waveSlope.x)*follow
      f.waveSlope.z+=(dz-f.waveSlope.z)*follow
    }else f.waveSlope.set(0,0,0)
    f.p.y=swim>0?Math.max(bed,water-1.22):bed
    // Advance a stride only by the portion that survived collision.
    // Impacts, separation and the moving fence cannot cause footsteps.
    const inputSpeed=walk.length()
    const travel=Math.min(Math.hypot(f.p.x-strideX,f.p.z-strideZ),Math.hypot(f.p.x-oldX,f.p.z-oldZ))
    const speed=f.block?2:5
    const moved=Math.min(inputSpeed,travel/(speed*Math.max(dt,.00001)))
    f.moving=moved<.045?0:Math.abs(moved-1)<.001?1:moved
    f.paddle=T.MathUtils.lerp(f.paddle,swim?Math.min(1,inputSpeed,f.glide.length()/2):0,1-Math.exp(-dt*5))
    if(swim){
      f.stroke+=dt*(2.45+3.1*f.paddle)+travel*.48
      // Measure motion after sliding past posts and banks. Let the bow
      // follow the remaining glide through a turn or an input release.
      if(dt>0){
        const dx=f.p.x-strideX,dz=f.p.z-strideZ
        const rate=Math.min(travel/dt,f.glide.length(),3.6)/Math.max(.00001,Math.hypot(dx,dz))
        const follow=1-Math.exp(-dt*12)
        f.wakeVelocity.x+=(dx*rate-f.wakeVelocity.x)*follow
        f.wakeVelocity.z+=(dz*rate-f.wakeVelocity.z)*follow
      }
      const flow=T.MathUtils.smoothstep(f.wakeVelocity.length(),.08,2.25)
      // The underwater arm accelerates at mid-pull, between hand entries.
      f.wakePower=swim*flow*(.82-.18*f.paddle*cos(2*f.stroke))
    }else{
      f.wakeVelocity.setScalar(0)
      f.wakePower=0
    }
    const previousClock=f.clock
    f.clock+=dt*f.moving*(f.block||f.shortStep?speed*PI/.265:10)
    const stride=Math.max(0,Math.floor((f.clock-.67)/PI)+1)
    const along=f.p.z-summitZ
    if(along>36&&along<185&&Math.abs(f.p.x)>5.27&&Math.abs(f.p.x)<=6&&
       Math.abs(f.p.y-121.03)<.05&&me.p.distanceToSquared(f.p)<400){
      const outward=Math.sign(f.p.x)*f.v.x
      const step=Math.floor((previousClock-.67)/PI)+1
      if(outward>1.3||stride>Math.max(0,step))scree.scatter(f.p,outward)
    }
  }
  if(alive.some(f=>f.hp<=0))eliminations()
  else if(roll){if(roll.tick(dt,panel,announce))roll=null}
  else if(bout?.tick(dt,panel,announce))timeUp()
}

// A counter cancels damage immediately. Let the elbow fold before the
// shoulder swings back with the chest, keeping the glove on its hinge.
function retractPunch(f){
  if(!(f.stun>0)||f.down!=null||f.heldBy||f.fall>0||f.attack)return
  const punch=f.footing?.punch
  const age=elapsed-f.footing?.at
  if(!punch||!(age<.128))return
  const [upper,elbow,wrist]=f.targets.arms[punch.index]
  const local=upper.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(punch.upper)
  upper.quaternion.slerp(local,1-T.MathUtils.smoothstep(age,.009,.128))
  elbow.quaternion.slerp(punch.elbow,1-T.MathUtils.smoothstep(age,0,.089))
  wrist.quaternion.slerp(punch.wrist,1-T.MathUtils.smoothstep(age,.006,.105))
  upper.updateWorldMatrix(false,true)
}
// Preserve the actual contact pose for a frame. A hit applies velocity,
// stun and reaction only after both skeletons have finished alignment.
const contactStart=a=>strikeAt(a)-(a.kind==='k'?.03:.02)
const contactEnd=a=>strikeAt(a)+(a.kind==='k'?.05:.055)
// The second half of a double kick is a fresh blow from the same leg,
// up to the head this time.
function rechamber(f){
  const a=f.attack
  if(!a?.done||a.second||!twice(a)||a.age/a.duration<.565||f.open>elapsed)return
  Object.assign(a,{second:true,rib:false,done:false,landed:false,guarded:false,mark:null,contact:null,
    contactVelocity:null,sampleTip:null,sampleAge:undefined,approachTip:null,blockSurface:null,blockedAt:null,strikeHit:null})
}
function impactFrame(){
  clash.contact()
  for(const f of alive){
    rechamber(f)
    const a=f.attack
    if(!a||a.kind==='f'||a.done||f.hp<=0)continue
    const kick=a.kind==='k',u=a.age/a.duration
    if(u<.23)continue
    if(u>contactEnd(a)+1e-6){a.done=true;continue}
    const b=a.target
    const joint=kick?f.targets.legs[limb(a)][kneeing(a)?1:2]:f.targets.arms[a.cross?1:0][2]
    const tip=joint.getWorldPosition(new V())
    const sampleDt=a.age-a.sampleAge
    if(sampleDt>.001&&sampleDt<.14){
      const velocity=tip.clone().sub(a.sampleTip).multiplyScalar(1/sampleDt).clampLength(0,kick?18:13)
      if(a.contactVelocity)a.contactVelocity.lerp(velocity,1-Math.exp(-sampleDt/.046))
      else a.contactVelocity=velocity
    }else if(sampleDt>=.14)a.contactVelocity=null
    if(!a.sampleTip||sampleDt>.001){
      a.sampleTip=tip
      a.sampleAge=a.age
    }
    // Sample the aligned motion before contact. Keep enough history
    // for a direction even when a frame ends exactly at extension.
    if(u+1e-7<contactStart(a)){
      if(mix&&!muted&&f.p.distanceToSquared(me.p)<36){
        const gain=f===me?1:1-T.MathUtils.smoothstep(tip.distanceTo(me.p),1.6,5)
        const speed=a.contactVelocity?.length()??null
        const remaining=(contactStart(a)-u)*a.duration
        if(gain>.025)mix.swing(a,soundPan(tip),gain,speed,remaining,f.id)
      }
      if(!a.approachTip||a.age-a.approachAge>.036){
        a.approachTip=tip
        a.approachAge=a.age
      }
      continue
    }
    if(a.shadow){a.done=true;continue}
    if(a.clash)continue
    const body=aimsLow(a)
    const mark=body?b.targets.chest:b.targets.head
    let gap=tip.distanceTo(mark.getWorldPosition(new V()))
    // Any part of a body in the air will do.
    if(a.air)gap=Math.min(gap,tip.distanceTo(b.targets.chest.getWorldPosition(new V())),tip.distanceTo(b.landing??b.p))
    let blocked=false,contact=null
    // Once the first of a flurry is in, the rest follow.
    a.sure=(a.rush||a.ender||a.won)&&b.stun>0
    if(b.block&&b.en>7&&!a.sure){
      // A body hit caught by a tucked elbow also needs an arm to
      // absorb the blow. Preserve the existing reach and damage rules.
      const pad=!kick&&!a.hook?gloveSurface(b.targets,f.targets.knuckles[a.cross?1:0]):null
      const guard=kick&&!kneeing(a)?bootGuard(b.targets.arms,joint,tip):
        pad&&pad.gap<=0?pad:guardSurface(b.targets.arms,tip)
      a.guardArm=guard.arm
      blocked=guard.gap<=0
      if(blocked){
        contact=guard.point
        a.blockSurface=guard
        if(kick&&!kneeing(a)){
          const knee=f.targets.legs[limb(a)][1].getWorldPosition(new V())
          a.caughtShin=tip.clone().sub(knee).normalize()
          a.caughtBoot=joint.getWorldQuaternion(new T.Quaternion())
        }
      }
    }
    if(blocked||gap<=(a.air?.75:a.sure?.8:kick?body?.405:.34:body?.365:.302))resolve(f,a,tip,contact)
    if(blocked&&a.guarded)a.contact=tip.clone()
    a.done=!!a.landed||u>=contactEnd(a)-1e-6||b.evade>0
    a.checkFinish=!a.done&&b.p.distanceTo(f.p)<=a.reach+.06
  }
  if(thrown.length)bowl()
  if(alive.some(f=>f.hp<=0))eliminations()
}

// Time is up: whoever has more health takes the round. A tie plays on
// until the next clean hit.
function timeUp(){
  if(online.active&&!online.judge)return
  const other=alive.find(f=>f!==me)
  if(!other||Math.ceil(me.hp)===Math.ceil(other.hp))return
  endFight(me.hp>other.hp?me:other,me.hp>other.hp?other:me,'Time')
}
let lastBlow=null
const film=tape(),inside=xray()
function endFight(winner,loser,call){
  // The knockout shot picks up from the picture on screen.
  if(ringView){
    cam.position.copy(profile.p);cam.lookAt(profile.aim)
    chase=null
    shotZoom(1)
  }
  finish={age:0,clock:0,snap:0,loser,winner,zoom:cam.zoom,rotation:cam.quaternion.clone(),cast:[winner,loser],timeout:call==='Time'}
  if(bout)bout.last=bout.wins[winner===me?0:1]===1
  if(call==='K.O.'&&!reducedCamera.matches&&lastBlow?.b===loser&&lastBlow.f===winner&&time-lastBlow.time<(loser.remote?1:.1)){
    if(!loser.remote)finish.blow=lastBlow.point
    finish.wound={...lastBlow}
    film.confirm()
  }
  if(bout&&online.judge)online.rule(bout.round,winner,call==='Time')
  state='finish';portal.gate.visible=false
  $('hud').hidden=true;$('hurt').style.boxShadow=''
  if(call!=='K.O.')panel.finish(winner===me,call)
  if(call==='Time')announce('time')
  else mix?.knockout()
  excite(1)
  // Not a scratch on the winner.
  finish.flawless=!!bout&&call!=='Time'&&winner===me&&me.hp>=100
  for(const f of roster){f.bar.visible=false;f.block=false}
  input.clear();me.link=null;drag=null
  if(!loser||!winner||matchMedia('(prefers-reduced-motion: reduce)').matches)showResult()
}
// Every knockout in a battle royale pays: some health back, a full tank and
// half a special, so the best way to stay alive is to find the next one.
const streakCalls=['K.O.','Double K.O.','Triple K.O.','Rampage']
function scored(b){
  ko++
  if(bout)return
  me.spree=elapsed<me.spreeEnd?me.spree+1:0
  me.spreeEnd=elapsed+20
  me.hp=Math.min(100,me.hp+35);me.en=100;me.hype=Math.min(100,me.hype+50)
  panel.say(streakCalls[Math.min(me.spree,streakCalls.length-1)],'go',1200)
  message('+35 health')
  savour(b)
}
// In a crowd a body in flight takes down whoever it runs into. Whoever threw
// it owns the hit, and those they knock over can take others with them.
const thrown=[],bulk=new V()
function bowl(){
  for(let i=thrown.length-1;i>=0;i--){
    const t=thrown[i],age=elapsed-t.at
    if(age>.95||t.by.hp<=0){thrown.splice(i,1);continue}
    if(age<.12||t.by.remote)continue
    t.b.targets.chest.getWorldPosition(bulk)
    const c=alive.find(c=>c!==t.b&&c!==t.by&&c.fall<=0&&c.evade<=0&&!c.heldBy&&c.swim<=0&&
      Math.hypot(c.p.x-bulk.x,c.p.z-bulk.z)<.85&&bulk.y-c.p.y<1.7&&bulk.y>c.p.y-.2&&c.p.distanceTo(t.by.p)<6)
    if(!c)continue
    thrown.splice(i,1)
    t.b.targets.air.slow(.4)
    const told={guard:false,parry:false,counter:false,drop:true,air:false,bowled:t.count+1,k:'j',damage:7}
    online.emit('h',{f:t.by.id,t:c.id,guard:false,parry:false,counter:false,damage:7,k:'j',drop:true,u:0,b:told.bowled})
    strike(t.by,c,told)
  }
}
// A hit decided elsewhere: by the other player, or by a body in the way.
function strike(f,b,told){
  const live=!told.bowled&&f.attack?.target===b&&f.attack.kind===told.k?f.attack:null
  const a=live??{kind:told.k,age:0,duration:.4,target:b,reach:9,bowled:told.bowled}
  const joint=a.kind==='k'?f.targets.legs[limb(a)][kneeing(a)?1:2]:f.targets.arms[a.cross?1:0][2]
  const tip=joint.getWorldPosition(new V())
  if(a.bowled)b.targets.chest.getWorldPosition(tip)
  a.done=true
  resolve(f,a,tip,told.guard?tip.clone():null,told)
  if(b.hp<=0)eliminations()
}
function eliminations(){
  const beaten=alive.filter(f=>f.hp<=0)
  for(const f of beaten){
    f.down=0;f.attack=null;f.bar.visible=false
  }
  alive=alive.filter(f=>f.hp>0)
  if(online.active&&alive.length>1){
    if(me.hp<=0)watch(1)
    return
  }
  if(me.hp<=0||alive.length===1){
    if(ride.active)dismount()
    // Several can drop at once: follow the one the last blow sent flying.
    const loser=me.hp>0?beaten.find(f=>f===lastBlow?.b)??beaten[0]??roster.find(f=>f.down===0):me
    const winner=me.hp>0?me:nearest(me)
    endFight(winner,loser,'K.O.')
  }
}

function nextRound(){
  const hype=alive.concat(finish.loser).map(f=>[f,f.hype])
  reset()
  // The special meter carries over.
  for(const [f,value] of hype)f.hype=value
  bout.open()
  if(online.active)online.set(bout.round)
  state='fight'
  $('hud').hidden=false
  flash()
}
function showResult(){
  if(finish)finish.replay=null
  $('replay').hidden=true
  if(bout){
    const {winner,loser}=finish??{}
    if(!online.active)climb.spend(elapsed)
    const ruling=online.active?online.ruling(bout.round):null
    bout.award(ruling?ruling===me:me.hp>0&&loser!==me)
    panel.wins(bout.wins)
    if(!bout.over&&winner&&loser&&!online.deserted){nextRound();return}
    if(online.active){endDuel();return}
    const [mine,theirs]=bout.wins,best=(mine>theirs?me:winner??roster[drop.rival??(selection+1)%portraits.length]).id,name=portraits[best]
    const won=mine>theirs,score=Math.max(mine,theirs)+' rounds to '+Math.min(mine,theirs)
    const top=climb.on&&climb.settle(won)
    if(top){champion(top);return}
    state='over'
    crownOn(winner)
    if(climb.on){
      cover(winTitle(name),score+'  /  '+(won?'Next: '+portraits[climb.rival]+', '+stages[climb.stage][0]:
        'Fight '+(climb.step+1)+' of '+climb.total),won?'NEXT FIGHT':'TRY AGAIN',styles[best].ink)
      onward=won?nextRival:null
    }else cover(winTitle(name),score,'FIGHT AGAIN',styles[best].ink)
    note(won?430:170)
    announce(won?'you_win':'you_lose')
    return
  }
  state='over'
  if(online.active){online.finished(alive[0]??null,Math.floor(elapsed),ko);return}
  const won=me.hp>0
  crownOn(won?me:finish?.winner)
  cover(won?'Last Chad<br><b>Standing</b>':'Knocked<br><b>out</b>',(won?'Victory':'Place #'+(alive.length+1))+'  /  '+ko+(ko===1?' KO':' KOs')+'  /  '+Math.floor(elapsed)+' seconds','FIGHT AGAIN',won?styles[me.id].ink:'')
  note(won?430:170)
}

// A long name takes two lines, so it stays clear of the winner.
function winTitle(name){return (name.length>9?name.replace(' ','<br>'):name)+'<br><b>wins</b>'}

function endDuel(){
  const other=roster.find(f=>f!==me&&f.root.visible)
  state='over'
  online.decided(online.deserted?online.present(me)?me:other:bout.wins[0]>bout.wins[1]?me:other,bout.wins)
}
// Winners alternate between two recorded celebrations.
const joys=['Triumph','Victory']
function rejoice(f){
  f.cheer=0
  f.joy=joys[f.joy?1-joys.indexOf(f.joy):(f.id+(bout?.round??ko))%2]
}
// Once it's all over, cut to the winner and circle them. Turn them to a
// side with room for the camera, sun on their face and nobody lying in front.
function crownOn(f,placed=false){
  if(!f)return
  hero=f;crown=0
  flourish(f)
  rejoice(f)
  for(const other of alive){
    other.attack=other.wind=null
    other.stun=other.fall=other.moving=0
    other.block=false
  }
  if(placed)return
  const facing=f.root.rotation.y
  let best=facing,most=-9
  for(let i=0;i<16;i++){
    const turn=facing+(i%2?1:-1)*Math.ceil(i/2)*PI/8,x=sin(turn),z=cos(turn)
    f.root.rotation.y=turn
    let score=Math.min(...[-1,0,1].map(side=>heroCamera(0,side)))-.6*(.76*x+.65*z)
    for(const b of roster){
      const dx=b.p.x-f.p.x,dz=b.p.z-f.p.z,gap=Math.hypot(dx,dz)
      if(b!==f&&b.root.visible&&gap<5&&dx*x+dz*z>-.2*gap)score-=1
    }
    if(score>most+.1){most=score;best=turn}
  }
  f.root.rotation.y=best
}
function heroCamera(age,side){
  const tall=cam.aspect<1,{x,y,z}=hero.p,from=new V(x,y+1.2,z)
  menuCamera(tall?3.7:2.55,side*.75-.4,y+.8+.3*Math.min(1,age/6),tall?0:-.62,y+(tall?.98:1.16),[x,z,hero.root.rotation.y+.12])
  const way=cam.position.clone().sub(from),reach=way.length(),spot=new V()
  way.divideScalar(reach)
  let far=.9
  for(;far<reach;far+=.2){
    spot.copy(from).addScaledVector(way,far+.2)
    if(spot.y<height(spot.x,spot.z)+.3||!free(spot,.22,true,true))break
  }
  if(far<reach)cam.position.copy(from).addScaledVector(way,far)
  return Math.min(far,reach)
}
function nextRival(){
  toMenu()
  menu.climb()
}
// All seven are beaten: the crowd closes in round the last one standing.
function champion({falls,time}){
  const seconds=String(Math.floor(time%60)).padStart(2,'0')
  drop=bout=null
  reset();select(0);menu.open(false)
  openRing(podium[0],podium[1])
  state='over'
  crownOn(me,true)
  $('hud').hidden=true
  cover('Last Chad<br><b>Standing</b>',portraits[me.id]+' beat '+climb.total+' rivals  /  '+
    (falls?falls+(falls>1?' losses':' loss'):'Unbeaten')+'  /  '+Math.floor(time/60)+':'+seconds,'CLIMB AGAIN',styles[me.id].ink)
  $('leave').textContent='MAIN MENU'
  onward=()=>{climb.start(me.id);nextRival()}
  flash()
  announce('you_win')
  excite(1)
}
function flash(){
  $('cut').classList.remove('on')
  void $('cut').offsetWidth
  $('cut').classList.add('on')
}

// Finish the attack and let the camera rise over the actual knockout.
// The clock, remaining opponents and the shrinking fence stay stopped.
function finishPose(dt){
  const {winner,loser}=finish
  finish.age+=dt
  // Hang on the blow that ended it, let the body go in slow motion, then
  // come back to speed as it lands.
  const age=finish.age,frozen=finish.timeout?0:1-(finish.blow?T.MathUtils.smoothstep(age,koCut-.02,koCut+.1):T.MathUtils.smoothstep(age,.3,.46))
  const tempo=T.MathUtils.smoothstep(age,.95,1.6)
  if(finish.flawless&&age>.95){finish.flawless=false;announce('flawless_victory')}
  const step=dt*(.3+.7*tempo)*(1-.93*frozen)
  finish.clock+=step
  // The body starts to give way under the blow while everything else hangs.
  if(finish.blow&&age<koCut)finish.snap+=dt*.5*T.MathUtils.smoothstep(age,.18,.36)
  const punched=finish.timeout||reducedCamera.matches?0:.3*T.MathUtils.smoothstep(age,-.03,.07)*(1-T.MathUtils.smoothstep(age,.34,.72))
  finish.lean=.085*punched/.3
  shotZoom(T.MathUtils.lerp(finish.zoom,1,T.MathUtils.smoothstep(age,0,.42))+punched)
  if(!finish.stamped&&age>.36&&!finish.timeout){finish.stamped=true;panel.finish(winner===me,'K.O.',styles[winner.id].ink)}
  if(winner.attack){
    winner.attack.age+=step
    if(winner.attack.age>=winner.attack.duration)winner.attack=null
  }
  winner.block=false;winner.stun=0;winner.heldBy=null
  // Let the last blow finish, then the arms go up.
  if(!winner.attack&&age>1.25){
    if(winner.cheer==null)rejoice(winner)
    winner.cheer+=step
  }
  winner.pose(elapsed+finish.clock,0,cam)
  // Nobody fell if the clock ran out.
  if(finish.timeout)loser.pose(elapsed+finish.clock,0,cam)
  finish.pair??=winner.p.distanceToSquared(loser.p)<25
  return step
}

// Fit the final overhead frame in the plane of the ground, including
// the extended arm and boots of the fallen fighter. The nearer head
// needs more room than a point at the same horizontal distance below.
function landingFrame(centre,side,cam){
  const {winner,pair}=finish
  const across=new V(side.z,0,-side.x)
  const joint=new V()
  let left=Infinity,right=-Infinity,near=-Infinity,far=Infinity
  const points=finish.points??=[]
  let count=0
  const base=centre.y
  function include(bone,radius){
    bone.getWorldPosition(joint).sub(centre)
    const x=joint.dot(across),z=joint.dot(side)
    left=Math.min(left,x-radius);right=Math.max(right,x+radius)
    far=Math.min(far,z-radius);near=Math.max(near,z+radius)
    const point=points[count++]??=new T.Vector4()
    point.set(x,joint.y,z,radius)
  }
  for(const actor of finish.cast){
    if(actor===winner&&!pair)continue
    const {head,chest,arms,legs}=actor.targets
    include(head,.23)
    include(chest,.32)
    for(const arm of arms){include(arm[1],.13);include(arm[2],.22)}
    for(const leg of legs){include(leg[1],.15);include(leg[2],.29)}
  }
  const midX=(left+right)*.5,midZ=(far+near)*.5
  const aperture=Math.tan(cam.fov*PI/360)*.83
  let height=0
  for(const {x,z,y,w:radius} of points){
    const half=Math.max((Math.abs(x-midX)+radius)/cam.aspect,Math.abs(z-midZ)+radius)
    height=Math.max(height,y+half/aperture)
  }
  const target=centre.clone().addScaledVector(across,midX).addScaledVector(side,midZ)
  return {target,altitude:base+height}
}

// With others still fighting, stay on a knockout just long enough to see
// them fly, then settle back behind the player. Moving on ends it early.
function savour(b){
  if(duel>.25&&!ride.active&&!reducedCamera.matches)aftermath={b,age:0,out:0,eye:cam.position.clone(),aim:null}
}
function savourShot(dt){
  const a=aftermath,next=nearest(me)
  a.age+=dt
  if(a.age>1.05||a.age>.35&&(me.moving>.2||me.attack&&!me.attack.done)||drag||next&&next.p.distanceTo(me.p)<3.4)a.out+=dt
  const hold=1-T.MathUtils.smoothstep(a.out,0,.5)
  if(!hold||me.hp<=0||ride.active||!a.b.root.visible){aftermath=null;return}
  const [mine,body]=[me,a.b].map(f=>f.targets.chest.getWorldPosition(new V()))
  const middle=mine.clone().lerp(body,.5)
  a.way??=a.eye.clone().sub(middle).setY(0).normalize()
  // Drift round to the side as the gap opens, so both stay in the shot.
  const line=body.clone().sub(mine).setY(0),gap=line.length()
  const side=new V(-line.z,0,line.x)
  if(side.dot(a.way)<0)side.negate()
  a.way.addScaledVector(side,3.4*dt).normalize()
  middle.addScaledVector(line,.13)
  a.aim=a.aim?.lerp(middle,1-Math.exp(-9*dt))??middle.clone()
  const span=Math.max((gap+2.7)/cam.aspect,Math.abs(body.y-mine.y)+1.95)/2/Math.tan(cam.fov*PI/360)
  const to=new V()
  for(let far=.6;far<span;far+=.2){
    const spot=a.aim.clone().addScaledVector(a.way,far)
    spot.y=Math.max(spot.y+.05*far,height(spot.x,spot.z)+.4)
    if(!free(spot,.22,true,true))break
    to.copy(spot)
  }
  if(!to.lengthSq()){aftermath=null;return}
  a.eye.lerp(to,1-Math.exp(-11*dt))
  const home=cam.position.clone(),view=cam.quaternion.clone()
  cam.position.copy(a.eye)
  cam.lookAt(a.aim)
  rattle(dt,a.aim)
  cam.position.lerp(home,1-hold)
  cam.quaternion.slerp(view,1-hold)
}
// A short punch toward the hit with a shake on top, on the real clock so
// it plays through the hit stop.
function rattle(frame,aim){
  jolt*=Math.exp(-7.5*frame)
  if(jolt<.01||reducedCamera.matches)return
  const amount=jolt*jolt,t=time*61
  cam.position.lerp(aim,.075*amount)
  cam.rotateZ(.02*amount*sin(t*1.13+1.7))
  cam.rotateX(.0085*amount*sin(t*1.41))
  cam.rotateY(.0085*amount*sin(t*.97+.6))
}
// A blink of the attacker's face as their signature move starts, from in
// front and on the fight camera's side, so left stays left. The rival would
// stand in the way, so they sit out these few frames.
function faceShot(){
  const {f,at}=closeup,age=time-at,rival=f.wind?.target
  if(age>.34||age<0||!rival||swinging(rival)){closeup=null;f.glare=false;return}
  const chest=f.targets.chest.getWorldPosition(new V()),head=f.targets.head.getWorldPosition(new V())
  const ahead=rival.p.clone().sub(f.p).setY(0).normalize(),across=new V(ahead.z,0,-ahead.x)
  if(across.dot(profile.p.clone().sub(chest))<0)across.negate()
  closeup.rival=rival
  // In on the eyes, from just below, closer all the time.
  const near=.92-.62*age,look=chest.clone().lerp(head,.8).addScaledVector(ahead,.08)
  cam.position.copy(look).addScaledVector(ahead,.86*near).addScaledVector(across,.62*near)
  cam.position.y=Math.max(look.y-.22,height(cam.position.x,cam.position.z)+.3)
  cam.lookAt(look)
  cam.rotateZ((.1+.12*age)*Math.sign(ahead.x*cam.matrixWorld.elements[0]+ahead.z*cam.matrixWorld.elements[2]||1))
}

// Film a one on one from the side. The chase camera keeps its own place
// underneath, so everything that reads it carries on as before.
let chase=null
function ringShot(dt,sinceHit,frame){
  const [one,two]=ringView??alive
  if(!two)return
  if(!ringView){
    ringView=one===me?[one,two]:[two,one]
    profile.reset()
  }
  if(state==='fight')chase={p:cam.position.clone(),q:cam.quaternion.clone()}
  const [mine,theirs]=ringView,still=reducedCamera.matches
  // Move in for a signature move and nudge the frame with every blow.
  // An upright phone has no width to spare for two outstretched arms.
  const drama=still?0:clash.live?cam.aspect<.8?.15:.7:mine.wind||theirs.wind||mine.attack?.rush||theirs.attack?.rush?1:mine.attack?.special||theirs.attack?.special?.55:.62*heat
  // Get down in front of a signature move, and cut back wide as it lands.
  const signing=f=>f.wind&&!f.wind.move.dash?1:f.rush?1-.6*f.rush.step/f.rush.from.move.rush.length:f.attack?.special&&!f.attack.landed&&!f.attack.done?.4:0
  const swoop=still||clash.live?0:signing(mine)||-signing(theirs)
  const aim=profile.update(mine,theirs,cam,dt,{drama,swoop,free:!!drag||elapsed<manualUntil,cut:!!bout?.held&&bout.intro<.4})
  // Let the scenery fall away from the pair until it lands or misses.
  const charged=drama&&[mine,theirs].some(f=>f.wind||f.attack?.rush&&!f.attack.shadow||f.attack?.special&&!f.attack.done)
  const glow=spotlight.value
  glow.set((mine.p.x+theirs.p.x)/2,(mine.p.z+theirs.p.z)/2,charged?Math.min(.68,glow.z+9*frame):glow.z)
  if(sinceHit<.28&&!still){
    const kickback=sinceHit<.11?sin(PI*sinceHit/.11):-.23*sin(PI*(sinceHit-.11)/.17)
    aim.addScaledVector(impactAxis,1.5*kickback*profile.focus)
  }
  cam.lookAt(aim)
  heat=Math.max(0,heat-.32*frame)
  rattle(frame,aim)
  if(closeup)faceShot()
}
// Somewhere to film the pair from: level ground with nothing in the way on at
// least one side of them.
function roomy(a,b){
  const middle=a.p.clone().lerp(b.p,.5),line=b.p.clone().sub(a.p).setY(0).normalize(),spot=new V()
  return [1,-1].some(way=>{
    for(let s=.8;s<4;s+=.4){
      spot.set(middle.x+way*s*line.z,middle.y+1,middle.z-way*s*line.x)
      if(height(spot.x,spot.z)>middle.y+.6||!free(spot,.2,false,true))return false
    }
    return true
  })
}
// Close in on the last rival in a battle royale and it turns into a one on
// one: the view from the side, flurries and all. Run for it and it's over.
function lastTwo(){
  // The blow that ends it falls in the same frame. Stay for it.
  if(paired&&state!=='fight')return true
  const rival=alive.length===2&&me.hp>0&&!watching&&!ride.active&&!aftermath&&!drop?.route&&nearest(me)
  const on=!!rival&&!(me.swim>0)&&!(rival.swim>0)&&Math.abs(rival.p.y-me.p.y)<1.2&&
    rival.p.distanceTo(me.p)<(paired?7.5:4.2)&&(paired||roomy(me,rival))
  if(on===paired)return on
  paired=on
  $('hud').classList.toggle('duel',on)
  if(!on){
    ringView=chase=null;heat=spotlight.value.z=0
    if(rival)yaw=PI-Math.atan2(rival.p.x-me.p.x,rival.p.z-me.p.z)
  }else if(!called){
    called=true
    panel.say('Last two','plain',1300)
    announce('final_round')
    excite(1)
  }
  return on
}
// Open a round from the side with both fighters in frame, a little lower
// and closer than the fight itself. Start from the end with a clear view.
const introSpot=new V()
let introWay=0,introLast=1
// Only what stands right by a fighter hides them. The rest is cut away.
function sees(from,to){
  const far=from.distanceTo(to)
  for(let s=.5;s<1.7;s+=.3)if(!free(introSpot.lerpVectors(to,from,s/far),.14,false,true))return false
  return true
}
// Meet each fighter from just off their nose, a little below the eyes,
// with room for the name beside them. The first stands on the left.
let closeUp=0,portraitSide=null
function portraitShot(f,u){
  const first=f===me,tall=cam.aspect<1
  // A foot reaches further toward the lens than a fist.
  const room=kicked(styles[f.id].warm.at(-1))?.55:0
  const line=new V(sin(f.root.rotation.y),0,cos(f.root.rotation.y))
  const spot=way=>{
    const angle=.46-.12*u,far=(tall?2.1:1.66)+room-.2*u
    const to=f.p.clone().addScaledVector(line,cos(angle)*far)
    to.x+=way*line.z*sin(angle)*far;to.z-=way*line.x*sin(angle)*far
    to.y=Math.max(f.p.y+1.3+.1*u,height(to.x,to.z)+.4)
    return to
  }
  const chest=f.targets.chest.getWorldPosition(new V())
  if(portraitSide?.f!==f){
    // In a one on one they face each other across the screen. Otherwise the
    // camera goes where the light is.
    const lit=way=>spot(way).sub(f.p).dot(world.sun)
    const natural=roll?lit(1)>lit(-1)?1:-1:(first?-1:1)*profile.side
    portraitSide={f,way:[natural,-natural].find(way=>sees(spot(way),f.p))??natural,at:chest.clone()}
  }
  // Drift with the chest as they show off.
  portraitSide.at.lerp(chest,.08)
  cam.position.copy(spot(portraitSide.way))
  const aim=portraitSide.at.clone().setY(f.p.y+(tall?1.18:1.42))
  const right=aim.clone().sub(cam.position).setY(0).normalize()
  right.set(-right.z,0,right.x)
  if(!tall)aim.addScaledVector(right,first?.38:-.38)
  cam.lookAt(aim)
  // The last strike of the warm up rocks the camera.
  const shake=f.attack?.last&&f.attack.held
  if(shake)cam.rotateZ((first?-1:1)*.05*Math.exp(-9*shake)*cos(38*shake))
  closeUp=cam.position.distanceTo(f.p)
}
// From the player's face, low round the shoulder to the fight behind them.
function sweepShot(u){
  const chest=me.p.clone().setY(me.p.y+1.3),end=cam.position.clone()
  const ahead=end.clone().addScaledVector(cam.getWorldDirection(new V()),end.distanceTo(chest)+.6)
  roll.from??=roll.seen.clone().sub(me.p)
  const from=roll.from,to=end.clone().sub(me.p)
  const a=Math.atan2(from.x,from.z),b=Math.atan2(to.x,to.z),turn=Math.atan2(sin(b-a),cos(b-a))
  const swing=T.MathUtils.smootherstep(u,0,1),angle=a+turn*swing
  const far=T.MathUtils.lerp(Math.hypot(from.x,from.z),Math.hypot(to.x,to.z),swing)+.35*sin(PI*swing)
  const spot=new V(me.p.x+far*sin(angle),0,me.p.z+far*cos(angle))
  spot.y=Math.max(height(spot.x,spot.z)+.4,me.p.y+T.MathUtils.lerp(from.y,to.y,swing)-.5*sin(PI*swing))
  if(!sees(spot,me.p))return
  cam.position.copy(spot)
  cam.lookAt(chest.lerp(ahead,T.MathUtils.smoothstep(swing,.35,1)))
}
function introShot(){
  closeUp=0
  if(reducedCamera.matches||ride.active)return
  if(roll){
    const f=roll.shot
    if(f){portraitShot(f,roll.shotAt);roll.seen=cam.position.clone()}
    else sweepShot(roll.sweep)
    return
  }
  const other=bout?.held&&alive.find(f=>f!==me)
  if(!other)return
  if(bout.shot!=null){portraitShot(bout.shot?other:me,bout.shotAt);return}
  portraitSide=null
  // Upright, the fight camera already holds both.
  if(cam.aspect<1)return
  const line=other.p.clone().sub(me.p).setY(0).normalize()
  const middle=me.p.clone().lerp(other.p,.5),wide=clamp(1.3/cam.aspect,1,1.85)
  const place=(way,u)=>{
    const angle=profile.side*(PI/2+way*(.62-.8*u)),dir=new V(-line.x*cos(angle)-line.z*sin(angle),0,-line.z*cos(angle)+line.x*sin(angle))
    const to=middle.clone().addScaledVector(dir,(3.25-.15*u)*wide)
    to.y=Math.max(height(to.x,to.z)+.5,middle.y+.66+.4*u)
    return to
  }
  const u=bout.intro
  if(u<introLast)introWay=[1,-1].find(way=>[0,.5].every(at=>{
    const from=place(way,at)
    return sees(from,me.p)&&sees(from,other.p)
  }))??0
  introLast=u
  if(!introWay)return
  const to=place(introWay,u),hand=T.MathUtils.smootherstep(u,.5,1)
  // Keep the pair in the middle all the way into the fight camera.
  cam.position.copy(to).lerp(profile.p,hand)
  cam.lookAt(middle.setY(middle.y+1.02).lerp(profile.aim,hand))
}
// Stay low beside the fall, cut down to the ground as the body hits it, then
// cut to the winner. Give way to the roof shot where there is no room.
const slamCut=1
function winnerShot(f,age){
  const head=f.targets.head.getWorldPosition(new V()),wide=clamp(1.15/cam.aspect,1,1.5)
  const front=f.root.rotation.y,side=sin(Math.atan2(finish.eye.x-f.p.x,finish.eye.z-f.p.z)-front)<0?-1:1
  finish.face??={at:head.clone(),way:null}
  finish.face.at.lerp(head,.12)
  const spot=way=>new V(f.p.x+sin(front+way)*(1.26-.13*age)*wide,0,f.p.z+cos(front+way)*(1.26-.13*age)*wide)
  if(finish.face.way==null){
    const way=[.42*side,-.42*side,.1].find(way=>{const at=spot(way);return free(at.setY(f.p.y+1.3),.15)&&height(at.x,at.z)-f.p.y<.6})
    if(way==null)return
    finish.face.way=way
    if(!reducedCamera.matches)fury.show(f,null,null,{flash:0,dim:.7,hold:.34,hue:styles[f.id].hue})
    stands.react(1)
  }
  const to=spot(finish.face.way)
  to.y=Math.max(f.p.y+1.28,height(to.x,to.z)+.4)
  cam.position.copy(to)
  cam.lookAt(finish.face.at.clone().setY(finish.face.at.y-.1))
  cam.rotateZ(-.045*Math.sign(finish.face.way))
  finish.focus=to.distanceTo(head)
}
function heroShot(dt){
  const {winner,loser,age}=finish
  // The body flies on without its own marker, so follow the chest.
  const [up,flown]=[winner,loser].map(f=>f.targets.chest.getWorldPosition(new V()))
  const down=new V(flown.x,loser.p.y,flown.z)
  const line=down.clone().sub(winner.p)
  line.y=0
  const gap=line.length()
  if(gap<.2)return false
  const middle=winner.p.clone().lerp(down,.5),wide=clamp(1.15/cam.aspect,1,1.8)
  if(finish.start==null){
    const from=cam.position.clone().sub(middle)
    finish.start=Math.atan2(from.x,from.z)
    // Choose the shorter way round and end a little off the line.
    const behind=Math.atan2(line.x,line.z)
    const turn=Math.atan2(sin(behind-finish.start),cos(behind-finish.start))
    finish.sweep=turn-Math.sign(turn)*.42
  }
  // Cut on the way down, a moment before the ground, and wait there.
  if(finish.landed==null&&age>.7){
    const drop=flown.y-height(flown.x,flown.z),speed=flown.clone().sub(finish.was??flown).multiplyScalar(1/Math.max(dt,.001))
    if(drop<.45||drop<1.05&&speed.y<-.4||age>3){
      const left=clamp((drop-.25)/Math.max(.6,-speed.y),0,.4)
      finish.landed=age
      finish.site=new V(down.x+speed.x*left,down.y,down.z+speed.z*left)
    }
  }
  finish.was=flown.clone()
  const lying=finish.landed==null?-1:age-finish.landed
  const slam=lying>=0&&lying<slamCut&&slamShot(lying,dt,flown,line,gap)
  const swing=lying<slamCut?0:.94+.06*T.MathUtils.smoothstep(lying,slamCut,slamCut+1.6),near=T.MathUtils.smoothstep(age,0,.55)
  const tangent=Math.tan(cam.fov*PI/360)
  const span=Math.max((Math.hypot(flown.x-up.x,flown.z-up.z)+2.7)/cam.aspect,Math.abs(flown.y-up.y)+2.05)/2/tangent
  const angle=finish.start+finish.sweep*swing
  // A long flight must not leave the winner small in the distance.
  const pivot=middle.clone().lerp(winner.p,swing)
  // Go along with the body rather than hang back to hold them both.
  const along=(1-swing)*T.MathUtils.smoothstep(age,.75,1.5)
  pivot.lerp(down,.6*along)
  // With the loser out of the way, come in close and keep creeping.
  const clear=T.MathUtils.smoothstep(gap,1.9,2.7)
  const close=Math.min(gap+1.12*wide,T.MathUtils.lerp(2.9,1.95-.35*T.MathUtils.smoothstep(age,2.4,4.2),clear)*Math.min(wide,1.45))
  const radius=T.MathUtils.lerp(Math.max(T.MathUtils.lerp(2.9,2.55,near)*wide,T.MathUtils.lerp(span,2.8*wide,along)),close,swing)
  // A tree or a slope in the way: step round it, the spot of the last frame
  // first, before giving the shot up.
  const to=new V(),spot=new V()
  for(const step of [finish.step??0,0,.35,-.35,.7,-.7,1.05,-1.05])for(const far of [1,.82]){
    if(to.lengthSq())break
    spot.set(pivot.x+sin(angle+step)*radius*far,0,pivot.z+cos(angle+step)*radius*far)
    const floor=height(spot.x,spot.z)
    spot.y=Math.max(floor+.34,middle.y+T.MathUtils.lerp(T.MathUtils.lerp(1.15,.72,near),.6,swing))
    if(floor-middle.y>.7||!free(spot,.2))continue
    to.copy(spot)
    finish.step=step
  }
  if(!to.lengthSq()){
    if(!finish.eye)return false
    to.copy(finish.eye)
  }
  // On the way round, pass over whoever lies there and not through them.
  to.y+=.6*swing*(1-T.MathUtils.smoothstep(Math.hypot(to.x-down.x,to.z-down.z),.9,2))
  const aim=winner.p.clone().lerp(down,T.MathUtils.lerp(.55+.3*along,.07,swing))
  aim.y=T.MathUtils.lerp(Math.max((up.y+flown.y)/2-.08,middle.y+.62),aim.y+1.18,swing)
  const settle=age<.05?1:1-Math.exp(-dt*11)
  if(swing&&!finish.turned){finish.turned=true;finish.eye=to.clone();finish.look=aim.clone()}
  finish.eye??=cam.position.clone()
  finish.look??=aim.clone()
  // Stay in close for the blow itself, then open up as the body goes.
  finish.eye.lerp(to,settle*T.MathUtils.smoothstep(age,.12,.8));finish.look.lerp(aim,settle*T.MathUtils.smoothstep(age,-.1,.5))
  if(slam){cam.position.copy(slam.eye);cam.lookAt(slam.look)}
  else{cam.position.copy(finish.eye);cam.lookAt(finish.look)}
  if(age<.24)cam.quaternion.slerp(finish.rotation,1-T.MathUtils.smoothstep(age,0,.24))
  finish.focus=slam?slam.eye.distanceTo(flown):cam.position.distanceTo(winner.p.clone().lerp(loser.p,.5*(1-swing)))
  // The fight is over: one more cut, right up to the winner.
  const last=!bout||bout.last
  if(last&&lying>slamCut+.85)winnerShot(winner,lying-slamCut-.85)
  if(age>=Math.max(last?4.4:3.4,(finish.landed??0)+slamCut+(last?2.1:1.2)))showResult()
  return true
}
// The blow that ended it once more, slowly and from the other side: low, past
// the loser's shoulder, with the fist or the boot coming at the camera.
function rewind(){
  finish.replayed=false
  const {winner,loser,wound}=finish,blow=wound?.point
  if(!blow||!film.ready(winner,loser))return
  const ahead=loser.p.clone().sub(winner.p).setY(0).normalize(),across=new V(ahead.z,0,-ahead.x)
  if(across.dot(finish.eye.clone().sub(blow))>0)across.negate()
  const wide=clamp(1.15/cam.aspect,1,1.6),floor=winner.p.y
  const eye=[[.7,2.35,1],[1.2,2,1],[.1,2.5,1],[.7,2.35,-1],[.1,2.5,-1]].map(([on,out,way])=>{
    const spot=blow.clone().addScaledVector(ahead,on*wide).addScaledVector(across,out*way*wide)
    spot.y=Math.max(height(spot.x,spot.z)+.3,floor+.62)
    return spot
  }).find(spot=>height(spot.x,spot.z)-floor<.7&&free(spot,.2)&&sees(spot,winner.p)&&sees(spot,blow.clone().setY(floor)))
  if(!eye)return
  finish.replay={eye,look:blow.clone().addScaledVector(ahead,.1).setY(Math.max(floor+.95,blow.y-.42))}
  // Where it lands on the bone, and how far the fist or boot is still short of it.
  film.glance(()=>{
    const line=wound?.way.clone().normalize(),hit=wound&&inside.first(loser,wound.point,line)
    if(!hit)return
    // To the skin, a finger in front of the bone: some stop short of it and
    // some are well past it by the time they count.
    const short=hit.at.clone().sub(wound.point)
    Object.assign(wound,{struck:hit.bone,body:!hit.head,on:hit.head?loser.targets.head:loser.targets.chest,
      nudge:line.multiplyScalar(clamp(short.dot(line)-.03,-.45,.2)).setY(clamp(short.y*.6,-.06,.06))})
    wound.spot.add(wound.nudge)
  })
  // Watch from the side the wound turns to.
  if(wound?.struck)film.glance(()=>{
    const core=wound.on.getWorldPosition(new V())
    if(!wound.body)core.addScaledVector(new V(0,1,0).transformDirection(loser.root.matrixWorld),.08)
    wound.open=inside.where(loser,wound.struck).sub(core).setY(0)
  },.14)
  drawn.still();film.start(winner);flash()
  $('replay').hidden=false
}
function replayShot(dt){
  const step=film.play(dt),{eye,look}=finish.replay
  if(step==null){
    finish.replay=null
    $('replay').hidden=true
    inside.hide()
    drawn.still();flash()
    return 0
  }
  // Creep in, and go along with the body as it falls.
  if(film.shown){
    const {chest,head}=finish.loser.targets,body=chest.getWorldPosition(new V()).lerp(head.getWorldPosition(new V()),.25)
    look.lerp(body,1-Math.exp(-dt*3.6*clamp(1.5/cam.aspect,1,3)))
  }
  cam.position.copy(eye).lerp(look,Math.min(.16,.07*film.age))
  cam.lookAt(look)
  cam.rotateZ(.05)
  shotZoom(1.12)
  finish.focus=cam.position.distanceTo(look)
  innerShot(finish.wound,film.since)
  return step
}
// As it lands the camera dives in, right through the skin: the bones take it.
function innerShot(wound,since){
  if(!wound?.struck)return
  const {smoothstep}=T.MathUtils,{winner}=finish
  // Seen this slowly it has to touch.
  winner.root.position.addScaledVector(wound.nudge,smoothstep(since,-.2,-.01)*(1-smoothstep(since,.1,.4)))
  winner.root.updateMatrixWorld(true)
  const dive=smoothstep(since,-.17,-.03)*(1-smoothstep(since,.3,.44))
  if(dive<=0)return inside.hide()
  // The spot moves along with the bone once it has been struck.
  if(since>=0)wound.local??=wound.on.worldToLocal(wound.point.clone())
  const at=wound.local?wound.on.localToWorld(wound.local.clone()):wound.point.clone()
  const core=wound.on.getWorldPosition(new V())
  core.y+=wound.body?.02:.05
  core.lerp(at,wound.body?.35:.3)
  const wide=clamp(1.1/cam.aspect,1,1.55)*((wound.body?.96:.66)-.08*smoothstep(since,0,.3)),turn=cam.quaternion.clone()
  // Square on to the blow, a little to the side it comes from.
  if(!wound.side){
    const {x,z}=wound.way,along=new V(x,0,z).normalize(),across=new V(z,0,-x).normalize()
    const seen=across.dot(wound.open),near=across.dot(cam.position)-across.dot(core)
    if((Math.abs(seen)>.02?seen:near)<0)across.negate()
    const sides=[1,-1].map(way=>across.clone().multiplyScalar(way).addScaledVector(along,-.32).normalize())
    wound.side=sides.find(side=>free(core.clone().addScaledVector(side,wide),.12,true,true))??cam.position.clone().sub(core).normalize()
  }
  const eye=core.clone().addScaledVector(wound.side,wide)
  cam.position.lerp(eye,dive)
  cam.lookAt(core);cam.quaternion.copy(turn.slerp(cam.quaternion.clone(),dive))
  finish.focus=cam.position.distanceTo(core)
  inside.show(finish.loser,{point:at,way:wound.way,struck:since<0?null:wound.struck,body:wound.body,since,force:wound.force,amount:smoothstep(since,-.15,-.06)*(1-smoothstep(since,.27,.4))},cam)
}
// Right down where the body hits the ground, with the winner standing over it
// in the distance.
function slamShot(lying,dt,flown,line,gap){
  const away=line.clone().multiplyScalar(1/gap),across=new V(away.z,0,-away.x),{site}=finish
  if(!finish.slam){
    if(across.dot(cam.position.clone().sub(site))<0)across.negate()
    const wide=clamp(1.2/cam.aspect,1,1.7)
    const eye=[1,-1].flatMap(way=>[[1.3,1],[.5,1.7]].map(([back,out])=>{
      const spot=site.clone().addScaledVector(away,back*wide).addScaledVector(across,way*out*wide)
      spot.y=Math.max(height(spot.x,spot.z),site.y)+.6
      return spot
    })).find(spot=>height(spot.x,spot.z)-site.y<.6&&free(spot,.2))
    finish.slam=eye?{eye,look:site.clone().setY(site.y+.5)}:{}
  }
  const {eye,look}=finish.slam
  if(!eye)return null
  // Keep up with a body that slides on.
  look.lerp(new V(flown.x,Math.max(flown.y,site.y+.4),flown.z),1-Math.exp(-dt*5))
  return {eye:eye.clone().lerp(look,.12*lying).setY(eye.y),look}
}
// Freeze on the blow that ended it: a hard cut in to the face and the fist,
// then a hard cut back out as the body leaves the ground.
const koCut=.46
function koShot(){
  const {winner,loser,blow,age}=finish
  if(!blow||age<.05||age>koCut)return
  const head=loser.targets.head.getWorldPosition(new V()),gap=head.distanceTo(blow)
  const look=head.clone().lerp(blow,.5),ahead=loser.p.clone().sub(winner.p).setY(0).normalize()
  const across=new V(ahead.z,0,-ahead.x)
  if(across.dot(finish.eye.clone().sub(look))<0)across.negate()
  const near=(1.12+.8*gap)*clamp(1.1/cam.aspect,1,1.7)-.3*age
  const eye=look.clone().addScaledVector(across,near).addScaledVector(ahead,-.42*near)
  eye.y=Math.max(look.y-.2*near,height(eye.x,eye.z)+.25)
  if(!free(eye,.12,true,true))return
  cam.position.copy(eye);cam.lookAt(look)
  shotZoom(1.4)
  finish.focus=near
}
function finishShot(dt){
  const {winner,loser,age}=finish
  if(finish.hero!==false){
    const open=finish.open??=finish.pair&&!passage(loser.p.x,loser.p.z)&&!inGarden(loser.p)&&!underTruss(loser.p)
    // The shot can end the match, which clears the finish state.
    const shown=open&&heroShot(dt)
    if(shown&&finish)koShot()
    if(shown||!finish)return
    finish.hero=false
  }
  const centre=loser.p.clone().lerp(winner.p,.47)
  if(!finish.pair)centre.copy(loser.p)
  const rise=T.MathUtils.smoothstep(age,.22,1.94)
  centre.y+=1.13-.57*rise
  const side=shot.lengthSq()>.1?shot.clone():facing().negate()
  side.y=0
  side.normalize()
  side.applyAxisAngle(new V(0,1,0),rise*.38)
  const open=!passage(loser.p.x,loser.p.z)&&!inGarden(loser.p)&&!underTruss(loser.p)
  const overhead=open?T.MathUtils.smoothstep(age,.35,1.66):0
  let altitude=0
  if(overhead>0){
    const frame=landingFrame(centre,side,cam)
    if(!finish.aim){
      finish.aim=frame.target
      finish.altitude=frame.altitude
    }
    finish.aim.lerp(frame.target,1-Math.exp(-dt*9))
    finish.altitude=Math.max(frame.altitude,T.MathUtils.lerp(finish.altitude,frame.altitude,1-Math.exp(-dt*3)))
    centre.lerp(finish.aim,overhead)
    altitude=finish.altitude
  }
  const distance=Math.max(1.62,1.95/cam.aspect)+crowd*(1.-rise)*.74
  const to=centre.clone().addScaledVector(side,distance*(1.-.78*rise))
  to.y+=.19+rise*Math.max(3.73,2.36/cam.aspect)+crowd*(1.-rise)*2.11
  if(!free(to,.12))to.set(centre.x,centre.y+3.6,centre.z)
  if(overhead>0)to.y=T.MathUtils.lerp(to.y,Math.max(to.y,Math.min(altitude,centre.y+8)),overhead)
  if(passage(loser.p.x,loser.p.z)){
    // Track along the passage, below the crossbeams. A rising shot
    // through the roof hides the loser at the moment of the fall.
    const sign=cam.position.z<centre.z?-1:1
    to.x=T.MathUtils.clamp(centre.x+side.x*.92,194.02,195.98)
    to.z=centre.z+sign*(1.62+.38*rise)
    to.y=section(to.z)+1.56+rise*.53
    centre.x=T.MathUtils.clamp(centre.x,194.12,195.88)
  }
  if(inGarden(loser.p)){
    to.x=T.MathUtils.clamp(centre.x+side.x,-235.43,-232.57)
    to.z=centre.z+(cam.position.z<centre.z?-1:1)*(1.9+.39*rise)
    to.y=2.61+rise*1.22
  }
  if(underTruss(loser.p)){
    to.x=T.MathUtils.clamp(centre.x+side.x, -137.94,-135.06)
    to.z=centre.z+(cam.position.z<centre.z?-1:1)*(1.9+.39*rise)
    to.y=2.59+rise*1.44
  }
  cam.position.lerp(to,1-Math.exp(-dt*7))
  if(freightPass(cam.position.x,cam.position.z,.22))cam.position.y=Math.min(2.77,cam.position.y)
  if(hotelArcade(cam.position.x,cam.position.z))cam.position.y=Math.min(3.77,cam.position.y)
  cam.position.y=Math.min(cam.position.y,valleyCeiling(cam.position),pressCeiling(cam.position.x,cam.position.z))
  if(underTruss(cam.position)||inGarden(cam.position))cam.position.y=Math.min(3.95,cam.position.y)
  if(passage(cam.position.x,cam.position.z)){
    cam.position.y=T.MathUtils.clamp(cam.position.y,section(cam.position.z)+.39,section(cam.position.z)+2.18)
  }
  cam.lookAt(centre)
  if(age<.24)cam.quaternion.slerp(finish.rotation,1-T.MathUtils.smoothstep(age,0,.24))
  finish.focus=cam.position.distanceTo(centre)+.54*rise
  if(age>=2.24)showResult()
}

function hud(){
  const shot=!roll&&bout?.held?bout.shot:null
  const shown=roll?roll.shot:shot==null?null:shot?alive.find(f=>f!==me):me
  $('hud').classList.toggle('entrance',!!shown)
  // Cars and portals are for getting about. Nobody needs them mid fight.
  $('hud').classList.toggle('brawl',!!roll||!bout&&!ride.active&&!portal.gate.visible&&!!faced&&faced.p.distanceTo(me.p)<7)
  panel.introduce(shown&&(shown.warmed>styles[shown.id].warm.length||(roll??bout).shotAt>.5)?shown:null,styles,shown===me)
  $('hud').classList.toggle('coach',!!bout&&coached<=3&&bout.round===1&&elapsed<12)
  const exploring=drop?.route==='roam'
  const pickup=exploring&&!ride.active&&!me.swim?ride.closestParking(me.p,260):null
  const exitHint=exploring?(low?'Tap Exit car to explore':'E to exit and explore'):(low?'Tap Exit car to fight':'E to exit and fight')
  $('stats').textContent=bout?String(Math.ceil(bout.left)):alive.length+' left'
  $('status').textContent=bout?(drop?.name??online.match?.place??district(me.p.x,me.p.z)[0])+' • Round '+bout.round:district(me.p.x,me.p.z)[0]+' • '+(ko&&!drop?.pair?ko+(ko>1?' KOs • ':' KO • '):'')+(elapsed<zone.warn?'Cage in '+Math.ceil(zone.warn-elapsed)+'s':radius>5.5?Math.round(radius)+' m':elapsed<zone.warn+zone.close+23?'Final cage':'Overtime')
  if(drop?.route==='roam'){
    $('stats').textContent='Free roam'
    $('status').textContent=district(me.p.x,me.p.z)[0]+' • '+(me.swim?'Swimming':ride.active?'Driving':'On foot')
  }
  if(notice<=0){
    const inTunnel=passage(me.p.x,me.p.z)
    const trail=drop?.route==='rim'&&followRim(me.p,1)!==undefined
    const along=me.p.z-summitZ
    const onRoute=along>=-42&&along<875&&Math.abs(me.p.x)<42&&me.p.y<145
    let hint=''
    if(!ride.active&&ride.nearby?.(me.p)){
      hint=(low?'Tap Drive':'E')+' • Enter '+ride.parkedName
    }else if(onRoute&&radius+me.p.z<105){
      hint=along<235?'Cage closing • Take the bridge south':'Cage closing • Follow the road south'
    }else if(!exploring&&ride.active&&normals.some(n=>me.p.dot(n)>radius-105)){
      hint='Cage closing • Turn inland'
    }else if(ride.active&&ride.toFoundry){
      const run=me.p.x-foundryStop
      if(run>.5)hint=(run>39?'Foundry':'Loading bay 04')+' • '+Math.ceil(run)+' m • '+(low?'Hold Gas':'Hold W or ↑')
      else hint=exitHint
    }else if(ride.active&&ride.circling){
      hint=low?'Coastal road • Hold Gas':'Coastal road • Hold W or ↑'
    }else if(ride.active&&me.p.z< -245&&me.p.z>=-1330&&cos(yaw)>.48){
      const distance=gateDistance(me.p.x,me.p.z)
      if(distance!=null)hint=radius<1516?'Cage closing near gate • Head south':
        'South gate • '+Math.ceil(distance)+' m via amber road'
    }else if(onRoute&&(ride.active||exploring||drop?.route==='furnace')&&cos(yaw)>.76&&duel<.1){
      if(ride.active&&radius<2133)hint='Cage closing on volcano • Head south'
      else if(along>617)hint='South gate • '+Math.ceil(along-617)+' m'
      else if(along>260)hint='Ember Crossing • '+Math.ceil(along-260)+' m'
      else if(ride.guided&&along<18)hint=exitHint
      else if(ride.active&&along<90&&alive.some(f=>f!==me&&f.p.distanceToSquared(me.p)<115**2)){
        hint=low?'Brake on the shelf • Tap Exit car to fight':'Brake on the shelf • E to fight'
      }else if(ride.active&&along>42)hint='Lava lake • '+Math.ceil(along-42)+' m'
    }
    if(!hint&&pickup&&!waitingCar&&!inTunnel&&!onRoute){
      const distance=Math.ceil(me.p.distanceTo(pickup.group.position))
      hint='Parked '+pickup.label+' • '+distance+' m'
    }
    $('notice').textContent=hint||(trail&&me.p.y>65.4?'Tidy Mountain • 66 m summit':trail&&elapsed<5?'Follow the lights uphill':Math.abs(me.p.x-130)<9&&me.p.z< -154&&me.p.z> -231&&radius<284?'Exit south through the arch':inTunnel&&radius<246?'Cage closing • Exit via Bay 01':'')
  }
  $('power').textContent=radius<9?'Portals sealed':portal.gate.visible?'Portal open '+Math.ceil(ttl)+'s':cool>0?'Portal in '+Math.ceil(cool)+'s':low?'Portal ready':'Q  Portal ready'
  const mapScale=124/Math.max(300,Math.min(radius,coast))
  if(ride.active){
    $('power').textContent=(ride.speed<0?'R  ':'')+Math.round(Math.abs(ride.speed)*3.6)+' km/h'+(ride.guided?'  Assist on':'')
  }
  if(ride.active||exploring){
    drawIsland(ctx,mapScale,{p:me.p,yaw:ride.active?ride.angle:yaw,speed:ride.active?ride.speed:0,
      radius,alive,me,exploring,parked:ride.parking,pickup,gate:portal.gate.visible?portal.destination:null})
    return
  }
  drawIsland(ctx,mapScale)
  ctx.strokeStyle='#ff9059';ctx.lineWidth=4;ctx.beginPath()
  for(let i=0;i<=8;i++){
    const a=(i+.5)*PI/4
    ctx.lineTo(150+radius*mapScale*sin(a)/cos(PI/8),150+radius*mapScale*cos(a)/cos(PI/8))
  }
  ctx.stroke()
  const dot=(p,color,r)=>{ctx.fillStyle=color;ctx.beginPath();ctx.arc(150+p.x*mapScale,150+p.z*mapScale,r,0,tau);ctx.fill()}
  if(radius<680){
    for(const b of world.blocks)if(b.w>.6&&!b.brittle)dot(b,'#b1a68c',4)
  }else for(const pin of outerPins)dot(pin,'#b1a68c',3)
  for(const f of alive)dot(f.p,'#ff7061',5)
  if(portal.gate.visible)dot(portal.destination,'#53edff',9)
  dot(me.p,'#dcff49',8);dot(me.p.clone().addScaledVector(facing(),10/mapScale),'white',4)
}
// Place every entrant from the shared line-up. Each machine draws the
// same fighters, but only moves the ones that it owns.
function startOnline(){
  const match=online.match
  zone=match.zone??soloZone
  radius=zone.wall
  self=roster[match.mine]??null
  // Anyone else in a duel lobby watches from the first corner.
  me=self??roster[match.slots[0].f]
  watching=!self
  vehicleControls()
  selection=me.id
  const entrants=match.slots.map(slot=>{
    const f=roster[slot.f]
    place(f,...(match.duel&&free(new V(slot.x,0,slot.z),.4)?[slot.x,slot.z]:safePoint(slot.x,slot.z)))
    f.remote=!online.owns(f.id)
    return f
  })
  for(const f of roster){
    f.poseBucket=-1
    f.root.visible=entrants.includes(f);f.preview=false;f.bar.visible=f!==me;f.clock=0;f.moving=0;f.link=null
    if(!f.root.visible){f.down=null;f.attack=null;f.heldBy=null}
  }
  const faces=match.duel?entrants.find(f=>f!==me).p:new V()
  yaw=Math.atan2(faces.x-me.p.x,me.p.z-faces.z)
  alive=entrants
  portal.gate.visible=false
  for(const f of alive){
    f.root.rotation.y=f===me?PI-yaw:match.duel?-yaw:Math.atan2(-f.p.x,-f.p.z)
    f.pose(0,0,cam)
  }
}
const online=onlineMatch({
  low,roster,styles,portraits,message,
  get me(){return me},get self(){return self},get watching(){return watching},
  get alive(){return alive},get elapsed(){return elapsed},get state(){return state},get selection(){return selection},
  pick(id){if(state==='menu')select(id-selection)},
  safePoint,
  get round(){return bout?.round??0},
  // Both corners of a stage. The host works them out for everyone.
  corners(stage){
    const [,x,z,tx,tz]=stages[stage],[ax,az]=safePoint(x,z),from=new V(ax,height(ax,az),az)
    const p=approach([2.85,2.35,1.82,1.4],from,Math.atan2(tx-ax,az-tz))
    return [[ax,az],p?[p.x,p.z]:safePoint(ax+2.45,az)]
  },
  // The host's word on a round. It ends the round here if it is still
  // running, or corrects the score if this side called it differently.
  ruled(round,winner,time){
    if(!bout)return
    if(round===bout.round){
      if(state!=='fight')return
      const f=roster[winner],loser=alive.find(o=>o!==f)
      if(!time&&loser)loser.hp=0
      if(loser){loser.down=time?null:0;loser.attack=null;alive=time?alive:alive.filter(o=>o!==loser);endFight(f,loser,time?'Time':'K.O.')}
      return
    }
    bout.correct(round,roster[winner]===me)
    panel.wins(bout.wins)
    if(bout.over&&state==='fight')endDuel()
  },
  audio(){
    if(!sound&&window.AudioContext)sound=new AudioContext()
    sound?.resume()
    return sound
  },
  begin(){drop=null;$('go').click()},
  leave(){
    state='over'
    drop=null
    $('hud').hidden=true
    $('cover').hidden=false
    $('leave').click()
  },
  tick(dt){
    // Nothing is drawn in a hidden tab, so end the knockout shot here.
    if(state==='finish'){
      finish.age+=dt
      if(finish.age>3.7)showResult()
      return
    }
    while(dt>0&&state==='fight'){update(Math.min(dt,1/30));impactFrame();dt-=1/30}
  },
  adopt(id){const f=roster[id];f.remote=false;f.net=null},
  remove(id){
    const f=roster[id]
    if(alive.includes(f)&&state==='fight'){f.remote=false;f.hp=0;eliminations()}
  },
  knocked(id,by){
    const f=roster[id]
    if(!alive.includes(f)||state!=='fight')return
    f.hp=0
    if(by===self?.id&&f!==self){if(!bout)fury.show(f,self,null);scored(f)}
    eliminations()
  },
  attack(f,b,kind,duration,[round,rib,cross,hook,upper,high,special,form,rush,air]){
    f.wind=null;f.block=false
    f.cd=duration
    f.attack={kind,round:!!round,rib:!!rib,cross:!!cross,hook:!!hook,upper:!!upper,high:!!high,special:!!special,rush:!!rush,air:!!air,
      form:Number.isInteger(form)?form:0,
      age:0,duration,damage:0,reach:moves[kind][3],target:b,done:false}
    if(kind==='k')f.round=!!round
    if(kind==='j')prepareHands(f,b)
  },
  seize,
  get clashing(){return clash.busy(elapsed)},
  // The other side saw the strikes meet. If ours is still on its way, they do.
  clash(f,b){
    if(clash.live||!f.attack||!b.attack||b.attack.landed||b.attack.done||f.attack.kind!==b.attack.kind)return
    clash.begin(f,b,!!bout)
  },
  wind(f,b,dash,air){
    if(dash&&air){leap(f,dash,b);return}
    if(dash){f.wind={age:0,time:.1,move:dashOf(f,dash),target:b};sprintOff(f,b);return}
    f.wind={age:0,time:styles[f.id].special.time,move:styles[f.id].special,target:b};windUp(f)
  },
  hit:strike
})
$('online').onclick=()=>online.open()
const initialTitle=$('title').innerHTML,initialSummary=$('summary').textContent
$('leave').onclick=()=>{
  if(state!=='paused'&&state!=='over')return
  const exploring=drop?.route==='roam'
  climb.leave()
  toMenu()
  if(exploring)$('atlas').click()
}
function toMenu(){
  drop=onward=crown=null;state='menu'
  for(const f of roster)f.wear.clean()
  $('cover').classList.remove('result','resting')
  roam.hidden=false
  reset();select(0)
  startCars.hidden=false
  $('leave').hidden=true
  $('title').innerHTML=initialTitle
  $('summary').textContent=initialSummary
  $('go').textContent='BATTLE ROYALE'
  menu.open(true);$('atlas').hidden=false;$('online').hidden=false
  $('hurt').style.boxShadow=''
  $('notice').textContent=''
  input.clear();drag=null
}
const atlas=islandMap(scene,cam,()=>{
  state='map';$('cover').hidden=true;me.root.visible=false;fence.visible=false
},()=>{
  state='menu';$('cover').hidden=false;me.root.visible=true;fence.visible=true
},(spawn,zone,aim,pair=false,route=false,arrival=null)=>{
  drop={spawn,zone,aim,pair,route};$('go').click()
  descent=arrival
},world.resortPalms)
$('atlas').hidden=false
$('online').hidden=false
// The ring of a one on one lies between the two corners.
const props=breakables(scene,{height:(x,z)=>height(x,z),blocks:world.blocks,free,low,rings:[
  ...stages.map(([,x,z,tx,tz,look])=>{
    const [ax,az]=safePoint(x,z),p=approach([2.85,2.35,1.82,1.4],new V(ax,height(ax,az),az),Math.atan2(tx-ax,az-tz))
    return p?[(ax+p.x)/2,(az+p.z)/2,look]:[ax,az,look]
  }),
  ...fields.filter(([x,z])=>stages.every(s=>Math.hypot(s[1]-x,s[2]-z)>12)).map(([x,z],i)=>[x,z,['lawn','gym','row'][i%3]])
]})
reset()
// Upload all roster meshes into the same lighting and shadow pipeline as
// the match before starting its clock. Keep the warm-up off screen.
$('go').textContent='PREPARING RINGSIDE…'
cam.position.copy(me.p).add(new V(-1.6,1.6,2.7))
cam.lookAt(me.p.x,me.p.y+1.21,me.p.z-1.25)
world.animate(0,0,cam.position,false,me)
const warming=[]
for(const f of roster)f.root.traverse(o=>{
  if(o.isSkinnedMesh&&o.frustumCulled){o.frustumCulled=false;warming.push(o)}
})
for(const effect of [drawn,turf,props,pen])effect.warm()
try{
  warmRoster(renderer,models,()=>draw(scene,3,0,false,[],0,true))
}finally{
  for(const o of warming)o.frustumCulled=true
  for(const effect of [drawn,turf])effect.clear()
  renderer.setRenderTarget(null)
}
select(0)
menu.open(true)
$('go').disabled=false;$('go').textContent='BATTLE ROYALE'
roam.hidden=false
startCars.lastChild.disabled=false
startCars.lastChild.textContent='DRIVE BUGGY'
ride.preload().then(()=>{
  // Older cached garages only report completion for the pair.
  for(const sport of [false,true])if(ride.ready(sport))carStatus(sport,'ready')
})
performance.mark('island-playable')
const invite=new URLSearchParams(location.search).get('room')
if(invite)online.invited(invite)
let last=performance.now()
const reducedCamera=matchMedia('(prefers-reduced-motion: reduce)')
const opening=$('opening')
let still=reducedCamera.matches,openingAge=0,openingExit=0
if(opening&&!opening.hidden){
  const toggle=$('motionToggle')
  const setStill=value=>{
    still=value
    toggle.textContent=still?'Play motion':'Pause motion'
    if(still)$('world').style.opacity='1'
  }
  setStill(still)
  const view=$('rosterView')
  if(view){
    view.hidden=false
    view.onclick=()=>{
      const live=opening.classList.toggle('live')
      view.textContent=live?'View poster':'View fighters'
      toggle.hidden=!live
      resized=true
    }
  }else toggle.hidden=false
  toggle.onclick=()=>setStill(!still)
  reducedCamera.addEventListener('change',event=>setStill(event.matches))
}

function openingShot(dt){
  const portrait=cam.aspect<1
  parade()
  const previous=openingAge
  openingAge+=dt
  const beat=openingAge%7
  if(Math.floor(previous/7)!==Math.floor(openingAge/7))select(1)
  // Dip through black between fighters while keeping the title readable.
  $('world').style.opacity=String(T.MathUtils.smoothstep(Math.min(openingAge<7?1:beat,7-beat),0,.38))
  const arc=Math.sin(beat*.68-.9)
  const distance=(portrait?1.95:1.55)+.82*(1-T.MathUtils.smoothstep(beat,0,4))
  menuCamera(distance,arc*.52-.36,me.p.y+1.15+.48*Math.cos(beat*.65),
    portrait?0:-Math.min(1.35,cam.aspect*distance*.29),me.p.y+(portrait?.94:1.26))
  me.bar.visible=false
  me.pose(time,0,cam)
  opening.classList.add('live')
  openingExit=1
}
// Drift onto the fighter's shoulder before either side can attack.
// Match the normal chase camera at the end and release immediately on
// input, including a tap that starts and ends between rendered frames.
function descend(dt){
  if(!descent)return false
  const {from,rotation,view,overlook,resort}=descent
  descent.age+=dt
  const duration=resort?3.6:overlook?3.15:1.28
  if(descent.age>=duration||input.size||stick.lengthSq()||reducedCamera.matches){
    takeControl()
    return false
  }
  const u=T.MathUtils.smoothstep(descent.age,0,duration)
  const shoulder=me.p.clone()
  shoulder.y+=1.37
  const range=cam.aspect<1?3.9:3.05
  const end=facing().multiplyScalar(-range*cos(pitch)).add(shoulder)
  end.y+=range*sin(pitch)
  const aim=shoulder.addScaledVector(facing(),1.7)
  if(resort){
    // Clear the east row of crowns while high, then follow the
    // promenade between the two basins. Their inside edges are at
    // x = ±5.5 m. Aim through the arcade until the fighters fill it.
    const v=1-u
    cam.position.copy(from).multiplyScalar(v*v*v)
      .addScaledVector(new V(11,11.8,43),3*v*v*u)
      .addScaledVector(new V(-1.7,2.38,23),3*v*u*u)
      .addScaledVector(end,u*u*u)
    aim.lerp(new V(0,5.1,-18.7),1-T.MathUtils.smoothstep(u,.45,.97))
    cam.lookAt(aim)
    cam.quaternion.slerp(rotation,1-T.MathUtils.smoothstep(u,0,.24))
  }else if(overlook){
    // Pull back from above the lake before lowering behind the fighter.
    // Travel down the gap between the wheels, with the basalt shelf
    // in the distance until the two shoulders enter the foreground.
    const control=new V(0,142,summitZ+165)
    const v=1-u
    cam.position.copy(from).multiplyScalar(v*v)
      .addScaledVector(control,2*u*v).addScaledVector(end,u*u)
    aim.lerp(new V(0,121,summitZ),v*v)
    cam.lookAt(aim)
    cam.quaternion.slerp(rotation,1-T.MathUtils.smoothstep(u,0,.18))
  }else{
    cam.position.lerpVectors(from,end,u)
    cam.position.y=Math.max(cam.position.y,height(cam.position.x,cam.position.z)+1.55)
    cam.lookAt(aim)
    cam.quaternion.slerp(rotation,1-T.MathUtils.smoothstep(descent.age,0,.81))
  }
  // The drop starts with the map camera far from the roster. Refresh
  // their camera-dependent poses and keep distant health bars hidden.
  for(const f of alive){
    f.bar.visible=false
    if(f.p.distanceToSquared(cam.position)<10000)f.pose(0,0,cam)
  }
  if(view)cam.setViewOffset(innerWidth,innerHeight,view.offsetX*(1-u),view.offsetY*(1-u),innerWidth,innerHeight)
  hud()
  return true
}
const mixShot=(a,b,dt)=>T.MathUtils.lerp(a,b,1-Math.exp(-dt*6))
// Someone steps in front of the lens: walk round them and stay low instead of
// looking down on everyone. Returns how much is still in the way.
let detour=0
function clearLens(back,rival,weight,dt){
  let best=0,left=0
  if(weight&&rival){
    const base=Math.atan2(back.x,back.z),x=(me.p.x+rival.p.x)/2,z=(me.p.z+rival.p.z)/2
    let least=Infinity
    for(let turn=-.9;turn<=.91;turn+=.15){
      const dx=sin(base+turn),dz=cos(base+turn)
      let hidden=0
      for(const f of alive){
        if(f===me||f===rival||!f.root.visible)continue
        const px=f.p.x-x,pz=f.p.z-z,along=px*dx+pz*dz
        if(along<.35||along>4.6)continue
        hidden=Math.max(hidden,1-T.MathUtils.smoothstep(Math.abs(px*dz-pz*dx),.45,1.25))
      }
      const cost=hidden+.22*Math.abs(turn)+.3*Math.abs(turn-detour)
      if(cost<least){least=cost;best=turn;left=hidden}
    }
  }
  detour=mixShot(detour,best*weight,dt)
  if(Math.abs(detour)>.001){
    const {x,z}=back,c=cos(detour),s=sin(detour)
    back.x=x*c+z*s;back.z=z*c-x*s
  }
  return left
}
// Begin the move on the visible chamber. Stay low as the heel
// folds under the knee, including when a block slows the exchange.
function kickChamber(attack){
  if(attack?.kind!=='k')return 0
  const phase=attack.age/attack.duration
  return T.MathUtils.smoothstep(phase,.035,.302)*(1-T.MathUtils.smoothstep(phase,.67,.992))
}
function render(now){
  const dt=T.MathUtils.clamp((now-last)*.001,0,.08);last=now
  // Keep the first match frame behind the shards without advancing opponents.
  if(document.body.hasAttribute('data-revealing-match'))return
  const showing=opening&&!opening.hidden
  if(showing&&$('rosterView')&&!opening.classList.contains('live'))return
  if(showing&&still&&openingAge>0&&!resized)return
  resized=false
  controller.poll(dt)
  if(mix)mix.update(me.p,listenerRight.set(1,0,0).applyQuaternion(cam.quaternion),time,state==='fight')
  mix?.motor?.(ride.active&&state==='fight'?ride.speed:null,ride.loadFactor,ride.engineType,ride.tyreContacts,cam)
  if(state==='paused'){mix?.stands(0);mix?.music(tuneless?null:tune(),'rest');return}
  if(state!=='fight'&&state!=='finish')shotZoom(1)
  // During a fight, advance particles by the time the poses consume.
  // Finish playback has its own slow clock for impact droplets.
  if(state!=='fight'){
    scree.update(dt,state==='finish')
  }
  ride.updateDust?.(dt,state==='fight'||state==='finish')
  time+=dt
  spotlight.value.z=Math.max(0,spotlight.value.z-2.4*dt)
  opponentSight.value.w=0
  let sightRival=null
  let strideTime=dt
  if(chase){cam.position.copy(chase.p);cam.quaternion.copy(chase.q);chase=null}
  if(state==='fight'&&!descend(dt)){
    const poseStart=elapsed
    const slowed=Math.min(dt,impactTime)
    impactTime-=slowed
    // Pay back at most one physics step per render so a buffered
    // follow-up still shows its windup after a slow landing frame.
    const repayment=Math.min(poseCarry,(dt-slowed)*.25,1/60)
    let left=dt-.84*slowed+repayment
    poseCarry-=repayment
    // At low frame rates an entire landing can fall between renders.
    // Reserve a grounded pose before update clears the kick or starts
    // a queued punch. Carry unused time into subsequent frames.
    const frameSpan=left
    for(const f of alive){
      const a=f.attack
      if(!a||(f!==me&&a.target!==me))continue
      // The glove follows the guard through the first 21 ms, then
      // releases as the defender's wrist yields. Keep one pose in
      // that overlap if a long frame would jump straight to recoil.
      if(a.guarded&&a.blockSurface&&Number.isFinite(a.blockedAt)){
        const since=a.age-a.blockedAt
        if(since>=0&&since<.017&&since+frameSpan>.042)left=Math.min(left,.024-since)
      }
      if(a.kind!=='k')continue
      if(a.age>=kickPlant(a)*a.duration||a.age+frameSpan<a.duration)continue
      const plantIn=(kickPlant(a)+.004)*a.duration-a.age
      left=Math.min(left,plantIn)
    }
    poseCarry+=frameSpan-left
    if(online.frozen){left=0;poseCarry=0}
    while(left>0&&state==='fight'){
      let step=Math.min(left,1/60)
      // Split at the first contact pose, then at the last legal pose
      // on a near miss. A full substep can consume most of a jab's
      // contact window. The earliest boundary wins on a trade.
      let contactPose=false
      for(const f of alive){
        const a=f.attack
        if(!a||a.done||a.kind==='f'||f!==me&&a.target!==me)continue
        const opening=contactStart(a)
        const before=a.age/a.duration+1e-7<opening
        if(!before&&!a.checkFinish)continue
        const remaining=(a.duration*(before?opening:contactEnd(a))-a.age)/(a.tempo??1)
        if(remaining>0&&remaining<=step){
          step=remaining
          contactPose=true
        }
      }
      update(step);left-=step
      if(contactPose){
        // Keep the remaining fraction for later poses, including on
        // a miss. Discarding it made punch timing depend on frame rate.
        poseCarry+=left
        break
      }
    }
    // Bound the backlog to one long render even during repeated trades.
    poseCarry=Math.min(.08,poseCarry)
    // Let impact slowdown hold the composition with the two poses.
    // Manual orbit and obstacle clearance still respond immediately.
    const poseDt=elapsed-poseStart
    scree.update(poseDt,true)
    strideTime=poseDt
    const rival=ride.active?null:subject(me)
    const range=rival?me.p.distanceTo(rival.p):Infinity
    sightRival=revealRival(rival,range)
    // A held direction still moves the player during a punch. Carry
    // the same two-shot through the short gap into a cross or hook.
    // Break the hold immediately on a dodge, manual orbit or new rival.
    const automatic=rival&&!me.swim&&!rival.swim&&elapsed>manualUntil&&!portal.gate.visible&&
      (range>4.3||!freightRoutes.separates(me.p,rival.p))
    const falling=me.fall>0||rival?.fall>0
    const kicking=falling||['k','f'].includes(me.attack?.kind)||['k','f'].includes(rival?.attack?.kind)
    const throwing=automatic&&me.attack?.kind==='j'&&me.attack.target===rival
    const receiving=automatic&&rival.attack?.kind==='j'&&rival.attack.target===me
    // Keep a blocked jab and the return cross in the same composition.
    // An incoming punch alone must never lock a running player in place.
    const exchange=throwing||receiving&&(me.block||me.moving<.2)
    if(!automatic||reducedCamera.matches||kicking||range>2.08||
       me.evade>0||rival.evade>0||me.heldBy||rival.heldBy){
      punchPartner=null;punchUntil=0
    }else if(exchange&&range<1.78){
      if(punchPartner!==rival)punchArc=0
      punchPartner=rival;punchUntil=elapsed+.115
    }else if(punchPartner!==rival||elapsed>=punchUntil)punchPartner=null
    // Let the first extension read in profile. Round the shoulder as
    // the glove comes back, holding that angle across a linked counter.
    // Pose time stops during contact, so the lens holds with the wrist.
    if(punchPartner&&punchPartner===rival){
      for(const actor of [me,rival]){
        const a=actor.attack
        if(a?.kind!=='j'||a.target!==(actor===me?rival:me))continue
        punchArc=Math.max(punchArc,T.MathUtils.smoothstep(a.age/a.duration,.29,.77))
      }
    }else punchArc*=Math.exp(-poseDt*6)
    // Keep an established two-shot through a guarded sidestep. Fade
    // out as the player backs out of striking range or starts running.
    const shuffle=automatic&&me.block&&me.evade<=0&&!me.heldBy&&!reducedCamera.matches&&
      me.moving<=1&&duel>.18&&range<2.55
    // Stay beside the pair while a rival sent flying lands and gets up.
    const down=automatic&&rival.fall>0&&range<6.5&&me.moving<.2&&duel>.2&&cam.aspect>1.1&&!reducedCamera.matches
    const close=down||automatic&&range<3.25&&(me.moving<.2||punchPartner===rival||shuffle)
    // Open up the shot before a third fighter crosses the near plane.
    // Keep a consistent screen direction as the group breaks apart.
    // Someone behind the pair only adds to the picture.
    let pressure=0
    const lensX=cam.position.x-me.p.x,lensZ=cam.position.z-me.p.z,lensGap=Math.hypot(lensX,lensZ)||1
    for(const b of alive){
      if(b===me||b===rival)continue
      const before=((b.p.x-me.p.x)*lensX+(b.p.z-me.p.z)*lensZ)/lensGap
      pressure=Math.max(pressure,(1-T.MathUtils.smoothstep(b.p.distanceTo(me.p),1.9,4.3))*T.MathUtils.smoothstep(before,-.5,.6))
    }
    crowd=T.MathUtils.lerp(crowd,pressure,1-Math.exp(-dt*(pressure>crowd?11:3)))
    const retreat=shuffle&&me.moving>=.2&&punchPartner!==rival?T.MathUtils.smoothstep(range,1.94,2.55):0
    const desired=down?clamp((7-range)/1.6):close?clamp((3.25-range)/1.6)*(1-retreat):0
    felled=mixShot(felled,down?1:0,dt)
    duel=mixShot(duel,desired,close?poseDt:dt)
    // Keep the landing and the whole diagonal reset in frame. A punch
    // can take over once both feet have settled, even in a fast chain.
    const leg=me.attack?.kind==='k'||rival?.attack?.kind==='k'
    if(kicking)wideUntil=elapsed+(leg?.24:.144)
    // Let the planted foot take the load before a buffered punch
    // tightens the shot. Use the same clock as the landing in motion.js.
    if(!automatic||rival!==landingPartner||me.evade>0||rival.evade>0||falling){
      landingPartner=null;landingUntil=0
    }
    if(automatic&&leg&&!falling&&me.evade<=0&&rival.evade<=0){
      for(const a of [me.attack,rival.attack]){
        if(a?.kind!=='k'||a.age<kickPlant(a)*a.duration)continue
        landingPartner=rival
        landingUntil=Math.max(landingUntil,elapsed-(a.age-kickPlant(a)*a.duration)+kickSettle)
      }
    }
    const landing=close&&landingPartner===rival&&elapsed<landingUntil
    // The short step after a cross is a hand recovery. Forcing a
    // full-body shot here pulls back even during a player's counter.
    const settling=close&&rival.resetUntil>elapsed&&rival.lastMove==='k'
    const wide=kicking||settling||landing||elapsed<wideUntil&&me.attack?.kind!=='j'&&rival?.attack?.kind!=='j'
    // A critically damped move starts gently, clears the knee before
    // extension and keeps the landing visible through the next jab.
    // Open the frame on the player's visible guard, before a strike
    // starts. No opponent intent is needed to anticipate the exchange.
    // Keep a constant full-body composition with reduced motion.
    const covering=close&&me.block&&!me.attack
    // Let the lens follow a visible hand exchange even when the player
    // keeps holding guard. Retain the wide landing across a reset.
    const boxing=close&&!wide&&!reducedCamera.matches&&
      (throwing||receiving||punchPartner===rival)
    // Settle closer when the pair are already within jab range. Use
    // visible spacing alone so the lens never gives away the next move.
    const pocket=close&&!wide&&!reducedCamera.matches&&!me.heldBy&&!rival.heldBy
      ? (1-T.MathUtils.smoothstep(range,1.08,1.49))*(1-crowd)*
        T.MathUtils.smoothstep(cam.aspect,1.21,1.64)*T.MathUtils.smoothstep(duel,.61,.96)
      : 0
    // Begin opening the shot as the player coils for a buffered kick.
    // Release the cue if the input is cancelled or the target changes.
    const winding=close&&me.attack?.kind==='j'&&me.link?.key==='k'&&
      me.link.from===me.attack&&me.attack.target===rival&&me.en>=moves.k[1]
    const prepare=winding?1-T.MathUtils.smoothstep(me.cd,0,.15):0
    // Let the retraction of a blocked rear hand lead into the visible
    // step back. Keep the jab and cross together through contact, then
    // open gradually over the same clock as the retreat. A counter or
    // a fresh punch immediately takes over from the recovery.
    let handRelease=0
    if(covering&&!wide&&!reducedCamera.matches&&rival.reading===me){
      const a=rival.attack
      if(receiving&&a.guarded&&(a.cross||a.hook)){
        handRelease=T.MathUtils.smoothstep(a.age-a.duration,-.135,handReset)
      }else if(!a&&rival.lastMove==='j'&&rival.resetUntil>elapsed){
        handRelease=T.MathUtils.smoothstep(elapsed-rival.resetUntil+handReset,-.135,handReset)
      }
    }
    // At arm's length the gloves stay up between strikes. Keep that
    // exchange in view until the fighters separate or start a kick.
    const guardPocket=covering?pocket*(1-T.MathUtils.smoothstep(me.moving,.2,.85)):0
    const handTarget=(boxing?1-prepare:.46*pocket+.29*guardPocket)*(1-handRelease)
    // Let the lens follow the visible glove before the camera dolly
    // settles. A jab reaches contact at .45, well before full recovery.
    // Blend back into the held shot at retraction and on a kick cue.
    let extension=0
    if(boxing&&exchange&&!winding){
      for(const actor of [me,rival]){
        const a=actor.attack
        if(a?.kind!=='j'||a.target!==(actor===me?rival:me))continue
        const phase=a.age/a.duration
        extension=Math.max(extension,T.MathUtils.smoothstep(phase,.035,.33)*
          (1-T.MathUtils.smoothstep(phase,.52,.85)))
      }
    }
    const handRate=wide||winding?12:boxing||handRelease>0?9+5*extension:handTarget>handView?3.5:2
    handView=T.MathUtils.lerp(handView,handTarget,1-Math.exp(-poseDt*handRate))
    // Keep the planted heel inside the frame when a block becomes a
    // kick. Close the same distance as before once punches take over.
    const guardWidth=.79-.39*guardPocket
    const goal=reducedCamera.matches||wide?1:covering
      ?T.MathUtils.lerp(guardWidth,.15,handView*(1-handRelease)):.64*prepare
    // A kick can start while the lens is still moving in for a cross.
    // Stop that inward travel and clear the frame during the chamber.
    if(leg&&kickRate<0)kickRate=0
    const rate=wide&&!reducedCamera.matches?(leg?22:18):winding?14:boxing?12:goal>kickView?10:8
    const delta=kickView-goal,decay=Math.exp(-rate*poseDt)
    const carry=kickRate+rate*delta
    kickView=reducedCamera.matches?1:clamp(goal+(delta+carry*poseDt)*decay)
    kickRate=reducedCamera.matches?0:(kickRate-rate*carry*poseDt)*decay
    // Ride through the gaps between punches. Release the close-up as
    // the knee chambers, before the leg has crossed the frame.
    const inside=handView*(1-kickView)*(1-crowd)*T.MathUtils.smoothstep(duel,.55,.92)*
      T.MathUtils.smoothstep(cam.aspect,1.21,1.64)*(1-T.MathUtils.smoothstep(range,1.28,1.73))
    const chamber=automatic&&!falling&&!reducedCamera.matches
      ?Math.max(kickChamber(me.attack),kickChamber(rival.attack)):0
    kickAngle=T.MathUtils.lerp(kickAngle,chamber,1-Math.exp(-poseDt*(chamber>kickAngle?14:8)))
    let lowShot=0
    const head=me.p.clone();head.y+=1.37
    if(me.swim){
      // Keep the horizon steadier than the swimmer's shoulders.
      const heave=(me.surfaceY-me.water)*(reducedCamera.matches?0:.46)
      head.y=Math.max(head.y,me.water+.46+heave)
    }
    const aim=head.clone().addScaledVector(facing(),1.7)
    if(rival&&duel>.001){
      const axis=rival.p.clone().sub(me.p);axis.y=0;axis.normalize()
      const side=new V(-axis.z,0,axis.x)
      if(shot.lengthSq()>.1&&shot.dot(side)<0)side.negate()
      if(shot.lengthSq()<.1){
        // Pick a clear side before the first exchange. Never cut across
        // the fighters to find more room in the middle of a combination.
        const centre=me.p.clone().lerp(rival.p,.5)
        centre.y+=1.23
        const sample=new V()
        function roomOn(sign){
          const coastLimit=world.rockRoom(centre,side.clone().multiplyScalar(sign),2.4)
          for(let i=1;i<=11;i++){
            if(i*.2>=coastLimit)return i
            sample.copy(centre).addScaledVector(side,sign*i*.2)
            if(!free(sample,.28,true)||sample.y<height(sample.x,sample.z)+.23)return i
          }
          return 12
        }
        if(roomOn(1)+1<roomOn(-1))side.negate()
        shot.copy(side)
      }
      // Show the near shoulder and the opponent's face during hand
      // exchanges. Widen back toward profile as a kick develops.
      if(!passage(me.p.x,me.p.z)&&cam.aspect>1.1&&!reducedCamera.matches){
        // Move along the arc toward the near shoulder as a combination
        // builds. Leave extra room when the near fighter is uphill.
        const slope=Math.abs(me.p.y-rival.p.y)
        const shoulder=inside*(1-T.MathUtils.smoothstep(slope,.09,.38))
        // Keep a small diagonal at contact to separate the forearms,
        // but open the view past the nearer hip to the planted leg.
        const depth=T.MathUtils.smoothstep(cam.aspect,1.22,1.72)*
          (1-T.MathUtils.smoothstep(slope,.09,.38))*(1-T.MathUtils.smoothstep(range,1.6,2.4))
        const room=depth*(1-crowd)*T.MathUtils.smoothstep(duel,.37,.92)
        lowShot=kickAngle*room*kickView
        // Swing in angle space so the return of the first glove carries
        // the eye toward the near shoulder, never so far that one back
        // hides the exchange. Keep half a metre between projected
        // centrelines as the pair step into each other.
        const limit=Math.acos(clamp(.5/Math.max(.5,range)))
        const turn=T.MathUtils.lerp(.11,Math.min(.46,limit),punchArc)
        const shoulderView=Math.tan(T.MathUtils.lerp(Math.atan(.29),turn,shoulder))
        // The hand blend already releases during a chamber. Only mix
        // the remaining profile offset here to avoid damping it twice.
        const orbit=shoulderView+kickView*((falling?0:.32*depth-.205*lowShot)-.29)
        side.addScaledVector(axis,orbit*(1-crowd)).normalize()
      }
      shot.lerp(side,1-Math.exp(-poseDt*7)).normalize()
      const rise=Math.min(.14,.32*Math.abs(rival.p.y-me.p.y))
      // The next fighter can be across the island while this shot fades.
      const middle=rival.p.clone().sub(me.p).multiplyScalar(.5).clampLength(0,1.7+1.3*felled).add(me.p)
      head.lerp(middle.add(new V(0,1.345+rise-.352*kickView-.023*inside,0)),duel)
      aim.lerp(head,duel)
    }
    const back=facing().negate().multiplyScalar(Math.cos(pitch));back.y=Math.sin(pitch)
    // Let the arch fill the frame before the cavern opens below.
    // Return control as soon as the player drags or closes for a fight.
    const throat=me.p.z-summitZ
    let span=0,gate=0
    // Give control back before the close-up camera engages, including
    // when the player is still moving and the duel blend is zero.
    const approachSpace=T.MathUtils.smoothstep(range,3.8,9)*(1-duel)**2*(1-crowd)
    if(elapsed>manualUntil&&!reducedCamera.matches&&!falling&&throat>24&&throat<970&&Math.abs(me.p.x)<68&&me.p.y<145){
      const along=approachSpace*T.MathUtils.smoothstep(cos(yaw),.54,.99)*
        (1-T.MathUtils.smoothstep(Math.abs(me.p.x),16,68))
      gate=along*T.MathUtils.smoothstep(throat,310,560)*(1-T.MathUtils.smoothstep(throat,825,970))
      const chasm=along*T.MathUtils.smoothstep(throat,24,90)*(1-T.MathUtils.smoothstep(throat,184,275))
      span=chasm*(1-T.MathUtils.smoothstep(Math.abs(me.p.x),6,10))
    }
    // The south road opens onto the arch 617 m from the crater centre.
    // Let the ridge fill the sky, then settle below the roof. Damp the
    // return from manual orbit so the horizon doesn't jump after a drag.
    const outsideGate=throat<260||throat>1000||Math.abs(me.p.x)>85
    gateView=frameGate(gateView,outsideGate?0:gate,dt,outsideGate)
    const vault=gateView*approachSpace
    const exterior=vault*T.MathUtils.smoothstep(throat,556,715)
    if(vault>.001){
      back.y-=vault*.31
      back.normalize()
      aim.y+=vault*.72+exterior*.63
    }
    // Swing the lens out past the lip, then come back to the shoulder
    // before contact. Keep aim on the route rather than the lake.
    // Keep the wide reveal down once an opponent is close. Fading
    // the shoulder out at the end must not extend the boom again.
    const furnace=drop?.route==='furnace'||drop?.route==='drive'
    if(furnace)span*=T.MathUtils.smoothstep(range,28,52)
    const offSpan=Math.abs(me.p.x)>68||throat<0||throat>300
    spanView=dampBridgeView(spanView,offSpan?0:span,dt,offSpan)
    // Lower from the chasm reveal to a shoulder view as the runner
    // approaches. Leave space between the two silhouettes and return
    // to the normal boom before the close combat camera takes over.
    let meeting=0
    if(furnace&&automatic&&!reducedCamera.matches&&!falling&&
      throat>30&&throat<245&&range<52&&Math.abs(me.p.x)<6.01&&Math.abs(rival.p.y-me.p.y)<.2){
      const view=rival.p.clone().sub(me.p).normalize().dot(facing())
      meeting=T.MathUtils.smoothstep(view,.8,.98)*
        (1-T.MathUtils.smoothstep(range,28,52))*(1-crowd)*
        T.MathUtils.smoothstep(throat,30,46)*(1-T.MathUtils.smoothstep(throat,216,245))
    }
    // Smooth the actual aim offset as well as the shoulder angle.
    // A changed target or the end of manual orbit can otherwise
    // jump the horizon even when the camera distance is steady.
    const release=T.MathUtils.smoothstep(range,4,10)*(1-duel)
    if(!furnace||offSpan||reducedCamera.matches||release===0){
      bridgeShoulder=0
      bridgeAim.setScalar(0)
    }else{
      const blend=mixShot(0,1,dt)
      bridgeShoulder=T.MathUtils.lerp(bridgeShoulder,meeting,blend)
      bridgeAim.multiplyScalar(1-blend)
      if(meeting>0){
        const offset=rival.p.clone().sub(aim)
        offset.y+=1.18
        bridgeAim.addScaledVector(offset,blend*meeting*Math.min(.48,4/range))
      }
    }
    const ledge=spanView*approachSpace
    if(ledge>.001){
      back.addScaledVector(new V(cos(yaw),0,sin(yaw)),ledge*1.52)
      back.y+=ledge*1.06
      back.normalize()
      aim.y-=ledge*.57
    }
    const shoulderWeight=bridgeShoulder*release
    if(shoulderWeight>.001){
      back.addScaledVector(new V(cos(yaw),0,sin(yaw)),shoulderWeight*(cam.aspect<1?.26:.48))
      back.y=T.MathUtils.lerp(back.y,.095,shoulderWeight)
      back.normalize()
      aim.addScaledVector(bridgeAim,release)
    }
    // Closing in on someone, or running after a body that was sent flying:
    // step off the player's shoulder so their own back never hides the rival.
    const ahead=rival?rival.p.clone().sub(me.p).setY(0).normalize():null
    const chasing=automatic&&!furnace&&!drag&&!reducedCamera.matches&&!passage(me.p.x,me.p.z)&&!inGarden(me.p)
      ?(1-T.MathUtils.smoothstep(range,7,11))*T.MathUtils.smoothstep(ahead.dot(facing()),.55,.85)*(1-ledge)*(1-vault):0
    if(flank<.04&&ahead){
      // Stay on the side of the pair the lens is on already.
      const over=(cam.position.x-me.p.x)*-ahead.z+(cam.position.z-me.p.z)*ahead.x
      if(Math.abs(over)>.2)flankSide=Math.sign(over)
    }
    flank=mixShot(flank,chasing,dt)
    const beside=flank*(1-duel)
    if(beside>.001&&ahead){
      back.addScaledVector(new V(-ahead.z,0,ahead.x),flankSide*.5*beside)
      back.y=T.MathUtils.lerp(back.y,.1,beside)
      back.normalize()
      const pair=me.p.clone().addScaledVector(ahead,Math.min(range*.5,2.4))
      pair.y+=1.2
      aim.lerp(pair,.75*beside)
    }
    // Let the tunnel frame the falls first. Rise above the exposed
    // span, then return to shoulder height on the central shelf.
    const crossing=me.p.z+221
    const reveal=elapsed>manualUntil&&!reducedCamera.matches&&!falling&&Math.abs(me.p.y-12)<.32
      ?(1-T.MathUtils.smoothstep(Math.abs(me.p.x-130),2.65,3.8))*
        T.MathUtils.smoothstep(crossing,4,13)*(1-T.MathUtils.smoothstep(crossing,16,24)):0
    craterView=frameCrater(craterView,reveal,dt)
    const sweep=craterView*(1-duel)**2*(1-crowd)
    if(sweep>.001){
      back.addScaledVector(new V(cos(yaw),0,sin(yaw)),.47*sweep)
      back.y+=.91*sweep
      back.normalize()
      aim.y-=.91*sweep
    }
    // Lower the eye along the boom, keeping the aim between the
    // fighters. Rail clearance and the head / sole fit run afterwards.
    if(duel>.001&&shot.lengthSq()>.1)back.lerp(shot.clone().add(new V(0,.025-.071*inside-.183*lowShot,0)),duel*.9).normalize()
    const lens=clearLens(back,rival,crowd>.001&&elapsed>manualUntil?crowd:0,dt)
    if(crowd>.001&&elapsed>manualUntil){
      back.y+=crowd*(.04+.22*lens)
      back.normalize()
    }
    if(falling){
      const lower=duel*.33*sin(PI*Math.max(me.fall,rival?.fall||0)/1.88)
      head.y-=lower;aim.y-=lower
    }
    const framing=1.32-.149*inside+.664*kickView+.21*clamp(range-1)
    let distance=T.MathUtils.lerp(cam.aspect<1?3.9:3.05,Math.max(framing,(2.02-.12*inside)/cam.aspect),duel)+duel*(crowd*.55+felled*(.3+.72*clamp(range-2.2,0,5)))+3.74*sweep+8.78*ledge+2.55*exterior-(cam.aspect<1?.35:.7)*beside
    // Keep the chase view for the first step out of a parked car.
    // Sweep the blended boom through the same walls as normal play.
    if(arrival){
      arrival.age+=dt
      const ray=arrival.eye.clone().sub(head)
      if(arrival.age>=.72||reducedCamera.matches||drag||range<3.6||ray.dot(back)<.3)arrival=null
      else{
        const weight=1-T.MathUtils.smoothstep(arrival.age,0,.72)
        distance=T.MathUtils.lerp(distance,ray.length(),weight)
        back.lerp(ray.normalize(),weight).normalize()
        aim.lerp(arrival.aim,weight)
      }
    }
    // Look across the rope instead of treating it as a full-height wall.
    // Ramp in as the camera comes around to the side of the bridge.
    const bridge=!me.swim&&duel>.001&&world.blocks.some(b=>b.rail&&
      Math.abs(head.x-b.x)<b.w+1.96&&Math.abs(head.z-b.z)<b.d+1.96)
    railLift=T.MathUtils.lerp(railLift,bridge?duel:0,1-Math.exp(-dt*12))
    if(railLift>.001){
      back.y=Math.max(back.y,.55*railLift)
      back.normalize()
    }
    // Search for an obstruction, then refine only the last interval.
    // The sampling step must never quantise a clear camera move.
    const test=new V()
    // Lower the sightline before the swimmer or the following camera
    // reaches a crossbeam. Keep the lens above the river surface.
    const inRiver=me.swim>.1&&me.water>0&&me.water!==poolLevel
    if(inRiver){
      let pitch=back.y
      for(let s=0;s<=distance+.5;s+=.5){
        const x=head.x+s*back.x,z=head.z+s*back.z
        if(!riverUnderpass(x,z))continue
        pitch=Math.min(pitch,(height(x,z)-.72-head.y)/Math.max(1,s+.5))
      }
      back.y=Math.max(0,pitch)
      back.normalize()
    }
    // Let the lens follow the slot between the steel walls. Blend
    // through the entrances and leave manual orbit under player control.
    const lane=freightPass(me.p.x,me.p.z,1.45)
    if(lane&&elapsed>manualUntil&&!drag&&!reducedCamera.matches&&!falling){
      const gap=Math.min(me.p.z-lane.start+4.25,lane.end+4.25-me.p.z)
      const weight=T.MathUtils.smoothstep(gap,0,1.72)*
        (1-T.MathUtils.smoothstep(Math.abs(me.p.x-lane.x),.74,1.12))
      const previousEnd=cam.position.z-head.z
      const sign=(Math.abs(back.z)<.55&&Math.abs(previousEnd)>.32?previousEnd:back.z)<0?-1:1
      const corridor=new V((lane.x-head.x)/Math.max(1,distance),.145,sign).normalize()
      back.lerp(corridor,weight).normalize()
      aim.x=T.MathUtils.lerp(aim.x,lane.x,weight*.76)
    }
    function clearAt(s,ray=back,margin=0){
      test.copy(head).addScaledVector(ray,s)
      if(freightPass(test.x,test.z,.22+margin))test.y=Math.min(test.y,2.77-margin)
      if(hotelArcade(test.x,test.z))test.y=Math.min(test.y,3.77)
      test.y=Math.min(test.y,valleyCeiling(test)-margin,pressCeiling(test.x,test.z)-margin)
      if(inRiver&&riverUnderpass(test.x,test.z)){
        const roof=height(test.x,test.z)-.56
        test.y=Math.min(test.y,roof-.15-margin)
        return test.y>=Math.max(me.water+.24,earth(test.x,test.z)+.16+margin)&&
          free(test,.22+margin,true,true,null,true)
      }
      if(passage(test.x,test.z)){
        test.y=T.MathUtils.clamp(test.y,section(test.z)+.39,section(test.z)+2.21)
      }
      const underside=spanUnderside(test.x,test.z,.22+margin)
      const under=underside!==Infinity&&test.y+.22+margin<underside
      if(!under&&underside!==Infinity&&test.y<(spanHeight(0,test.z)??underside+1.06)+.16+margin)return false
      const floor=under?groundBelowSpan(test.x,test.z):height(test.x,test.z)
      return free(test,.22+margin,railLift>.12,true,null,inRiver)&&test.y>=floor+.16+margin
    }
    // Keep manual orbit, throws and crowded exchanges under their
    // original camera rules. The full boom sweep below still runs on
    // every intermediate angle, even on the way back to profile.
    // Use a smaller automatic arc while walking. Only include the
    // opponent as the camera moves into the two-fighter composition.
    const pairView=T.MathUtils.smoothstep(duel,.28,.88)
    const canOrbit=elapsed>manualUntil&&!portal.gate.visible&&!ride.active&&!arrival
    const palmWeight=canOrbit&&!reducedCamera.matches&&!falling
      ?T.MathUtils.lerp(.66,1,pairView)*(1-crowd):0
    framePalms(head,back,distance,me.p,rival?.p,palmWeight,poseDt,(ray,reach)=>{
      if(world.rockRoom(head,ray,reach)<reach-.01)return false
      // Reject a palm detour that would force the boom through a thin
      // post or stair rail between the old three clearance samples.
      // Test the lens first, then use the same spacing as the final sweep.
      if(!clearAt(reach,ray,.03))return false
      for(let s=.16;s<reach;s+=.16)if(!clearAt(s,ray,.03))return false
      return true
    },pairView)
    const limit=world.rockRoom(head,back,distance)
    let room=0
    while(room<limit){
      let end=Math.min(limit,room+.16)
      if(clearAt(end)){room=end;continue}
      for(let i=0;i<5;i++){
        const mid=(room+end)*.5
        if(clearAt(mid))room=mid
        else end=mid
      }
      break
    }
    // Retract immediately at a wall. Dampen the return after passing it.
    boom=restoreBoom(boom,room,close?poseDt:dt,room<=boom)
    clearAt(boom)
    cam.position.copy(test)
    const soffit=spanUnderside(test.x,test.z,.22)
    const underDeck=test.y+.22<soffit
    if(duel>.15){
      const lift=(1-T.MathUtils.smoothstep(boom,.57,1.39))*T.MathUtils.smoothstep(duel,.15,.55)
      cam.position.y+=lift*Math.min(2.1,distance-boom)
    }
    // While orbiting beside a wall, the boom can retract inside a
    // fighter. Rise over the near shoulder and keep both torsos in view.
    if(duel<.95&&!passage(head.x,head.z)){
      const blocked=1-T.MathUtils.smoothstep(boom,.57,1.76)
      let clearance=blocked
      for(const actor of alive){
        if(actor===me||actor.down!=null)continue
        const d=Math.hypot(cam.position.x-actor.p.x,cam.position.z-actor.p.z)
        clearance=Math.max(clearance,1-T.MathUtils.smoothstep(d,.45,1.44))
      }
      clearance*=1-T.MathUtils.smoothstep(duel,.14,.95)
      if(clearance>.001){
        cam.position.y=Math.max(cam.position.y,head.y+2.18*clearance)
        const centre=head.clone()
        if(rival&&range<2.8)centre.addScaledVector(rival.p.clone().sub(me.p),.44)
        centre.y-=.18
        aim.lerp(centre,clearance)
      }
    }
    if(passage(cam.position.x,cam.position.z)){
      cam.position.y=Math.min(cam.position.y,section(cam.position.z)+2.21)
    }
    if(underTruss(cam.position)||inGarden(cam.position))cam.position.y=Math.min(3.95,cam.position.y)
    if(me.swim){
      const eyeWater=me.water===0?world.sea.swellHeight(cam.position.x,cam.position.z,time):me.water
      cam.position.y=Math.max(cam.position.y,eyeWater+.48,me.water+.63)
    }
    if(poolInset(cam.position.x,cam.position.z)>-.45)cam.position.y=Math.max(cam.position.y,poolLevel+.35)
    if(freightPass(cam.position.x,cam.position.z,.22))cam.position.y=Math.min(2.77,cam.position.y)
    if(hotelArcade(cam.position.x,cam.position.z))cam.position.y=Math.min(3.77,cam.position.y)
    if(!falling)cam.position.y=Math.min(cam.position.y,valleyCeiling(cam.position),pressCeiling(cam.position.x,cam.position.z))
    if(inRiver&&riverUnderpass(cam.position.x,cam.position.z)){
      cam.position.y=Math.min(cam.position.y,height(cam.position.x,cam.position.z)-.71)
    }
    if(underDeck)cam.position.y=Math.min(cam.position.y,soffit-.23)
    // One push during contact, then a smaller return. Time it on the
    // real clock so hit stop doesn't hold the camera off centre.
    const sinceHit=time-impactAt
    if(sinceHit<.28&&automatic&&!reducedCamera.matches){
      const kickback=sinceHit<.11?sin(PI*sinceHit/.11):-.23*sin(PI*(sinceHit-.11)/.17)
      aim.addScaledVector(impactAxis,kickback*cam.position.distanceTo(aim))
    }
    cam.lookAt(aim)
    if(bout||lastTwo())ringShot(poseDt,sinceHit,dt)
    else rattle(dt,aim)
    if(sinceHit>.075)$('hurt').style.boxShadow=''
    prepareBodyCover(alive)
    poseBatch.length=0
    for(const f of alive){
      f.bar.visible=state==='fight'&&f!==me&&f!==faced&&f.p.distanceTo(me.p)<8&&duel<.72
      if(!needsPose(f))continue
      poseBatch.push(f)
      brace(f)
      f.pose(elapsed,f.moving||0,cam,true)
    }
    for(const f of poseBatch)retractPunch(f)
    for(const f of poseBatch)f.align(cam)
    // Sample both rigs after the last blocking wrist has been aligned.
    for(const f of poseBatch)f.lightGuard(alive)
    // A recoil can come toward the lens on a slope. Reserve space over
    // the higher skull in camera coordinates, then ease back to the
    // standard composition so a jab chain doesn't bob the horizon.
    if(!ringView&&rival&&duel>.45&&elapsed>manualUntil&&!reducedCamera.matches){
      const inverse=cam.quaternion.clone().invert()
      // Frame the animated heads, including the near fighter's larger
      // apparent radius. Follow slow shifts and catch fast recoil at the edge.
      const heads=[me,rival].map(actor=>actor.targets.head.getWorldPosition(new V()))
      const blend=T.MathUtils.smoothstep(duel,.45,.78)
      // The boom can still be in the full guard position when a jab
      // lands. Transfer the framing constraint from the soles to the
      // gloves during extension. Carry it across the gap to the cross.
      const heldPunch=boxing&&punchPartner===rival?
        handView*punchArc*(1-handRelease)*(1-prepare):0
      const punchFit=Math.max(extension,heldPunch)*(1-crowd)*T.MathUtils.smoothstep(duel,.52,.85)*
        T.MathUtils.smoothstep(cam.aspect,1.21,1.64)*(1-T.MathUtils.smoothstep(range,1.34,1.78))
      const full=blend*(1-crowd)*T.MathUtils.smoothstep(kickView,.18,.81)*
        (1-T.MathUtils.smoothstep(punchFit,0,.92))
      const hands=Math.max(inside,punchFit)*(1-full)
      const zoomLimit=1.35+.23*hands
      // Compose for the approaching punch lens before tightening it.
      // At the base field of view a near brow can look comfortably
      // inside the frame yet force a pullback as soon as the jab lands.
      const tangent=Math.tan(cam.fov*PI/360)
      let portraitZoom=1+.24*hands
      const sideEdge=Math.atan(.87*cam.aspect*tangent/portraitZoom)
      let left=Infinity,right=-Infinity
      for(const head of heads){
        const p=head.clone().sub(cam.position).applyQuaternion(inverse)
        if(p.z>=-.28)continue
        const center=Math.atan2(p.x,-p.z)
        const radius=Math.asin((.16+.05*hands)/Math.hypot(p.x,p.z))
        left=Math.min(left,center-radius)
        right=Math.max(right,center+radius)
      }
      if(left<=right){
        // Follow faces through a combination. Let a wide hook use the
        // spare space first, then pan only enough to clear the glove.
        const faces=(left+right)*.5
        if(hands>0){
          const glove=new V()
          let outerLeft=left,outerRight=right
          for(const actor of [me,rival])for(const knuckle of actor.targets.knuckles??[]){
            knuckle.getWorldPosition(glove).sub(cam.position).applyQuaternion(inverse)
            if(glove.z>=-.28)continue
            const centre=Math.atan2(glove.x,-glove.z)
            const angle=Math.asin(.104/Math.hypot(glove.x,glove.z))
            outerLeft=Math.min(outerLeft,centre-angle)
            outerRight=Math.max(outerRight,centre+angle)
          }
          const weight=T.MathUtils.smoothstep(hands,0,.62)
          // Limit the correction to three degrees. Leave a larger
          // excursion to the lens fit instead of whipping the horizon.
          left-=Math.min(.052,left-outerLeft)*weight
          right+=Math.min(.052,outerRight-right)*weight
        }
        const mid=(left+right)*.5
        const slack=Math.max(0,sideEdge-(right-left)*.5)
        const follow=T.MathUtils.lerp(facePan,faces*.68,1-Math.exp(-poseDt*10))
        facePan=T.MathUtils.clamp(T.MathUtils.clamp(follow,mid-slack,mid+slack),-.38,.38)
        cam.rotateY(-facePan*blend)
        inverse.copy(cam.quaternion).invert()
      }else facePan=0
      // Compose the held guard and the kick through the same lens.
      // Use spare space on wide screens without chasing every knee
      // lift. Throws, crowded fights and portrait play keep their room.
      const kickRoom=full*T.MathUtils.smoothstep(cam.aspect,1.25,1.72)*
        (1-T.MathUtils.smoothstep(range,1.48,2.38))*
        (falling||me.attack?.kind==='f'||rival.attack?.kind==='f'?0:1)
      const kickZoom=1+.22*kickRoom
      const edge=Math.atan(.835*tangent/kickZoom)
      let highest=-Infinity,faceElevation=0,visibleFaces=0
      for(const top of heads){
        top.sub(cam.position).applyQuaternion(inverse)
        if(top.z>=-.28)continue
        // The visible top is tangent to the head, not directly above
        // its centre when the lens looks up from the near shoulder.
        const centre=Math.atan2(top.y,-top.z)
        const rim=centre+Math.asin(.21/Math.hypot(top.y,top.z))
        faceElevation+=centre
        visibleFaces++
        highest=Math.max(highest,rim)
      }
      // Move from the upper thighs to the waist during close boxing.
      // Measure each belt along the posed torso so a slip or a height
      // mismatch keeps the shorter fighter's weight transfer in view.
      let belt=Infinity
      if(hands>0&&visibleFaces===2){
        const hip=new V(),other=new V()
        const boxingFit=T.MathUtils.smoothstep(hands,.18,.72)
        for(const actor of [me,rival]){
          const [leftLeg,rightLeg]=actor.targets.legs
          leftLeg[0].getWorldPosition(hip).lerp(rightLeg[0].getWorldPosition(other),.5)
          hip.lerp(actor.targets.chest.getWorldPosition(other),.22*boxingFit)
          hip.y-=.088*(1-boxingFit)
          hip.sub(cam.position).applyQuaternion(inverse)
          if(hip.z<-.28)belt=Math.min(belt,Math.atan2(hip.y,-hip.z))
        }
        if(belt<highest){
          const span=Math.min(1.38,(highest-belt)*.5)
          const fit=T.MathUtils.clamp((.88+.044*boxingFit)*tangent/Math.tan(span),.89,zoomLimit)
          portraitZoom=T.MathUtils.lerp(1,fit,hands)
        }
      }
      // On short landscape displays the meters end about 65 CSS
      // pixels down. Reserve that corner only as a brow enters it.
      // Use the target lens so zooming in cannot chase its own fit.
      const openEdge=Math.atan(.835*tangent/portraitZoom)
      let browEdge=openEdge
      if(hands>0&&cam.aspect>1&&innerHeight<=500&&(low||innerWidth<=720)&&!$('hud').hidden){
        const bars=12+T.MathUtils.clamp(innerWidth*.23,112,182)
        const safe=Math.atan(Math.max(.48,1-146/innerHeight)*tangent/portraitZoom)
        for(const p of heads){
          if(p.z>=-.28)continue
          const x=innerWidth*.5+(p.x-.16)*innerHeight*.5*portraitZoom/(-p.z*tangent)
          const overlap=1-T.MathUtils.smoothstep(x,bars-12,bars+54)
          const rim=Math.atan2(p.y,-p.z)+Math.asin(.21/Math.hypot(p.y,p.z))
          // A taller rival in the open centre needs no extra margin.
          const limit=safe+highest-rim
          browEdge=Math.min(browEdge,T.MathUtils.lerp(openEdge,limit,overlap*hands))
        }
      }
      const wanted=T.MathUtils.clamp(highest-browEdge,0,.146)*blend
      headroom=Math.min(.146*blend,Math.max(wanted,headroom*Math.exp(-poseDt*2.75)))
      // Compose close exchanges from both animated faces. Let a slip
      // travel inside the upper third without dragging the camera down.
      // Keep the higher brow clear even when the other fighter ducks.
      let tilt=headroom,zoom=1
      if(hands>0&&visibleFaces===2){
        const low=Math.atan(.29*tangent/portraitZoom)
        const high=Math.atan(.46*tangent/portraitZoom)
        const mean=.5*faceElevation
        const shift=mean-T.MathUtils.clamp(mean,low,high)
        const room=T.MathUtils.clamp(highest-browEdge,-.069,.146)
        const centre=belt<highest?(highest+belt)*.5:shift
        const target=Math.max(room,T.MathUtils.clamp(T.MathUtils.lerp(shift,centre,.72),-.069,.095))
        faceTilt=T.MathUtils.lerp(faceTilt,target,1-Math.exp(-poseDt*5))
        tilt=T.MathUtils.lerp(headroom,Math.max(room,faceTilt),hands)
      }else faceTilt=0
      // A wall or uphill stance can move a planted foot closer to the
      // lens than either head. Fit the vertical arc after solving the legs.
      if(full>0&&Number.isFinite(highest)){
        const p=new V()
        let lowest=Infinity
        for(const actor of [me,rival])for(const foot of actor.targets.feet){
          if(!foot.valid)continue
          for(const point of [foot.rear,foot.front,foot.ankle]){
            if(!point)continue
            p.copy(point).sub(cam.position).applyQuaternion(inverse)
            if(p.z>=-.28)continue
            // Use the same boot volume above and below the sight
            // line as the final fit, including a toe toward the lens.
            const cuff=point===foot.ankle
            const y=p.y+(cuff?0:.05)
            const centre=Math.atan2(y,-p.z)
            const radius=Math.asin((cuff?.096:.105)/Math.hypot(y,p.z))
            lowest=Math.min(lowest,centre-radius)
            highest=Math.max(highest,centre+radius)
          }
        }
        if(Number.isFinite(lowest)){
          const middle=(highest+lowest)*.5
          // Allow a little vertical travel inside the frame so the
          // horizon stays still while a planted fighter bends the knees.
          const slack=Math.max(.015*kickRoom,edge-(highest-lowest)*.5)
          const fit=T.MathUtils.clamp(headroom,middle-slack,middle+slack)
          tilt=T.MathUtils.lerp(tilt,T.MathUtils.clamp(fit,-.17,.17),full)
          // Leave a margin for the next step. A crouch can never
          // draw the camera closer than its standing composition.
          const half=Math.min(1.38,Math.max(highest-tilt,tilt-lowest))
          const extent=Math.max(Math.tan(half),.001)
          const fill=.91+.033*kickRoom
          zoom=T.MathUtils.lerp(1,T.MathUtils.clamp(fill*tangent/extent,.79,kickZoom),full)
        }
      }
      cam.rotateX(tilt)
      // Pitch changes the apparent width of a boot near the lens.
      // Reproject after tilting, including both ends of each sole.
      // Use the tangent to each joint sphere so an off-axis glove
      // stays in frame even when its centre is still well inside.
      // A jab can start while the camera is still backing the guard.
      // Allow extra optical reach only where the animated joints fit.
      let ceiling=zoomLimit
      if(blend>0){
        inverse.copy(cam.quaternion).invert()
        const p=new V()
        function extent(offset,radius){
          const depth=-p.z
          const base=depth*depth-radius*radius
          return (Math.abs(offset)*depth+radius*Math.sqrt(base+offset*offset))/base
        }
        function reserve(point,radius,amount){
          p.copy(point).sub(cam.position).applyQuaternion(inverse)
          if(p.z>=-.28)return
          const reach=Math.max(extent(p.y,radius),extent(p.x,radius)/cam.aspect)
          const fit=T.MathUtils.clamp(.965*tangent/reach,.79,zoomLimit)
          ceiling=Math.min(ceiling,T.MathUtils.lerp(zoomLimit,fit,amount))
        }
        const joint=new V()
        for(const actor of [me,rival]){
          reserve(actor.targets.head.getWorldPosition(joint),.21,blend)
          const upper=blend*(1-full)
          if(upper>0)reserve(actor.targets.chest.getWorldPosition(joint),.18,upper)
          // The rear glove can be the widest point in a counter-swing.
          for(const arm of actor.targets.arms)reserve(arm[2].getWorldPosition(joint),.155,blend)
          // A folded shin can put the knee closer to the lens than
          // either boot. Also cover the balancing elbow on a roundhouse.
          if(full>0&&leg){
            for(const chain of actor.targets.legs)reserve(chain[1].getWorldPosition(joint),.126,full)
            for(const arm of actor.targets.arms)reserve(arm[1].getWorldPosition(joint),.103,full)
          }
          if(hands>0)for(const knuckle of actor.targets.knuckles??[]){
            reserve(knuckle.getWorldPosition(joint),.104,blend*T.MathUtils.smoothstep(hands,0,.62))
          }
          if(full>0)for(const foot of actor.targets.feet){
            if(!foot.valid)continue
            // A turned sole can face the camera with the ankle above
            // both pads. Keep the cuff inside the same frame.
            if(foot.ankle)reserve(joint.copy(foot.ankle),.096,full)
            for(const point of [foot.rear,foot.front]){
              joint.copy(point)
              joint.y+=.05
              reserve(joint,.105,full)
            }
          }
        }
        if(!wide&&(zoom>=1||punchFit>0)){
          const closeFit=Math.min(portraitZoom,Math.max(1,.94*ceiling))
          // A small residual foot-fit correction below 1 must not
          // switch off the close lens for the whole opening strike.
          if(zoom<1)zoom=T.MathUtils.lerp(zoom,closeFit,punchFit*(1-full))
          else zoom=closeFit<1?T.MathUtils.lerp(closeFit,zoom,full):Math.max(zoom,closeFit)
        }
      }
      // Ease out of the punch close-up as the knee rises. Only a
      // framing constraint should force an immediate change of lens.
      const targetZoom=Math.min(zoom,ceiling)
      const rate=targetZoom<cam.zoom?14:4.8+3.6*hands+7*punchFit
      const ease=T.MathUtils.lerp(cam.zoom,targetZoom,1-Math.exp(-poseDt*rate))
      shotZoom(Math.abs(targetZoom-ease)<.0005?targetZoom:Math.min(ease,ceiling))
    }else{
      headroom=facePan=faceTilt=0
      // Releasing target lock mid-kick can leave the lens wide for
      // a moment. Restore the normal field of view at the same rate
      // as the landing instead of snapping back at the lock threshold.
      const restore=ringView?0:(1-cam.zoom)*Math.exp(-dt*4.8)
      shotZoom(reducedCamera.matches||Math.abs(restore)<.0005?1:1-restore)
    }
    if(ride.active){
      shotZoom(1)
      ride.camera(cam,me.p,dt,!!drag,input.has('b')||input.has('v'))
    }
    if(state==='fight')introShot()
    if(aftermath&&state==='fight')savourShot(dt)
    if(state==='fight')hearFeet(poseDt)
    if(state==='fight')impactFrame()
    if(state==='fight')hud()
  }else if(state==='fight'&&descent){
    scree.update(dt,true)
    // The fly-in bypasses the normal duel camera. Keep both fighters
    // visible through the last crowns before returning control.
    const rival=nearest(me)
    if(rival)sightRival=revealRival(rival,me.p.distanceTo(rival.p))
  }else if(state==='finish'){
    const other=finish.winner===me?finish.loser:finish.winner
    sightRival=other
    opponentSight.value.set(other.p.x,other.p.y+(other.down!=null ? .45 : 1.22),other.p.z,1)
    strideTime=finishPose(finish.replay?0:dt)
  }else if(state==='map'){
    atlas.render(time)
  }else if(state==='menu'&&showing){
    openingShot(dt)
  }else if(state==='menu'){
    const pair=poser!==me,tall=cam.aspect<1
    const from=openingExit?cam.position.clone():null
    const orientation=openingExit?cam.quaternion.clone():null
    const distance=tall?pair?5.3:3.7:pair?3:2.5
    const aim=me.p.y+(tall?.42:pair?.78:.86)
    menuCamera(distance,sin(time*.24)*.2-.1,me.p.y+1.12+sin(time*.42)*.05,pair&&!tall&&cam.aspect<2?-.3:0,aim)
    if(openingExit){
      $('world').style.opacity=''
      openingExit=still?0:Math.max(0,openingExit-dt*1.6)
      const retain=Math.exp(-7*dt)*Math.min(1,openingExit*5)
      cam.position.lerp(from,retain)
      cam.quaternion.slerp(orientation,retain)
    }
    showOff(dt)
    parade()
    if(pair)stands.load()
    me.bar.visible=poser.bar.visible=false
    me.pose(time,0,cam)
    if(pair)poser.pose(time+3.1,0,cam)
  }else if(crown!=null){
    // Circle the champion while the crowd keeps roaring.
    const before=crown
    crown+=dt;hero.cheer+=dt
    shotZoom(1)
    heroCamera(crown,reducedCamera.matches?0:sin(crown*.22))
    if(Math.floor(before/3.1)!==Math.floor(crown/3.1))stands.react(1)
    for(const f of new Set([hero,...alive])){
      f.bar.visible=false
      f.pose(time+f.id,0,cam)
    }
  }
  for(const f of roster){
    if(f.down==null||!f.root.visible)continue
    const finalFall=state==='finish'&&f===finish.loser
    // Keep the solved contact pose for the frame that ended the fight.
    if(finalFall&&finish.age===0)continue
    const step=finalFall?strideTime:dt
    if(f.sprawl){
      // Keep the fighter's spot under the body for the camera and grass.
      const next=f.p.clone().set(f.sprawl.x,0,f.sprawl.z)
      if(free(next,.31)&&!molten(next.x,next.z)&&!inLake(next.x,next.z))f.p.set(next.x,height(next.x,next.z),next.z)
    }
    f.down+=step
    brace(f)
    if(f.down>6)f.root.visible=false
    else f.pose(elapsed+f.down+(finalFall?finish.snap:0),0,cam)
  }
  if(state==='finish'&&finish.age>0){
    if(!finish.replay&&finish.landed!=null&&finish.age>finish.landed+slamCut+.1&&finish.replayed==null&&(!bout||bout.last))rewind()
    if(finish.replay)strideTime=replayShot(dt)
    if(!finish.replay)finishShot(dt)
  }
  if(state==='finish'&&finish?.lean&&!finish.replay)cam.rotateZ(finish.lean*(finish.tip??=Math.random()<.5?-1:1))
  for(const f of roster){
    if(f.splat)pin(f)
    if(f.slam)hitWall(f)
  }
  if(pendingFalls.size)soundLandings()
  {
    const cast=state==='finish'?[finish?.loser]:ringView&&state==='fight'?ringView:[me],middle=new V()
    for(const f of cast)middle.add(f?.sprawl??f?.p??me.p)
    props.update(state==='fight'||state==='finish'?strideTime:dt,cam.position,middle.divideScalar(cast.length),me.preview)
  }
  if(state==='fight')film.record(me,faced,strideTime)
  else if(state==='finish'&&!finish.replay&&finish.replayed==null)film.record(...finish.cast,strideTime)
  // Both run on fight time, so they hang with a landed blow.
  if(state==='fight'||state==='finish'){
    turf.update(strideTime);drawn.update(strideTime,dt,cam)
  }else if(state==='menu'&&!showing||crown!=null)drawn.update(dt,dt,cam)
  else drawn.clear()
  ride.shadeTyres?.(cam.position,state==='fight'||state==='finish')
  const here=bout&&state!=='menu'&&state!=='map'?stages[stageAt(me.p.x,me.p.z)]:null
  world.setMood(here?.[5]??'')
  if(here?.[5]==='lake'||here?.[5]==='quay')wade(here[1],height(here[1],here[2]),here[2],[me,sightRival],dt,here[5]==='quay')
  else drain()
  world.animate(time,dt,cam.position,state==='menu',me,state==='fight'?radius:initialWall,state==='fight'?alive:[],state==='map'?atlas.shadow:null,strideTime,bagSound,strokeSound)
  if(state==='fight'||state==='finish'){
    trackPalmPose(me,0)
    if(sightRival?.root.visible)trackPalmPose(sightRival,12)
    else opponentSight.value.w=0
  }
  // A closing wall can push either fighter into a shelf after the
  // movement pass. Reveal their poses only during that obstruction.
  const inRock=actor=>actor&&world.coastRocks.blocked(actor.p.x,actor.p.z,.34,terrainLevel)
  const playing=state==='fight'||state==='finish'
  const filmed=ringView&&(state==='fight'?ringView:state==='finish'?finish?.cast:null)
  if(filmed)cut.update(cam,filmed,dt)
  else if(state!=='map')cut.clear(cam)
  palmNear.value=state==='map'||filmed?cam.near:0
  if(playing&&ride.active&&ride.sightline)ride.sightline(cam,vehicleView.value,vehicleBounds.value)
  else vehicleBounds.value.setScalar(0)
  shelfShadows(palmPose.value,playing?me:null,playing?sightRival:null)
  const reveal=playing&&(inRock(me)||inRock(sightRival))
  for(const tree of foreground){
    const u=tree.material.userData
    // The branch cutoff applies to woodland only. The palm shader
    // keeps every crown in the map orbit.
    u.flyover.value=state==='map'?(atlas.shadow.branchClearance??(cam.near>1?cam.near+7.8:0)):0
    const active=tree.userData.cliff?reveal:playing
    u.sight.value.set(me.p.x,me.p.y+(me.fall||me.down!=null ? .51 : 1.22),me.p.z,active?1:0)
  }
  if(ringView||crown!=null||roll?.posing)studioLight.value.set(.2,.42)
  // In a battle royale they come up as two fighters close in.
  else studioLight.value.set(.17,.34).multiplyScalar(state==='fight'&&!ride.active?Math.max(duel,.75*flank):0)
  drawFence(state==='menu'?initialWall:radius,cam.position,time,state==='menu'?0:elapsed)
  portal.draw(cam,time)
  mix?.stands(stands.active?state==='finish'||crown!=null?.5:.2:0)
  mix?.music(tuneless?null:tune(),mood())
  if(stands.active){
    const [one,two]=crown==null?finish?.cast??alive:[hero,hero]
    if(two)stands.update(dt,time,ringCentre.copy(one.p).lerp(two.p,state==='finish'?0:.5),cam.position)
  }
  const focus=state==='map'?250:state==='menu'?1.65:closeUp||(ringView&&state==='fight'?profile.focus:crown!=null?cam.position.distanceTo(hero.p):cam.position.distanceTo(me.p)+8*(1-duel))
  const ending=state==='finish'
  if(state==='fight')inside.prepare(me,cam)
  pen.update(state==='fight'||ending?strideTime:dt,cam.position,ending?finish.focus??focus:focus,time)
  if(unfaced&&(ringView||crown!=null)){mat.face(cam.position);unfaced=false}
  lawn.update(cam.position,time,state==='map'?[]:roster,state==='map')
  faced=state==='fight'&&!ride.active?subject(me):null
  panel.update(state==='fight'?me:null,faced,elapsed,styles,single()||!!roll)
  online.draw(cam,dt)
  cam.updateMatrixWorld()
  fury.update(dt)
  const aside=[]
  if(closeup?.rival?.root.visible)aside.push(closeup.rival.root)
  // In a crowd, somebody else's back must not cover the player's own fight.
  if(state==='fight'&&!single())for(const f of alive){
    if(f===me||f===faced||!f.root.visible||ride.active)continue
    const reach=Math.hypot(f.p.x-cam.position.x,f.p.y+1.2-cam.position.y,f.p.z-cam.position.z)
    f.tooClose=reach<(f.tooClose?1.75:1.4)
    if(f.tooClose)aside.push(f.root)
  }
  for(const root of aside)root.visible=false
  draw(scene,ending?finish.focus??focus:focus,time,state==='menu',
    ending?finish.cast:state==='fight'?alive:[],ending?strideTime:dt)
  for(const root of aside)root.visible=true
  if(finish?.replay)film.restore()
  if((state==='fight'||state==='menu')&&document.body.hasAttribute('data-awaiting-match')){
    document.body.removeAttribute('data-awaiting-match')
    performance.mark('island-first-match-frame')
    document.dispatchEvent(new Event('island:first-frame'))
  }
}
const pace={from:0,frames:0,before:0,settled:false}
function holdPace(now){
  if(pace.settled||document.hidden||state!=='fight'){pace.from=0;return}
  if(!pace.from||now-pace.last>400){pace.from=now;pace.frames=0}
  pace.last=now
  if(++pace.frames<90)return
  const frame=(now-pace.from)/pace.frames
  pace.from=0
  if(pace.before&&frame>pace.before*.95){
    // Fewer pixels made no difference, so something else sets the pace.
    sharpness=Math.min(1,sharpness/.82);pace.settled=true;resize()
  }else if(frame>25&&sharpness>.7){
    pace.before=frame;sharpness*=.82;resize()
  }else pace.settled=pace.before>0
}
// Resizing empties the canvas, so do it just before drawing.
renderer.setAnimationLoop(now=>{holdPace(now);render(now)})
