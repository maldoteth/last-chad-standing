import {Color} from 'three'

// One style per roster slot. Hands and kicks are the routes a held or
// tapped button walks through. The scales are relative to the base move.
// The rush is the flurry that opens a special in a one on one. The dash is
// what a sprint from out of range ends in. The warm up is thrown at the camera
// as a match opens. The hue is what a signature move paints the air with.
export const styles=[
  {name:'Luchador',dash:{j:'cross',k:'flying'},school:'Lucha libre',hands:['jab','cross','backfist'],kicks:['crescent','side','rib'],
    hand:.94,kick:1.08,grab:1.12,warm:['jab','cross','backfist'],pace:1.06,tempo:1.04,regen:1.1,hue:new Color(1,.1,.08),
    special:{name:'Tornado kick',rush:['jab','cross','side','backfist','crescent'],wind:'spin',time:.36,key:'k',kick:'round',damage:24}},
  {name:'BMF Fighter',dash:{j:'superman',k:'knee'},school:'Brawler',hands:['cross','high','bodycross','overhand'],kicks:['round','switch','rib'],
    hand:1.16,kick:.96,grab:1,warm:['jab','high','cross'],pace:.98,tempo:.93,regen:.95,hue:new Color(1,.24,.01),
    special:{name:'BMF overhand',rush:['cross','high','bodycross','hook','cross'],wind:'rush',time:.42,key:'j',hand:'overhand',damage:27}},
  {name:'Dave',dash:{j:'overhand',k:'knee'},school:'Wrestler',hands:['bodyjab','cross','hook'],kicks:['front','rib'],
    hand:.96,kick:.92,grab:1.32,warm:['bodyjab','hook','cross'],pace:.99,tempo:.98,regen:1,hue:new Color(.95,.04,.26),
    special:{name:'Freight train',rush:['bodyjab','bodycross','hook','cross'],wind:'rush',time:.46,key:'f',damage:30}},
  {name:'John',dash:{j:'superman',k:'flying'},school:'Boxer',hands:['jab','bodyjab','cross','high','upper'],kicks:['front'],
    hand:1.04,kick:.84,grab:.86,warm:['jab','cross','upper'],pace:1.03,tempo:1.12,regen:1.12,hue:new Color(.05,.25,1),
    special:{name:'Rising uppercut',rush:['jab','cross','bodyjab','high','bodycross','hook'],wind:'rush',time:.3,key:'j',hand:'upper',damage:26}},
  {name:'BMF Blue',dash:{j:'superman',k:'flying'},school:'Kickboxer',hands:['jab','cross','hook'],kicks:['side','double','round','back','switch','axe'],
    hand:.96,kick:1.14,grab:.9,warm:['jab','cross','switch'],pace:1.01,tempo:1.03,regen:1,hue:new Color(0,.55,1),
    special:{name:'Spinning liver kick',rush:['jab','cross','round','hook','switch'],wind:'spin',time:.34,key:'k',kick:'rib',damage:26}},
  {name:'Malik',dash:{j:'superman',k:'knee'},school:'Muay Thai',hands:['jab','cross','upper'],kicks:['front','rib','switch','round'],
    hand:.98,kick:1.12,grab:1.04,warm:['jab','cross','front'],pace:1,tempo:1,regen:1.04,hue:new Color(.5,.1,1),
    special:{name:'Teep of doom',rush:['jab','cross','rib','hook','switch'],wind:'rush',time:.34,key:'k',kick:'front',damage:24}},
  {name:'Mike',dash:{j:'superman',k:'side'},school:'Heavyweight',hands:['jab','overhand','bodycross','high','upper'],kicks:['round'],
    hand:1.24,kick:.98,grab:1.1,warm:['jab','cross','upper'],pace:.93,tempo:.88,regen:.9,hue:new Color(1,.5,.02),
    special:{name:'Lights out',rush:['jab','overhand','bodycross','hook','cross'],wind:'rush',time:.38,key:'j',hand:'high',damage:30}},
  {name:'Luchador Azul',dash:{j:'cross',k:'cartwheel'},school:'High flyer',hands:['jab','backfist','cross'],kicks:['axe','back','crescent','rib'],
    hand:.9,kick:1.1,grab:1.02,warm:['jab','backfist','axe'],pace:1.1,tempo:1.08,regen:1.14,hue:new Color(0,.85,.62),
    special:{name:'Capoeira kick',rush:['jab','backfist','axe','cross','round'],wind:'spin',time:.36,key:'k',kick:'compass',damage:25}},
  {name:'Based Chad',dash:{j:'overhand',k:'knee'},school:'Freestyle wrestler',hands:['overhand','bodycross','high','hook'],kicks:['knee','front','rib'],
    hand:1.1,kick:.9,grab:1.42,warm:['bodyjab','overhand','high'],pace:.96,tempo:.92,regen:1.06,hue:new Color(.02,.16,1),
    special:{name:'Based slam',rush:['bodyjab','high','bodycross','overhand'],wind:'rush',time:.4,key:'f',damage:32}},
  {name:'Kayne Famooser',dash:{j:'superman',k:'side'},school:'Commando',hands:['bodycross','upper','overhand'],kicks:['side','knee','rib'],
    hand:1.18,kick:1.06,grab:1.2,warm:['cross','upper','side'],pace:.92,tempo:.86,regen:1.2,hue:new Color(.62,.72,.02),
    special:{name:'Off the leash',rush:['bodycross','side','overhand','bodyjab','upper'],wind:'spin',time:.4,key:'k',kick:'back',damage:31}}
]
// The same colour for the page, a touch deeper so white letters stand out on it.
for(const s of styles)s.ink=new Color(...s.hue.toArray().map(v=>v**1.5)).getStyle()
// A block raised this close to the impact turns the strike away.
export const parryWindow=.17
// Mashing guard doesn't count. It has to be one press, on time.
export const raise=(f,now)=>{
  f.sharp=now-f.blockAt>.45
  f.blockAt=now
}
export const punch=token=>({cross:/cross$|^upper$|^overhand$|^superman$/.test(token),hook:/^(hook|high|backfist|overhand)$/.test(token),
  upper:token==='upper',high:/^(high|backfist|overhand)$/.test(token)})
// Straight kicks go to the body, the others swing round at the side.
export const leadKick=token=>/^(front|side|axe|back|flying|knee)$/.test(token)
// Signature versions of a plain strike. They land with the same limb and
// follow the same rules, so only the look travels between players.
export const forms=['','Side','Axe','Crescent','Backfist','BodyJab','BodyCross','Back','Switch','Double','Overhand','Compass','Flying','Knee','Superman','Cartwheel']
export const formOf=token=>Math.max(0,forms.findIndex(form=>form.toLowerCase()===token))
// The limb that lands: 0 for the lead side, 1 for the rear.
export const limb=a=>a.kind==='k'?a.round&&!/^(Switch|Double)$/.test(forms[a.form])?1:0:a.cross?1:0
// A double kick goes to the ribs, then to the head without touching down.
// Thrown from a jump at the end of a sprint. The foot goes to the head, the
// knee to the ribs.
export const leaps=token=>/^(flying|knee|superman|cartwheel)$/i.test(token)
export const flying=a=>leaps(forms[a.form])
export const kneeing=a=>a.kind==='k'&&forms[a.form]==='Knee'
export const tumbling=a=>a?.kind==='k'&&forms[a.form]==='Cartwheel'
export const twice=a=>a.kind==='k'&&forms[a.form]==='Double'
// Share of the move at which the blow lands.
export const strikeAt=a=>a.second?.68:a.kind==='k'?.505:.47
// Strikes that go under the guard to the body.
export const aimsLow=a=>a.kind==='k'?!a.round&&forms[a.form]!=='Flying'||a.rib:a.hook?!a.high:/^Body/.test(forms[a.form])
