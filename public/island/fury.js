import {Vector3} from 'three'
import {blaze,bodies,burst,flare} from './lens.js'

// Impact frames for the biggest moments of a fight. The scenery drops away,
// lines rush out of the point of contact for a blink, and the body that was
// struck turns into a drawing of itself. Everything runs on the real clock, so
// it plays through a frozen hit.
const smooth=(x,a,b)=>{const u=Math.min(1,Math.max(0,(x-a)/(b-a)));return u*u*(3-2*u)}
export function impactFrames(cam){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const at=new Vector3(),spot=new Vector3()
  let age=9,life=0,power=0,glow=0,shine=0,rays=false,struck=null,other=null,seed=0
  return {
    // dim is how far the scenery drops away and hold for how long. Below full
    // strength the flash stays around the point of contact.
    show(f,rival,point,{dim=0,lines=false,hold=.2,flash=1,hue=null}={}){
      if(reduced.matches)return
      struck=f;other=rival
      if(flash>=1||!point)flare.value.w=0
      else if(flash&&(glow<.3||flare.value.w))flare.value.set(point.x,point.y,point.z,.16+.3*flash)
      glow=Math.max(glow*.5,flash&&Math.min(1,flash+.45));shine=flash>=1?.085:.02
      if(!dim)return
      if(point)at.copy(point)
      else f.targets.chest.getWorldPosition(at)
      age=0;life=hold;power=dim;rays=lines;seed=(seed+7)%53
      if(hue)burst.hue.value.set(hue.r,hue.g,hue.b,1)
      else burst.hue.value.w=0
    },
    clear(){power=glow=0;burst.value.z=blaze.value=0},
    update(dt){
      if(!power&&!glow)return
      age+=dt
      // Held for two pictures, then gone at once.
      if((shine-=dt)<0)glow*=Math.exp(-dt*24)
      if(glow<.02)glow=0
      blaze.value=glow
      const left=power*(1-smooth(age,life,life+.3))
      if(age>life+.3)power=0
      spot.copy(at).project(cam)
      burst.value.set(spot.x*.5+.5,spot.y*.5+.5,spot.z<1?left:0,seed)
      burst.rush.value=age
      // A few pictures of lines, never a wall of them.
      burst.rays.value=rays?1-smooth(age,.07,.15):0
      ;[struck,other].forEach((f,i)=>{
        if(!f){bodies.value[i].set(0,-99,0,0);return}
        f.targets.chest.getWorldPosition(spot)
        bodies.value[i].set(spot.x,spot.y,spot.z,f.p.y)
      })
    }
  }
}
