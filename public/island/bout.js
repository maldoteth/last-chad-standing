// A one on one against the computer runs over rounds: first to two wins.
// Each round opens on both fighters, counts down, then hands over control.
// Where they fight: a start and a point to face.
export const stages=[
  ['Resort lawn',0,40,0,25],['Palm beach',-104,250,-104,235],['Palmy Row',-160,176,-160,160],
  ['Iron bridge',-60,250,-60,265],['Ripped Road gym',137,-20,137,-35],['Volcano hill',-214,60,-200,60],
  ['The Quay',104,238,104,222],['Lakeside',-275,4,-262,4]
]
const roundTime=60
export function newBout(){
  let intro=0,called=0,left=roundTime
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
    award(mine){this.wins[mine?0:1]++;this.round++}
  }
}
