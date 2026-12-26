// A one on one runs over rounds: first to two wins.
// Each round opens on both fighters, counts down, then hands over control.
// Where they fight: a start, a point to face and the music.
export const stages=[
  ['Resort lawn',86,76,86,88,'lawn'],['Palm beach',-95.6,265,-110,265,'beach'],['Palmy Row',-158.6,161.4,-170,161.4,'row'],
  ['Iron bridge',1.4,302,-4,302,'bridge'],['Ripped Road gym',136,-10.6,136,-30,'gym'],['The Volcano',-4,-2028,4,-2028,'volcano'],
  ['The Quay',105.4,236.6,90,236.6,'quay'],['Mirror lake',1971.7,1776.7,1964,1784.4,'lake'],['Rust bridge',-184,90.6,-184,97,'bridge']
]
const roundTime=60
// A match begins with a close shot of each fighter.
const portrait=1.5
// A battle royale opens on quick cuts of the nearest rivals, then the player,
// then a sweep round into the fight.
const cut=.56,own=1.4,sweep=.9
export function rollCall(cast,count){
  const last=cast.length-1,end=last*cut+own
  let t=0,called=false
  const now=()=>Math.min(last,Math.floor(t/cut))
  return {
    cast,
    get posing(){return t<end},
    // Whose close shot is on, and how far through it is.
    get shot(){return t<end?cast[now()]:null},
    get shotAt(){return (t-now()*cut)/(now()<last?cut:own)},
    get sweep(){return Math.min(1,Math.max(0,(t-end)/sweep))},
    warmUp(f){return cast.includes(f)?t+.1-cast.indexOf(f)*cut:-1},
    // Any button cuts to the sweep.
    hurry(){t=Math.max(t,end)},
    // Returns true on the call.
    tick(dt,panel,speak){
      t+=dt
      if(!called&&t>=end){called=true;panel.say(count+' in, one left standing','plain',1000)}
      if(t<end+sweep)return false
      panel.say('Fight','go',800);speak('fight')
      return true
    }
  }
}
export function newBout(waiting){
  let intro=0,called=0,left=roundTime
  const results=[]
  return {
    round:1,wins:[0,0],
    get entrance(){return this.round===1?2*portrait:0},
    get opening(){return this.entrance+1.5},
    // Whose close shot is on, and how far through it is.
    get shot(){return intro<this.entrance?Math.floor(intro/portrait):null},
    get shotAt(){return intro/portrait%1},
    get posing(){return this.shot!=null},
    // Seconds into a warm up. Each fighter starts just before their shot.
    warmUp(who){return this.entrance?intro+.1-who*portrait:-1},
    // Whoever took the last round calls the other one on.
    taunt(who){return this.round>1&&results[this.round-1]===!who?intro/1.45:0},
    // Fighters hold their ground until the call.
    get held(){return intro<this.opening},
    get intro(){return Math.min(1,Math.max(0,(intro-this.entrance)/(this.opening-this.entrance)))},
    get left(){return Math.max(0,left)},
    get over(){return Math.max(...this.wins)>=2},
    open(){intro=called=0;left=roundTime},
    skip(){intro=this.opening;called=2},
    // Any button moves on to the call, unless a rival online is watching.
    hurry(){if(intro<this.entrance&&!waiting)intro=this.entrance},
    // Runs on match time. Returns true once the clock has run out.
    tick(dt,panel,speak){
      if(intro<this.opening){
        intro+=dt
        // Online, the call waits until both fighters are in place.
        if(intro>=this.opening&&waiting?.())intro=this.opening-.001
        if(called<1&&intro>this.entrance+.03){
          called=1
          const last=this.wins[0]===1&&this.wins[1]===1
          panel.say(last?'Final round':'Round '+this.round,'plain',1100)
          speak(last?'final_round':'round_'+this.round)
        }
        return false
      }
      if(called<2){called=2;panel.say('Fight','go',800);speak('fight')}
      left-=dt
      return left<=0
    },
    award(mine){results[this.round]=!!mine;this.wins[mine?0:1]++;this.round++},
    // The host saw an earlier round end the other way.
    correct(round,mine){
      if(round>=this.round||results[round]===!!mine)return
      results[round]=!!mine
      this.wins[mine?0:1]++;this.wins[mine?1:0]--
    }
  }
}
