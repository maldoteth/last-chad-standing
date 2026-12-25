// The fighter select screen: one tile per fighter, their strengths and a
// second pass that picks the rival for a one on one.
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
  const {pick,oppose,fight,busy}=game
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
    const shown=styles[theirs??mine]
    screen.classList.toggle('versus',theirs!=null)
    ask.textContent=theirs==null?'Choose your fighter':'Choose your rival'
    $('fighter').textContent=shown.name
    school.textContent=shown.school
    special.textContent=shown.special.name
    for(const m of meters)m.fill.style.transform='scaleX('+m.of(shown)+')'
    tiles.forEach((b,id)=>{
      const own=id===mine,foe=id===theirs
      b.className=own?'own':foe?'foe':''
      b.setAttribute('aria-pressed',String(theirs==null?own:foe))
      b.setAttribute('aria-label',styles[id].name+(own&&theirs!=null?', your fighter':''))
      b.disabled=own&&theirs!=null
    })
    versus.textContent=theirs==null?'FIGHT 1 VS 1':'FIGHT'
    back.hidden=skill.hidden=theirs==null
    for(const {b,level} of grades)b.setAttribute('aria-pressed',String(level===game.level))
  }
  function rival(id){
    theirs=id
    paint()
    oppose(id)
  }
  // Step past the fighter that is already taken.
  function step(by){
    const count=styles.length
    if(theirs==null)pick((mine+by+count)%count)
    else{
      let id=(theirs+by+count)%count
      if(id===mine)id=(id+by+count)%count
      rival(id)
    }
  }
  versus.onclick=()=>{
    if(theirs==null){
      let id=Math.floor(Math.random()*(styles.length-1))
      if(id>=mine)id++
      rival(id)
    }else fight(theirs)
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
  versus.before(skill)
  back.id='back'
  back.textContent='BACK'
  back.onclick=()=>{theirs=null;paint();oppose(null)}
  versus.after(back)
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
    open(on){
      card.hidden=row.hidden=versus.hidden=!on
      screen.classList.toggle('select',on)
      if(on)paint()
      else{theirs=null;back.hidden=skill.hidden=true;screen.classList.remove('versus')}
    }
  }
}
