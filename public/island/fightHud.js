// Meter, hit counter and callouts. Text always goes in as text because
// online names come from other players.
const make=(tag,id,parent)=>{
  const o=document.createElement(tag)
  o.id=id
  parent.append(o)
  return o
}
export function fightHud(low){
  const $=id=>document.getElementById(id),hud=$('hud')
  const special=make('div','special',$('bars'))
  const fill=make('i','specialFill',special),label=make('span','specialName',special)
  const rival=make('div','rival',hud)
  const rivalName=make('span','rivalName',rival),rivalBar=make('div','rivalBar',rival)
  const rivalTrail=make('i','rivalTrail',rivalBar),rivalFill=make('i','rivalFill',rivalBar)
  const chain=make('div','chain',hud),shout=make('div','shout',hud)
  const school=make('small','school',$('choose'))
  let trail=100,shown=null,chainTimer,shoutTimer,last=0
  const pop=(o,text,tone,time)=>{
    o.textContent=text
    o.dataset.tone=tone
    o.classList.remove('pop')
    void o.offsetWidth
    o.classList.add('pop')
    return setTimeout(()=>o.classList.remove('pop'),time)
  }
  return {
    style(s){school.textContent=s.school+' • '+s.special.name},
    call(name,mine){
      clearTimeout(shoutTimer)
      shoutTimer=pop(shout,name,mine?'mine':'theirs',950)
    },
    hit({mine,damage,guard,parry,counter,special,streak}){
      if(parry){clearTimeout(shoutTimer);shoutTimer=pop(shout,mine?'Parried':'Parry','parry',760)}
      else if(counter&&!special){clearTimeout(shoutTimer);shoutTimer=pop(shout,mine?'Counter':'Countered',mine?'mine':'theirs',700)}
      if(mine&&!guard){
        clearTimeout(chainTimer)
        chainTimer=pop(chain,(streak>1?streak+' hits  ':'')+'−'+damage,special?'special':'hit',1150)
      }
    },
    update(me,target,elapsed,styles,names){
      if(!me){rival.hidden=true;return}
      const now=performance.now(),dt=Math.min(.1,(now-last)*.001)
      last=now
      fill.style.transform='scaleX('+me.hype/100+')'
      special.classList.toggle('full',me.hype>=100)
      label.textContent=(me.hype>=100?(low?'':'X  /  '):'')+styles[me.id].special.name
      const near=target&&target.hp>0&&target.p.distanceToSquared(me.p)<49
      rival.hidden=!near
      if(!near)return
      if(shown!==target){shown=target;trail=target.hp}
      trail=Math.max(target.hp,trail-dt*46)
      rivalName.textContent=(target.label||styles[target.id].name)+'  /  '+styles[target.id].school
      rivalFill.style.transform='scaleX('+Math.max(0,target.hp)/100+')'
      rivalTrail.style.transform='scaleX('+Math.max(0,trail)/100+')'
    }
  }
}
