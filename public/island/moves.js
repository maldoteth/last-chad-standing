import {Quaternion,Vector3} from 'three'

// Full-body moves recorded from one martial artist, resampled at 30 Hz.
// Every rotation is the change from an upright T pose with the rival
// ahead on +Z. The hip centre and the toes are in leg lengths.
const response=await fetch('/island/moves.bin?v=1423')
if(!response.ok)throw new Error('Motion library unavailable')
const data=new Int16Array(await response.arrayBuffer())
export const keys=['pelvis','spine_01','spine_02','spine_03','neck','Head',
  'clavicle_l','upperarm_l','lowerarm_l','hand_l','thigh_l','calf_l','foot_l','toe_l',
  'clavicle_r','upperarm_r','lowerarm_r','hand_r','thigh_r','calf_r','foot_r','toe_r']
export const clips={
  Guard:{at:0,count:97},
  Jab:{at:97,count:30,contact:8},
  Cross:{at:127,count:33,contact:9},
  Hook:{at:160,count:33,contact:10},
  BodyHook:{at:193,count:33,contact:10},
  Upper:{at:226,count:33,contact:12},
  Front:{at:259,count:31,contact:11},
  Teep:{at:290,count:42,contact:23},
  Round:{at:332,count:36,contact:11},
  Rib:{at:368,count:38,contact:11},
  Tornado:{at:406,count:42,contact:20},
  Hurricane:{at:448,count:41,contact:21},
  SpinBack:{at:489,count:45,contact:23},
  Rest:{at:534,count:61},
  Victory:{at:595,count:129,contact:28},
  Run:{at:724,count:24,speed:4.341},
  Fall:{at:748,count:26,offset:1},
  Rise:{at:774,count:47,offset:1},
  Out:{at:821,count:73,offset:1},
  Side:{at:894,count:33,contact:11},
  Axe:{at:927,count:33,contact:17},
  Crescent:{at:960,count:33,contact:13},
  Backfist:{at:993,count:27,contact:9},
  DuckRight:{at:1020,count:33,contact:13},
  DuckLeft:{at:1053,count:33,contact:11},
  Beckon:{at:1086,count:77},
  Dare:{at:1163,count:81},
  Advance:{at:1244,count:14,speed:2.029},
  Retreat:{at:1258,count:13,speed:2.439},
  StepLeft:{at:1271,count:24,speed:.878},
  StepRight:{at:1295,count:22,speed:.84},
  BodyJab:{at:1317,count:31,contact:9},
  BodyCross:{at:1348,count:34,contact:11},
  Back:{at:1382,count:41,contact:17}
}
const stride=keys.length*4+10
const next=new Quaternion()
export const frameSet=()=>({turn:keys.map(()=>new Quaternion()),hips:new Vector3(),toes:[new Vector3(),new Vector3()],down:[1,1]})
export function sample(clip,frame,out){
  const last=clip.count-1,at=Math.max(0,Math.min(last,frame))
  const a=Math.floor(at),b=Math.min(last,a+1),u=at-a
  const p=(clip.at+a)*stride,q=(clip.at+b)*stride
  for(let k=0;k<keys.length;k++){
    const i=p+k*4,j=q+k*4
    out.turn[k].set(data[i],data[i+1],data[i+2],data[i+3]).normalize()
      .slerp(next.set(data[j],data[j+1],data[j+2],data[j+3]).normalize(),u)
  }
  const mix=k=>(data[p+k]*(1-u)+data[q+k]*u)/8000,base=keys.length*4
  out.hips.set(mix(base),mix(base+1),mix(base+2))
  for(let i=0;i<2;i++){
    out.toes[i].set(mix(base+3+i*3),mix(base+4+i*3),mix(base+5+i*3))
    out.down[i]=data[(u<.5?p:q)+base+9]>>i&1
  }
  return out
}
