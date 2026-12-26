// The last second of a fight, kept as poses, so that the blow that ended it can
// be shown again from the other side. The tape runs on fight time: a frozen hit
// takes no room on it.
const most=110,every=1/90,smooth=(x,a,b)=>{const u=Math.min(1,Math.max(0,(x-a)/(b-a)));return u*u*(3-2*u)}
// The fighter's own spot, every joint, and whatever sits in between.
function jointsOf(f){
  const set=new Set([f.root])
  f.root.traverse(o=>{if(o.isBone)for(let at=o;at!==f.root;at=at.parent)set.add(at)})
  return [...set]
}

export function tape(){
  let cast=null,split=0,parts=[],frames=[],next=0,clock=0,last=-1,blow=null,live=null
  function keep(into){
    let n=0
    for(const o of parts){o.position.toArray(into,n);o.quaternion.toArray(into,n+3);n+=7}
    return into
  }
  const at=i=>frames[(next-frames.length+i+most*2)%most]
  function put(a,b,u,from=0,to=parts.length){
    let n=from*7
    for(const o of parts.slice(from,to)){
      o.position.set(a[n]+(b[n]-a[n])*u,a[n+1]+(b[n+1]-a[n+1])*u,a[n+2]+(b[n+2]-a[n+2])*u)
      // Neighbouring poses are close, so a straight blend will do.
      const sign=a[n+3]*b[n+3]+a[n+4]*b[n+4]+a[n+5]*b[n+5]+a[n+6]*b[n+6]<0?-1:1
      o.quaternion.set(...[3,4,5,6].map(k=>a[n+k]*(1-u)+b[n+k]*u*sign)).normalize()
      n+=7
    }
  }
  // One of them as they were at a moment on the tape.
  function set(who,to){
    let i=0
    while(i<frames.length-2&&at(i+1).at<=to)i++
    const a=at(i),b=at(i+1)
    put(a.pose,b.pose,Math.min(1,(to-a.at)/Math.max(1e-4,b.at-a.at)),who?split:0,who?parts.length:split)
  }
  // The one who threw it stays on the blow while the other already gives way:
  // seen this slowly a fist must not go right through.
  function pose(to,winner){
    live??=new Float32Array(parts.length*7)
    keep(live)
    const since=to-blow.at,late=since<=0?to:blow.at+since*(.12+.88*smooth(since,.08,.42)),first=cast.indexOf(winner)
    for(const who of [0,1])set(who,who===first?late:to)
    for(const f of cast)f.root.updateMatrixWorld(true)
  }
  return {
    clear(){cast=null;parts=[];frames.length=0;next=0;clock=0;last=-1;blow=live=null},
    record(one,two,dt){
      if(!one||!two)return
      if(!cast?.includes(one)||!cast.includes(two)){
        this.clear()
        cast=[one,two];split=jointsOf(one).length;parts=cast.flatMap(jointsOf)
      }
      clock+=dt
      if(clock-last<every||blow?.sure&&clock-blow.at>.75)return
      const old=frames.length<most?null:frames[next]
      frames[next]={at:clock,pose:keep(old?.pose??new Float32Array(parts.length*7))}
      next=(next+1)%most;last=clock
    },
    // The blow lands: how to draw it once more. Online the winner only hears
    // a moment later that it was the last one, so the tape runs on until then.
    mark(again,sure=true){blow={at:clock,again,sure}},
    confirm(){if(blow)blow.sure=true},
    // Enough of a run up, and enough of the fall.
    ready:(winner,loser)=>!!blow&&!!cast?.includes(winner)&&cast.includes(loser)&&frames.length>8&&at(0).at<blow.at-.2&&last>blow.at+.3,
    start(winner){this.winner=winner;this.age=0;this.now=Math.max(at(0).at,blow.at-.36);this.shown=false},
    // Slow on the way in, almost still as it lands, then slow again. Returns
    // how much fight time went by, or null at the end.
    play(dt){
      this.age+=dt
      const since=this.now-blow.at
      const pace=since<0?.6-.32*smooth(since,-.16,-.02):.055+.13*smooth(since,.01,.06)+.28*smooth(since,.17,.3)
      const step=dt*pace,to=this.now+step
      if(to>=Math.min(last,blow.at+.62))return null
      this.now=to
      pose(to,this.winner)
      if(!this.shown&&to>=blow.at){this.shown=true;blow.again()}
      return step
    },
    // A look at the blow, or a moment later.
    glance(look,later=0){pose(blow.at+later);look();this.restore()},
    // Fight time since the blow in the picture that is on.
    get since(){return this.now-blow.at},
    // Both of them back where they really are.
    restore(){
      if(!live)return
      put(live,live,0)
      for(const f of cast)f.root.updateMatrixWorld(true)
    }
  }
}
