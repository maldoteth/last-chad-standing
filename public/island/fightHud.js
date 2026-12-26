// Fighter plates, hit counter, callouts and touch pads. Text always goes
// in as text because online names come from other players.
const make=(tag,id,parent)=>{
  const o=document.createElement(tag)
  if(id)o.id=id
  parent.append(o)
  return o
}
const glyphs={
  j:'M6 10V8.4a1.9 1.9 0 0 1 3.7-.5 1.9 1.9 0 0 1 3.6 0 1.9 1.9 0 0 1 3.6.4A1.7 1.7 0 0 1 20 9.6V14a6 6 0 0 1-6 6h-3.4a5.6 5.6 0 0 1-4.3-2l-2-2.6a1.9 1.9 0 0 1 2.6-2.7L8.6 14M9.7 8.3V11M13.3 8.3V11M16.9 8.6V11',
  k:'M8 3v7.5l-3.6 5.7a2.3 2.3 0 0 0 1.9 3.6h12.2a2 2 0 0 0 .8-3.8L14 13.5V3M8 7.5h6',
  c:'M12 3l7.5 2.8V11c0 5-3.3 8.2-7.5 10-4.2-1.8-7.5-5-7.5-10V5.8z',
  v:'M12.5 6l-6 6 6 6M19 6l-6 6 6 6',
  f:'M3 12h7M21 12h-7M6.5 8l4 4-4 4M17.5 8l-4 4 4 4',
  x:'M13.5 2.5L5 14h6l-1.5 7.5L19 9.5h-6.5z',
  q:'M12 3c3.6 0 6 4 6 9s-2.4 9-6 9-6-4-6-9 2.4-9 6-9zM12 7.5c1.6 0 2.6 2 2.6 4.5S13.6 16.5 12 16.5 9.4 14.5 9.4 12 10.4 7.5 12 7.5z'
}
const svg='http://www.w3.org/2000/svg'
export function icon(key){
  const o=document.createElementNS(svg,'svg'),path=document.createElementNS(svg,'path')
  o.setAttribute('viewBox','0 0 24 24')
  o.setAttribute('aria-hidden','true')
  path.setAttribute('d',glyphs[key])
  o.append(path)
  return o
}
function plate(id,hud){
  const root=make('div',id,hud)
  root.className='plate'
  const face=make('img','',root)
  face.alt=''
  const name=make('b','',root),school=make('em','',root)
  const bar=make('div','',root)
  bar.className='life'
  const trail=make('i','',bar),fill=make('i','',bar)
  const pips=make('div','',root)
  pips.className='pips'
  pips.hidden=true
  const marks=[make('i','',pips),make('i','',pips)]
  let hp=100,behind=100,hold=0,shown=null
  return {
    root,
    // Rounds won so far, or null outside a one on one.
    wins(count){
      pips.hidden=count==null
      marks.forEach((o,i)=>o.classList.toggle('won',i<count))
    },
    // The lost part of the bar stays lit for a moment, then drains.
    show(f,style,dt){
      if(shown!==f){
        shown=f;hp=behind=f.hp;hold=0
        face.src='/island/faces/'+f.id+'.webp'
        name.textContent=f.label||style.name
        name.classList.toggle('long',name.textContent.length>11)
        school.textContent=style.school
        root.style.setProperty('--ink',style.ink)
      }
      if(f.hp<hp){
        hold=.42
        root.classList.remove('struck')
        void root.offsetWidth
        root.classList.add('struck')
      }
      hp=f.hp
      hold-=dt
      if(hold<=0)behind=Math.max(hp,behind-dt*58)
      behind=Math.max(hp,behind)
      fill.style.transform='scaleX('+Math.max(0,hp)/100+')'
      trail.style.transform='scaleX('+Math.max(0,behind)/100+')'
      root.classList.toggle('danger',hp<=25)
    }
  }
}
export function fightHud(low){
  const $=id=>document.getElementById(id),hud=$('hud')
  const mine=plate('mine',hud),rival=plate('rival',hud)
  rival.root.hidden=true
  const stamina=make('div','stamina',mine.root),breath=make('i','',stamina)
  // On a keyboard the bottom corner is free, which keeps heads clear of the
  // bars. Thumbs need that corner on a phone.
  const special=make('div','special',matchMedia('(pointer:fine) and (min-width:721px)').matches?hud:mine.root)
  const fill=make('i','specialFill',special),label=make('span','specialName',special)
  mine.root.append($('power'))
  const chain=make('div','chain',hud),shout=make('div','shout',hud)
  const tally=make('b','',chain),cost=make('span','',chain)
  const card=make('div','card',hud),title=make('b','',card),craft=make('span','',card)
  let introduced=null
  const knockout=make('div','knockout',document.body)
  const pads=Array.from(document.querySelectorAll('#touch [data-key]'))
  for(const b of pads){
    const word=make('span','',b)
    word.textContent=b.firstChild.textContent
    b.firstChild.remove()
    b.prepend(icon(b.dataset.key))
  }
  const charge=pads.find(b=>b.dataset.key==='x')
  let chainTimer,shoutTimer,countered=-9e9,last=0,round=null,full=false,before=0
  const pop=(o,tone,time)=>{
    o.dataset.tone=tone
    o.classList.remove('pop')
    void o.offsetWidth
    o.classList.add('pop')
    return setTimeout(()=>o.classList.remove('pop'),time)
  }
  const cry=(text,tone,time,side=tone)=>{
    clearTimeout(shoutTimer)
    shout.dataset.side=side
    shout.textContent=text
    shoutTimer=pop(shout,tone,time)
  }
  return {
    // Signature moves are called out on a stroke of the fighter's own paint.
    call(name,own,ink,time=950){
      shout.style.setProperty('--ink',ink)
      cry(name,'signed',time,own?'mine':'theirs')
    },
    say:cry,
    // The name beside a fighter in their close shot.
    introduce(f,styles,own){
      if(f===introduced)return
      introduced=f
      card.classList.remove('pop')
      if(!f)return
      title.textContent=f.label||styles[f.id].name
      craft.textContent=styles[f.id].school
      card.dataset.tone=own?'mine':'theirs'
      card.style.setProperty('--ink',styles[f.id].ink)
      void card.offsetWidth
      card.classList.add('pop')
    },
    wins(tally){mine.wins(tally?.[0]);rival.wins(tally?.[1])},
    hit({mine:own,damage,guard,parry,counter,special:move,streak}){
      if(parry)cry(own?'Parried':'Parry','parry',760,own?'theirs':'mine')
      else if(counter&&!move&&performance.now()-countered>2600){
        countered=performance.now()
        cry(own?'Counter':'Countered',own?'mine':'theirs',700)
      }
      if(own&&!guard){
        clearTimeout(chainTimer)
        tally.textContent=streak>1?streak+' hits':''
        cost.textContent='−'+damage
        chainTimer=pop(chain,move?'special':'hit',1150)
      }
    },
    // Full-screen stamp when the last fighter drops.
    finish(own,text='K.O.',ink=null){
      knockout.textContent=text
      knockout.classList.toggle('signed',!!ink)
      knockout.style.setProperty('--ink',ink)
      pop(knockout,own?'mine':'theirs',1500)
    },
    update(me,target,elapsed,styles,called=false){
      if(!me){rival.root.hidden=true;return}
      const now=performance.now(),dt=Math.min(.1,(now-last)*.001)
      last=now
      if(elapsed<before||round!==me&&elapsed<.5){
        round=me
        if(!called)cry('Fight','go',900)
      }
      before=elapsed
      mine.show(me,styles[me.id],dt)
      breath.style.transform='scaleX('+Math.max(0,me.en)/100+')'
      stamina.classList.toggle('spent',me.en<18)
      const ready=me.hype>=100
      fill.style.transform='scaleX('+me.hype/100+')'
      charge?.style.setProperty('--charge',me.hype+'%')
      charge?.style.setProperty('--ink',styles[me.id].ink)
      if(ready!==full){
        full=ready
        special.classList.toggle('full',ready)
        charge?.classList.toggle('ready',ready)
      }
      const text=(ready&&!low?'X  ':'')+styles[me.id].special.name
      if(label.textContent!==text){
        label.textContent=text
        special.style.setProperty('--ink',styles[me.id].ink)
      }
      const near=target&&target.hp>0&&target.p.distanceToSquared(me.p)<49
      rival.root.hidden=!near
      if(near)rival.show(target,styles[target.id],dt)
    }
  }
}
