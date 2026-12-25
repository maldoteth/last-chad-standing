// One style per roster slot. Hands and kicks are the routes a held or
// tapped button walks through. The scales are relative to the base move.
export const styles=[
  {name:'Luchador',school:'Lucha libre',hands:['jab','cross','backfist'],kicks:['crescent','side','rib'],
    hand:.94,kick:1.08,grab:1.12,pace:1.06,tempo:1.04,regen:1.1,
    special:{name:'Tornado kick',wind:'spin',time:.36,key:'k',kick:'round',damage:24}},
  {name:'BMF Fighter',school:'Brawler',hands:['cross','high','bodycross','hook'],kicks:['round','rib'],
    hand:1.16,kick:.96,grab:1,pace:.98,tempo:.93,regen:.95,
    special:{name:'BMF overhand',wind:'rush',time:.42,key:'j',hand:'cross',damage:27}},
  {name:'Dave',school:'Wrestler',hands:['bodyjab','cross','hook'],kicks:['front','rib'],
    hand:.96,kick:.92,grab:1.32,pace:.99,tempo:.98,regen:1,
    special:{name:'Freight train',wind:'rush',time:.46,key:'f',damage:30}},
  {name:'John',school:'Boxer',hands:['jab','bodyjab','cross','high','upper'],kicks:['front'],
    hand:1.04,kick:.84,grab:.86,pace:1.03,tempo:1.12,regen:1.12,
    special:{name:'Rising uppercut',wind:'rush',time:.3,key:'j',hand:'upper',damage:26}},
  {name:'BMF Blue',school:'Kickboxer',hands:['jab','cross','hook'],kicks:['side','round','back','rib','axe'],
    hand:.96,kick:1.14,grab:.9,pace:1.01,tempo:1.03,regen:1,
    special:{name:'Spinning liver kick',wind:'spin',time:.34,key:'k',kick:'rib',damage:26}},
  {name:'Malik',school:'Muay Thai',hands:['jab','cross','upper'],kicks:['front','rib','round'],
    hand:.98,kick:1.12,grab:1.04,pace:1,tempo:1,regen:1.04,
    special:{name:'Teep of doom',wind:'rush',time:.34,key:'k',kick:'front',damage:24}},
  {name:'Mike',school:'Heavyweight',hands:['jab','bodycross','high','upper'],kicks:['round'],
    hand:1.24,kick:.98,grab:1.1,pace:.93,tempo:.88,regen:.9,
    special:{name:'Lights out',wind:'rush',time:.38,key:'j',hand:'high',damage:30}},
  {name:'Luchador Azul',school:'High flyer',hands:['jab','backfist','cross'],kicks:['axe','back','crescent','rib'],
    hand:.9,kick:1.1,grab:1.02,pace:1.1,tempo:1.08,regen:1.14,
    special:{name:'Hurricane kick',wind:'spin',time:.32,key:'k',kick:'round',damage:23}}
]
// A block raised this close to the impact turns the strike away.
export const parryWindow=.17
export const punch=token=>({cross:/cross$|^upper$/.test(token),hook:token==='hook'||token==='high'||token==='backfist',
  upper:token==='upper',high:token==='high'||token==='backfist'})
// Lead leg kicks go to the body, the others come round with the rear leg.
export const leadKick=token=>/^(front|side|axe|back)$/.test(token)
// Signature versions of a plain strike. They land with the same limb and
// follow the same rules, so only the look travels between players.
export const forms=['','Side','Axe','Crescent','Backfist','BodyJab','BodyCross','Back']
export const formOf=token=>Math.max(0,forms.findIndex(form=>form.toLowerCase()===token))
// Strikes that go under the guard to the body.
export const aimsLow=a=>a.kind==='k'?!a.round||a.rib:a.hook?!a.high:/^Body/.test(forms[a.form])
