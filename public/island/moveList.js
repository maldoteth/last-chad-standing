// What a fighter can do, shown while a fight is paused. The keys follow
// whatever is in the player's hands: a keyboard, a controller or a screen.
import {icon} from './fightHud.js'
const words={jab:'jab',cross:'cross',backfist:'backfist',high:'high hook',hook:'liver hook',bodyjab:'body jab',bodycross:'body cross',
  overhand:'overhand',upper:'uppercut',crescent:'crescent kick',side:'side kick',rib:'rib kick',round:'roundhouse',switch:'switch kick',
  front:'front kick',axe:'axe kick',back:'back kick',double:'double kick',knee:'knee'}
const running={superman:'Superman punch',flying:'Flying kick',knee:'Flying knee',cartwheel:'Cartwheel kick'}
const pad={j:'X',k:'Y',f:'B',v:'A',c:'LB',x:'RB',shift:'RT',q:'View'}
const said=token=>words[token]??token
const line=list=>{const s=list.map(said).join(', ');return s[0].toUpperCase()+s.slice(1)}
const dash=token=>running[token]??'Running '+said(token)
const times=(key,list)=>list.length>1?[key,'×'+list.length]:[key]
const fight=s=>[
  [times('j',s.hands),'Punch combo',line(s.hands)],
  [times('k',s.kicks),s.kicks.length>1?'Kicks':'Kick',line(s.kicks)],
  [['j','k'],'From a distance',dash(s.dash.j)+' or '+dash(s.dash.k).toLowerCase()+'. Sends them flying.'],
  [['j','k'],'Air smash','Hit them again before they land.'],
  [['f'],'Grab','Goes straight through a guard.'],
  [['c'],'Parry','Tap guard just before a hit lands. It leaves them open.'],
  [['v'],'Dodge','Slips a strike. When you are down, it springs you up.']
]
const travel=[[['shift'],'Sprint','Hold it while you run.'],[['q'],'Portal','Step through to the other side of the island.'],[['e'],'Cars','Get in or out.']]
const roads=[[['e'],'Get in or out',''],[['r'],'Sports car',''],[['g'],'Buggy',''],[['q'],'Road assist','Follows the road for you.'],[['Space'],'Brake',''],[['b'],'Look back','']]
export function moveList(root,low){
  const make=(tag,name,text)=>{
    const o=document.createElement(tag)
    if(name)o.className=name
    if(text!=null)o.textContent=text
    return o
  }
  function cap(key,held){
    if(key[0]==='×')return make('span','times',key)
    const o=make('kbd',low?'round':'',low?null:held?pad[key]??key:key)
    if(low){o.dataset.key=key;o.append(icon(key))}
    return o
  }
  const row=([keys,name,text],held,own)=>{
    const o=make('li',own?'own':''),hands=make('span','keys'),body=make('span')
    hands.append(...keys.map(k=>cap(k,held)))
    body.append(make('strong','',name),make('small','',text))
    o.append(hands,body)
    return o
  }
  return {
    hide(){root.hidden=true},
    show(name,style,{roam=false,duel=false,held=false}={}){
      const list=make('ul')
      if(roam)list.append(...roads.map(r=>row(r,held)))
      else{
        list.append(row([['x'],style.special.name,'When your bar is full. Every hit fills it.'],held,true),...fight(style).map(r=>row(r,held)))
        // Thumbs have buttons for these on the screen already.
        if(!duel&&!low)list.append(...travel.map(r=>row(r,held)))
      }
      const head=make('header')
      head.append(make('h2','',roam?'Controls':name))
      if(!roam)head.append(make('em','',style.school))
      root.style.setProperty('--ink',style.ink)
      root.replaceChildren(head,list)
      root.scrollTop=0
      root.hidden=roam&&low
    }
  }
}
