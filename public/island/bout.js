// A one on one runs over rounds: first to two wins.
// Each round opens on both fighters, counts down, then hands over control.
// Where they fight: a start, a point to face and the music.
export const stages=[
  ['Resort lawn',-1.4,36.2,10,36.2,'lawn'],['Palm beach',-95.6,265,-110,265,'beach'],['Palmy Row',-158.6,161.4,-170,161.4,'row'],
  ['Iron bridge',-60,250,-60,265,'bridge'],['Ripped Road gym',136,-10.6,136,-30,'gym'],['Volcano hill',-223.4,39,-210,39,'volcano'],
  ['The Quay',105.4,236.6,90,236.6,'quay'],['Lakeside',-262,21.4,-262,10,'lake']
]
const roundTime=60
export function newBout(waiting){
  let intro=0,called=0,left=roundTime
  const results=[]
  return {
    round:1,wins:[0,0],
    // The first round opens slowly, with time for a taunt.
    get opening(){return this.round===1?2.7:1.75},
    // Fighters hold their ground until the call.
    get held(){return intro<this.opening},
    get intro(){return Math.min(1,intro/this.opening)},
    get left(){return Math.max(0,left)},
    get over(){return Math.max(...this.wins)>=2},
    open(){intro=called=0;left=roundTime},
    skip(){intro=this.opening;called=2},
    // Runs on match time. Returns true once the clock has run out.
    tick(dt,panel,speak){
      if(intro<this.opening){
        intro+=dt
        // Online, the call waits until both fighters are in place.
        if(intro>=this.opening&&waiting?.())intro=this.opening-.001
        if(called<1&&intro>.15){
          called=1
          const last=this.wins[0]===1&&this.wins[1]===1
          panel.say(last?'Final round':'Round '+this.round,'plain',1100)
          speak(last?'final_round':'round_'+this.round)
        }
        return false
      }
      if(called<2){called=2;panel.say('Fight','mine',800);speak('fight')}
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
