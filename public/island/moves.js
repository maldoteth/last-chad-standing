import {Quaternion,Vector3} from 'three'

// Full-body moves recorded from one martial artist, resampled at 30 Hz.
// Every rotation is the change from an upright T pose with the rival
// ahead on +Z. The hip centre and the toes are in leg lengths.
const response=await fetch('/island/moves.bin?v=2226')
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
  SpinBack:{at:448,count:45,contact:23},
  Rest:{at:493,count:61},
  Victory:{at:554,count:129,contact:28},
  Run:{at:683,count:24,speed:4.341},
  Fall:{at:707,count:26,offset:1},
  Rise:{at:733,count:47,offset:1},
  Out:{at:780,count:73,offset:1},
  Side:{at:853,count:33,contact:11},
  Axe:{at:886,count:33,contact:17},
  Crescent:{at:919,count:33,contact:13},
  Backfist:{at:952,count:27,contact:9},
  DuckRight:{at:979,count:33,contact:13},
  DuckLeft:{at:1012,count:33,contact:11},
  Beckon:{at:1045,count:77},
  Dare:{at:1122,count:81},
  Advance:{at:1203,count:14,speed:2.029},
  Retreat:{at:1217,count:13,speed:2.439},
  StepLeft:{at:1230,count:24,speed:.878},
  StepRight:{at:1254,count:22,speed:.84},
  BodyJab:{at:1276,count:31,contact:9},
  BodyCross:{at:1307,count:34,contact:11},
  Back:{at:1341,count:41,contact:17},
  Switch:{at:1382,count:42,contact:15},
  Double:{at:1424,count:45,contact:12},
  Overhand:{at:1469,count:34,contact:12},
  Compass:{at:1503,count:45,contact:22},
  ParryLeft:{at:1548,count:33,contact:11},
  ParryRight:{at:1581,count:34,contact:12},
  ParryLeftHigh:{at:1615,count:39,contact:13},
  ParryRightHigh:{at:1654,count:34,contact:12},
  ParryLeftLow:{at:1688,count:43,contact:16},
  ParryRightLow:{at:1731,count:46,contact:17},
  SlipLeft:{at:1777,count:47,contact:18},
  SlipRight:{at:1824,count:47,contact:18},
  Triumph:{at:1871,count:147,contact:18},
  Press:{at:2018,count:52},
  Flying:{at:2070,count:37,contact:17},
  Knee:{at:2107,count:34,contact:11},
  Superman:{at:2141,count:34,contact:12},
  Cartwheel:{at:2175,count:51,contact:24}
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
