import {Vector3} from 'three'
import {blaze,bodies,burst,flare,sear,weapon} from './lens.js'

// The biggest moments of a fight. A light goes off where the blow lands, the air
// is pushed outward in a ring and the scenery drops away in a rush. Everything
// runs on the real clock, so it plays through a frozen hit.
const smooth=(x,a,b)=>{const u=Math.min(1,Math.max(0,(x-a)/(b-a)));return u*u*(3-2*u)}
export function impactFrames(cam){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const at=new Vector3(),spot=new Vector3()
  let age=9,life=0,power=0,glow=0,shine=0,white=0,push=0,struck=null,other=null,joints=null
  return {
    // Dim is how far the scenery drops away and hold for how long. Below full
    // strength the light stays close to the point of contact.
    show(f,rival,point,{dim=0,wave=false,hold=.2,flash=1,white:burn=false,by=null,hue=null}={}){
      if(reduced.matches)return
      struck=f;other=rival;joints=by
      if(point)at.copy(point)
      else f.targets.chest.getWorldPosition(at)
      if(flash&&(glow<.3||flash>=1)){
        flare.value.set(at.x,at.y,at.z,.3+.75*flash)
        glow=Math.min(1,flash+.35);shine=flash>=1?.075:.02
      }
      if(burn)white=.05
      if(hue)burst.hue.value.set(hue.r,hue.g,hue.b,1)
      else burst.hue.value.w=0
      if(!dim)return
      age=0;life=hold;power=dim;push=wave?.045*dim:0
    },
    clear(){power=glow=white=0;burst.value.z=burst.wave.value=blaze.value=sear.value=0},
    update(dt){
      if(!power&&!glow)return
      age+=dt
      // Held for a few pictures, then gone at once.
      if((shine-=dt)<0)glow*=Math.exp(-dt*19)
      if(glow<.02)glow=0
      blaze.value=glow
      sear.value=(white-=dt)>0?.92:0
      const left=power*(1-smooth(age,life,life+.3))
      if(age>life+.3)power=0
      spot.copy(at).project(cam)
      burst.value.set(spot.x*.5+.5,spot.y*.5+.5,spot.z<1?left:0,0)
      burst.rush.value=age
      burst.wave.value=power&&spot.z<1?push*Math.exp(-age*6.5):0
      weapon.value.forEach((v,i)=>joints?joints[i].getWorldPosition(v):v.set(0,-99,0))
      ;[struck,other].forEach((f,i)=>{
        if(!f){bodies.value[i].set(0,-99,0,0);return}
        f.targets.chest.getWorldPosition(spot)
        bodies.value[i].set(spot.x,spot.y,spot.z,f.p.y)
      })
    }
  }
}
