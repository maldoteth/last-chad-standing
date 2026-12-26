// The fighter select screen: one tile per fighter, their strengths and a
// second pass that picks the rival for a one on one. A climb up the ladder
// uses that second pass too, with the rivals lined up in order.
const make=(tag,name,parent,text='')=>{
  const o=document.createElement(tag)
  if(name)o.className=name
  o.textContent=text
  parent.append(o)
  return o
}
// Each bar compares a style with the rest of the roster.
const traits=[['Punch',s=>s.hand],['Kick',s=>s.kick],['Grab',s=>s.grab],['Speed',s=>(s.pace+s.tempo)/2],['Stamina',s=>s.regen]]

export function fighterSelect(styles,game){
  const {pick,oppose,fight,busy,climb}=game
  const $=id=>document.getElementById(id)
  const card=$('choose'),screen=$('cover'),versus=$('versus'),ask=$('ask')
  const school=make('p','school',card),bars=make('dl','bars',card),special=make('p','move',card)
  const meters=traits.map(([label,value])=>{
    const all=styles.map(value),low=Math.min(...all),span=Math.max(...all)-low
    make('dt','',bars,label)
    return {fill:make('i','',make('dd','',bars)),of:s=>.24+.76*(value(s)-low)/span}
  })
  const row=make('div','',screen)
  row.id='faces'
  row.setAttribute('role','group')
  row.setAttribute('aria-label','Fighters')
  const back=document.createElement('button')
  let mine=0,theirs=null
  const tiles=styles.map((s,id)=>{
    const b=make('button','',row),face=make('img','',b)
    face.src='/island/faces/'+id+'.webp'
    face.alt=''
    make('span','',b,s.name)
    b.onclick=()=>{
      if(theirs==null)pick(id)
      else if(id!==mine)rival(id)
    }
    return b
  })
  function paint(){
    const shown=styles[theirs??mine],stop=climb.on?climb.step+1:0
    screen.classList.toggle('versus',theirs!=null)
    screen.classList.toggle('climb',climb.on)
    ask.textContent=climb.on?'Fight '+stop+' of '+climb.total+' • '+game.stages[climb.stage][0]:
      theirs==null?'Choose your fighter':'Choose your rival'
    if($('fighter').textContent!==shown.name||!card.style.getPropertyValue('--ink')){
      $('fighter').textContent=shown.name
      $('fighter').classList.toggle('long',shown.name.length>11)
      card.style.setProperty('--ink',shown.ink)
      card.classList.remove('fresh')
      void card.offsetWidth
      card.classList.add('fresh')
    }
    school.textContent=shown.school
    special.textContent=shown.special.name
    for(const m of meters)m.fill.style.transform='scaleX('+m.of(shown)+')'
    tiles.forEach((b,id)=>{
      const own=id===mine,foe=id===theirs
      // You first, then the rivals from the bottom of the ladder up.
      const place=climb.on&&!own?climb.rivals.indexOf(id)+1:0
      const beaten=place>0&&place<stop,crowned=climb.crowned(id)
      b.className=(own?'own':foe?'foe':beaten?'beaten':'')+(crowned?' crowned':'')
      b.style.order=String(place)
      // A climb only shows the rivals drawn for it.
      b.hidden=climb.on&&!own&&!place
      b.setAttribute('aria-pressed',String(theirs==null?own:foe))
      b.setAttribute('aria-label',styles[id].name+(own&&theirs!=null?', your fighter':beaten?', beaten':'')+(crowned?', ladder champion':''))
      b.disabled=climb.on||own&&theirs!=null
    })
    versus.textContent=theirs==null?'FIGHT 1 VS 1':'FIGHT'
    back.hidden=theirs==null
    skill.hidden=ground.hidden=theirs==null||climb.on
    ladder.hidden=theirs!=null
    const reached=climb.reached(mine)
    ladder.textContent=reached?'LADDER: FIGHT '+(reached+1)+' OF '+climb.total:'LADDER: BEAT '+climb.total
    where.textContent=game.stages[stage]?.[0]??'Random stage'
    for(const {b,level} of grades)b.setAttribute('aria-pressed',String(level===game.level))
  }
  function rival(id){
    theirs=id
    paint()
    oppose(id)
  }
  // Step past the fighter that is already taken.
  function step(by){
    if(climb.on)return
    const count=styles.length
    if(theirs==null)pick((mine+by+count)%count)
    else{
      let id=(theirs+by+count)%count
      if(id===mine)id=(id+by+count)%count
      rival(id)
    }
  }
  versus.onclick=()=>{
    if(climb.on)fight(theirs,climb.stage)
    else if(theirs==null){
      let id=Math.floor(Math.random()*(styles.length-1))
      if(id>=mine)id++
      rival(id)
    }else fight(theirs,game.stages[stage]?stage:null)
  }
  const skill=make('div','',$('actions'))
  skill.id='skill'
  skill.setAttribute('role','group')
  skill.setAttribute('aria-label','Rival skill')
  const grades=Object.values(game.levels).map(level=>{
    const b=make('button','',skill,level.name)
    b.onclick=()=>{game.level=level;paint()}
    return {b,level}
  })
  // Step through the stages, with a surprise as the default.
  const ground=make('div','',$('actions'))
  ground.id='ground'
  ground.setAttribute('role','group')
  ground.setAttribute('aria-label','Stage')
  let stage=-1
  const move=by=>()=>{const n=game.stages.length+1;stage=(stage+1+by+n)%n-1;paint()}
  const earlier=make('button','',ground,'‹'),where=make('span','',ground),later=make('button','',ground,'›')
  earlier.setAttribute('aria-label','Previous stage');later.setAttribute('aria-label','Next stage')
  where.setAttribute('aria-live','polite')
  earlier.onclick=move(-1);later.onclick=move(1)
  versus.before(ground,skill)
  back.id='back'
  back.textContent='BACK'
  back.onclick=()=>{climb.leave();theirs=null;paint();oppose(null)}
  versus.after(back)
  const ladder=document.createElement('button')
  ladder.id='ladder'
  ladder.hidden=true
  ladder.onclick=()=>{climb.start(mine);rival(climb.rival)}
  versus.after(ladder)
  $('prev').onclick=()=>step(-1)
  $('next').onclick=()=>step(1)
  document.addEventListener('keydown',e=>{
    if(card.hidden||busy()||e.target?.closest?.('input,textarea'))return
    const by={ArrowLeft:-1,a:-1,ArrowRight:1,d:1}[e.key]
    if(by){e.preventDefault();step(by)}
    else if(e.key==='Escape'&&theirs!=null)back.click()
  })
  return {
    step,
    get rival(){return theirs},
    back(){if(theirs==null)return false;back.click();return true},
    show(id){mine=id;theirs=null;paint()},
    // Face the next rival on the ladder.
    climb(){rival(climb.rival)},
    open(on){
      card.hidden=row.hidden=versus.hidden=!on
      screen.classList.toggle('select',on)
      if(on)paint()
      else{theirs=null;ladder.hidden=back.hidden=skill.hidden=ground.hidden=true;screen.classList.remove('versus','climb')}
    }
  }
}
