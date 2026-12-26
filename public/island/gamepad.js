// Standard controllers. Face buttons strike, the shoulders guard, sprint
// and fire the special, both sticks work the feet and the camera.
const strikes={0:'v',1:'f',2:'j',3:'k',5:'x',8:'q',9:'escape'}
const holds={4:'c',6:'c',7:'shift'}
export function gamepad({press,release,steer,look}){
  const held=new Set()
  let pad=null,moved=false,active=false
  const dead=(x,y)=>{
    const l=Math.hypot(x,y)
    return l<.18?[0,0]:[x/l*Math.min(1,(l-.18)/.74),y/l*Math.min(1,(l-.18)/.74)]
  }
  addEventListener('gamepadconnected',()=>{active=true})
  return {
    // Whether a controller is what the player holds.
    get held(){return active&&!!pad},
    poll(dt){
      if(!active)return
      pad=Array.from(navigator.getGamepads?.()??[]).find(p=>p?.connected&&p.mapping==='standard')
      if(!pad)return
      for(const [table,once] of [[strikes,true],[holds,false]])for(const [i,key] of Object.entries(table)){
        const down=pad.buttons[i]?.pressed,name=i+key
        if(down&&!held.has(name)){held.add(name);press(key,once)}
        else if(!down&&held.delete(name))release(key)
      }
      const [x,z]=dead(pad.axes[0],pad.axes[1]),[lx,ly]=dead(pad.axes[2],pad.axes[3])
      // Hand the stick back only after this pad has used it, so touch
      // and keyboard play never fight a resting controller.
      if(x||z||moved)steer(x,z)
      moved=!!(x||z)
      if(lx||ly)look(lx*dt,ly*dt)
    },
    // Short, strength-scaled shake on phones and controllers.
    rumble(strength,time){
      if(pad?.vibrationActuator)pad.vibrationActuator.playEffect?.('dual-rumble',
        {duration:time,strongMagnitude:strength,weakMagnitude:strength*.6}).catch(()=>{})
      else if(matchMedia('(pointer:coarse)').matches)navigator.vibrate?.(Math.round(time*(.3+.5*strength)))
    }
  }
}
