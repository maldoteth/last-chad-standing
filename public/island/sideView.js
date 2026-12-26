import * as T from 'three'

// The camera for a one on one: a steady view from the side that keeps both
// fighters head to toe in frame, opens up as they part and turns with them
// as they circle. It looks for a clear spot rather than backing into a wall.
const {lerp,clamp,smoothstep}=T.MathUtils
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const tries=[0,.22,-.22,.44,-.44,.68,-.68,.95,-.95]

export function sideView({height,open}){
  const mid=new T.Vector3(),aim=new T.Vector3(),spot=new T.Vector3(),eye=new T.Vector3()
  let angle=0,reach=4,swing=0,wanted=0,look=0,steer=0,orbit=0,push=0,wait=0,room=Infinity,fresh=true,side=1,span=0,drift=0,tilt=0,stack=0,dive=0
  // The pair from end to end as the camera sees them, a body on the
  // ground included, and how far the highest head and lowest foot are
  // from the middle of a pair on level ground.
  const joint=new T.Vector3()
  function extent(pair,a){
    let low=Infinity,high=-Infinity,floor=Infinity,top=-Infinity
    for(const f of pair)for(const bone of [f.targets.head,f.targets.chest,f.targets.legs[0][2],f.targets.legs[1][2]]){
      bone.getWorldPosition(joint)
      const near=(joint.x-mid.x)*Math.sin(a)+(joint.z-mid.z)*Math.cos(a)
      const x=((joint.x-mid.x)*Math.cos(a)-(joint.z-mid.z)*Math.sin(a))*reach/Math.max(.8,reach-near)
      low=Math.min(low,x);high=Math.max(high,x)
      floor=Math.min(floor,joint.y-mid.y);top=Math.max(top,joint.y-mid.y)
      // Whoever stands nearer looks taller, ears and hat included.
      if(bone===f.targets.head)top=Math.max(top,1+(joint.y+Math.max(0,f.targets.crown-.21)-mid.y-1)*reach/Math.max(.8,reach-near))
    }
    return [low,high,Math.min(0,floor),Math.max(1.72,top)]
  }
  // How far the ground lets the camera back away from the fighters.
  function clearance(a,far){
    for(let s=1;s<=far;s+=.45)
      if(height(mid.x+Math.sin(a)*s,mid.z+Math.cos(a)*s)>mid.y+.75)return s-.45
    return far
  }
  // Things close in front of the pair hide them. Anything nearer the lens
  // is cut away, so it doesn't count.
  function hidden(pair,a){
    let n=0
    for(const f of pair)for(const s of [.55,.95,1.35]){
      spot.set(f.p.x+Math.sin(a)*s,f.p.y+1.05,f.p.z+Math.cos(a)*s)
      if(!open(spot))n++
    }
    return n
  }
  return {
    p:new T.Vector3(),aim,
    // Which way "up" on the stick points: across the line between the two,
    // or away from the camera where it stands behind the shoulder.
    get heading(){return -steer},
    get side(){return side},
    get focus(){return this.p.distanceTo(aim)},
    reset(){fresh=true;orbit=swing=wanted=push=wait=dive=0;room=Infinity},
    turn(dx){orbit=clamp(orbit+dx,-1.3,1.3)},
    // dt is fight time, so the shot holds still with a landed blow. A swoop
    // drops low and round to face whoever is letting go: 1 the player, -1 the
    // rival. It ends on a cut.
    update(me,other,cam,dt,{drama=0,free=false,cut=false,swoop=0}){
      fresh||=cut
      const back=!swoop&&dive
      const dx=other.p.x-me.p.x,dz=other.p.z-me.p.z,gap=Math.hypot(dx,dz)
      const tall=smoothstep(-cam.aspect,-1.3,-.6)
      const ease=rate=>fresh?1:1-Math.exp(-dt*rate)
      spot.set((me.p.x+other.p.x)/2,(me.p.y+other.p.y)/2,(me.p.z+other.p.z)/2)
      if(fresh)mid.copy(spot)
      else mid.set(lerp(mid.x,spot.x,ease(9)),lerp(mid.y,spot.y,ease(5)),lerp(mid.z,spot.z,ease(9)))
      // Stand on whichever side of the pair the camera already is.
      if(gap>.35){
        const line=Math.atan2(dx,dz)
        // Open with the player on the left, like their health bar.
        const view=a=>clearance(a,5)-hidden([me,other],a)
        if(fresh)side=view(line-Math.PI/2)+1.5<view(line+Math.PI/2)?-1:1
        let across=line-side*Math.PI/2
        if(!fresh&&Math.cos(across-look)<0)across+=Math.PI
        look=wrap(across)
      }
      // Upright screens look past the player's shoulder to fit the pair.
      const left=Math.cos(look)*dx-Math.sin(look)*dz>0?1:-1
      const lean=-left*lerp(.13,.96,tall)
      steer=look+lean*tall
      dive=back||fresh?0:lerp(dive,swoop,1-Math.exp(-dt*11))
      const low=Math.abs(dive)
      const lead=look+lean+left*dive*.62*(1-tall)
      if(!free)orbit*=Math.exp(-dt*2.6)
      push=lerp(push,drama,1-Math.exp(-dt*(drama>push?7:3)))
      const tangent=Math.tan(cam.fov*Math.PI/360)
      const [near,high,floor,top]=extent([me,other],fresh||back?lead:angle)
      const width=high-near+lerp(.96,.42,tall)
      span=fresh?width:lerp(span,width,ease(width>span?10:1.6))
      // Someone sent flying takes the shot with them, arms and all.
      const thrown=me.hurled||other.hurled
      drift=back?(near+high)/2:lerp(drift,(near+high)/2,ease(thrown?8:lerp(3,9,tall)))
      // On a slope one stands above the other: rise and step back for both.
      tilt=fresh?(floor+top-1.72)/2:lerp(tilt,(floor+top-1.72)/2,ease(6))
      // A body on the ground reaches toward the lens, so leave it room.
      const lying=me.fall>0||other.fall>0?.34*(1-tall):0
      // The health bars fill more of a short screen. Keep heads below them.
      const bars=(1-tall)*clamp(104/innerHeight-.1,0,.09)
      const rows=(top-floor+lerp(.6,1.02,tall)+lying)*(1+bars)
      stack=fresh?rows:lerp(stack,rows,ease(rows>stack?8:2))
      const far=clamp(Math.max(lerp(2.24,2.6,tall),stack,span/cam.aspect)/2/tangent,1.8,8.5)
      // Look again a few times a second and prefer to stay put.
      if((wait-=dt)<=0||fresh){
        wait=.12
        let best=-Infinity
        for(const t of tries){
          const a=lead+t,run=clearance(a,far+.3)
          const score=run/far*3-hidden([me,other],a)*.55-Math.abs(t)*.8-Math.abs(t-wanted)*.35
          if(score>best){best=score;wanted=t;room=run}
        }
      }
      swing=lerp(swing,wanted,ease(3.2))
      const goal=lead+swing+orbit
      // Come round briskly, never in a whip.
      const turn=wrap(goal-angle)*ease(5.5),most=2.8*dt
      angle=fresh||back?goal:angle+clamp(turn,-most,most)
      const distance=Math.max(1.7,Math.min(far,room-.25))*(1-.15*push)*(1+.04*low)
      reach=fresh||back?distance:lerp(reach,distance,ease(distance<reach?5:7))
      // A body thrown across the ring outruns that, so back off at once.
      const fit=Math.min((Math.max(high-drift,drift-near)+(thrown?.55:.32))/tangent/cam.aspect,8.5)
      if(fit>reach)reach=Math.max(reach,lerp(reach,Math.min(fit,clearance(angle,fit+.25)-.25),ease(26)))
      eye.set(mid.x+Math.sin(angle)*reach,0,mid.z+Math.cos(angle)*reach)
      eye.y=Math.max(mid.y+lerp(.96,1.12,tall)+.02*reach+tilt-.38*low,height(eye.x,eye.z)+.42)
      const slide=[Math.cos(angle)*drift,-Math.sin(angle)*drift]
      eye.x+=slide[0];eye.z+=slide[1]
      aim.set(mid.x+slide[0],mid.y+lerp(.97,.6,tall)+tilt+.13*low+stack*bars/2+.07*push*(1-tall),mid.z+slide[1])
      this.p.copy(eye)
      cam.position.copy(eye)
      fresh=false
      return aim
    }
  }
}
