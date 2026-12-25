// The island reports its stage through the main button. Turn that into
// one screen with real steps, then hand over to the menu.
const tips=['Tap guard just before a punch lands to parry it. The attacker is left open.',
  'Every hit charges your special. When the bar turns green, get close and use it.',
  'Hit someone while they are swinging and it counts as a counter for extra damage.',
  'When two punches meet in the air, tap punch as fast as you can. The faster hands break through.',
  'A guard stops most of a punch. It does nothing against a grab.',
  'Boxers throw longer combinations. Kickboxers hit harder from range.',
  'In an online match, voice and chat only carry to players near you.']
export function loadScreen(){
  const root=document.getElementById('loader'),go=document.getElementById('go')
  const label=root.querySelector('[data-step]'),count=root.querySelector('[data-count]')
  const bar=root.querySelector('i'),tip=root.querySelector('p')
  let index=Math.floor(Math.random()*tips.length)
  const turn=()=>{tip.textContent=tips[index++%tips.length]}
  turn()
  const timer=setInterval(turn,5200)
  function step(text,share){
    label.textContent=text
    count.textContent=Math.round(share*100)+'%'
    bar.style.transform='scaleX('+share+')'
  }
  function read(){
    const text=go.textContent,roster=text.match(/(\d+)\s*\/\s*(\d+)/)
    if(roster)step('Loading fighters '+roster[1]+' of '+roster[2],.1+.5*roster[1]/roster[2])
    else if(text.includes('FINISHING'))step('Building the island',.66)
    else if(text.includes('PREPARING'))step('Setting up the ring',.88)
    else if(text.includes('LOADING'))step('Loading the game',.06)
  }
  const watch=new MutationObserver(read)
  watch.observe(go,{childList:true})
  read()
  return done=>{
    watch.disconnect()
    clearInterval(timer)
    if(done)step('Ready',1)
    root.classList.add('done')
    setTimeout(()=>root.remove(),done?480:0)
  }
}
