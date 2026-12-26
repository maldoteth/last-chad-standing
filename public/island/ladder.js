import {levels} from './rival.js'
// The ladder: beat eight other fighters one after another. Every rival
// is sharper than the one before and waits on a different stage. A climb is
// saved after each fight, and a finished one earns the fighter a crown.
const climbKey='lcs-ladder',crownKey='lcs-crowns'
// Both are kept by fighter id.
function read(key){
  try{
    const value=JSON.parse(localStorage.getItem(key))
    return value&&typeof value==='object'?value:{}
  }catch{return {}}
}
function write(key,value){
  try{localStorage.setItem(key,JSON.stringify(value))}catch{/* Private windows may refuse. */}
}
function shuffled(n){
  const list=[...Array(n).keys()]
  for(let i=n-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[list[i],list[j]]=[list[j],list[i]]
  }
  return list
}
const whole=(n,count)=>Number.isInteger(n)&&n>=0&&n<count
const set=(list,size,count)=>Array.isArray(list)&&list.length===size&&new Set(list).size===size&&list.every(n=>whole(n,count))
// Part way between two rival levels.
function blend(a,b,t){
  const mix=(x,y)=>x+(y-x)*t
  return Object.fromEntries(Object.entries(a).filter(([key])=>key!=='name')
    .map(([key,x])=>[key,Array.isArray(x)?x.map((v,i)=>mix(v,b[key][i])):mix(x,b[key])]))
}

export function newLadder(fighters,grounds){
  // One stage for each fight, so a big roster sends eight of its rivals.
  const total=Math.min(fighters-1,grounds)
  let run=null,level=null
  const climbs=read(climbKey),crowns=read(crownKey)
  // This fighter's last climb, if it still makes sense.
  function saved(who){
    const s=climbs[who]
    if(s?.who!==who||!whole(s.step,total)||!set(s.rivals,total,fighters)||s.rivals.includes(who)||!set(s.stages,total,grounds))return null
    return {...s,falls:Number(s.falls)||0,time:Number(s.time)||0}
  }
  // From just above easy, through normal half way up, to hard at the top.
  function sharpen(){
    const u=run.step/(total-1)*2
    level=u<1?blend(levels.easy,levels.normal,.25+.75*u):blend(levels.normal,levels.hard,u-1)
  }
  return {
    total,
    get on(){return !!run},
    get step(){return run.step},
    get rivals(){return run.rivals},
    get rival(){return run.rivals[run.step]},
    get stage(){return run.stages[run.step]},
    get level(){return level},
    // How far up this fighter's saved climb is, or 0.
    reached:who=>saved(who)?.step??0,
    crowned:who=>who in crowns,
    start(who){
      run=saved(who)??{who,step:0,falls:0,time:0,stages:shuffled(grounds).slice(0,total),
        rivals:shuffled(fighters).filter(id=>id!==who).slice(0,total)}
      sharpen()
    },
    spend(seconds){if(run)run.time+=seconds},
    // Beating the last rival ends the climb and returns how it went.
    settle(won){
      if(won)run.step++
      else run.falls++
      if(run.step<total){
        sharpen()
        climbs[run.who]=run
        write(climbKey,climbs)
        return null
      }
      const {who,falls,time}=run
      crowns[who]=Math.round(Math.min(time,crowns[who]??Infinity))
      write(crownKey,crowns)
      delete climbs[who]
      write(climbKey,climbs)
      run=null
      return {falls,time}
    },
    leave(){run=null}
  }
}
