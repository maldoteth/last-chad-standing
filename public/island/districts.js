import {compound} from './compound.js'
import {spans,spanDeck,deckTimber} from './crossings.js'
import {athletics} from './athletics.js'
import {trainingBags} from './trainingBags.js'
import {resort} from './resort.js'
import {valley} from './valley.js'
import {southern,palmyLift,beachPanel} from './southern.js'
import {scale,region,shift,local,quaySlip} from './scale.js'
import {placeDistrict,earth} from './field.js'
import {courtyardStone} from './courtyard.js'
import {quayCrane} from './quayCrane.js'
import {airPlant} from './airPlant.js'
import {launch} from './launch.js'
import {freight} from './freight.js'
import {current,channelHeight,falls as chutes,poolEntry,chutePulse,chuteTimings,sprayRock} from './current.js'
import {bankShape} from './riverStone.js'
import {gardens} from './gardens.js'
import {pumpHouse} from './pumpHouse.js'
import {footbridge} from './trails.js'
import {shelters} from './shelters.js'
import {landmarks} from './landmarks.js'
import * as T from 'three'
import {height,groundLevel,riverZ,fallsBridgeZ} from './world.js'

const {sin,cos,PI}=Math
const tau=PI*2
export function districts(stage,blocks,surface,low,riverbed,riverMaps,bankFinish){
  let area=0
  const scene={add(o){
    if(area!=='wild')placeDistrict(o,area)
    stage.add(o)
  }}
  const plaster=surface('damaged_plaster',1),wood=surface('brown_planks_03',1)
  const cement=surface('cracked_concrete',1),tiles=surface('clay_roof_tiles',1)
  const iron=new T.MeshStandardMaterial({roughness:.63,metalness:.28})
  iron.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 paintPos=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
      float grime=.5+.22*sin(paintPos.y*4.+sin(paintPos.x*14.+paintPos.z*26.))+.19*cos(dot(paintPos,vec3(31.,2.,56.)));
      float wear=smoothstep(.58,.88,grime)*(1.-smoothstep(.1,2.8,paintPos.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.102,.042,.015),wear*.71);
    `)
  }
  const glow=new T.MeshBasicMaterial(),stone=surface('rock_face_03',1)
  const cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,20)
  const rock=new T.IcosahedronGeometry(1,2)
  const points=rock.attributes.position
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i),z=points.getZ(i)
    const s=1+.14*sin(6*x+3*z)*cos(3*y)+.09*sin(9*z-4*y)
    points.setXYZ(i,s*x,s*y,s*z)
  }
  rock.computeVertexNormals()
  const groups=new Map(),obj=new T.Object3D(),labels=[]
  let crossing=null
  const rails=[]
  function part(geo,mat,c,x,y,z,w,h,d,ry=0,rz=0,rx=0){
    const side=crossing&&crossing(x,z)
    if(area==='wild'){
      if(Math.hypot(x-20,z+34)<13&&z< -20)return
      const cliff=z< -35&&x< -6
      x*=scale;z*=scale
      w*=scale;d*=scale
      if(cliff){y*=4;h*=4}
      else if(!side&&!crossing)y=earth(x,z)-.12
    }else{
      const id=area??region(x,z)
      if(id===2)y+=palmyLift
      const dest=shift(id,x,z)
      x=dest[0];z=dest[1]
    }
    const key=geo.id+'-'+mat.id+(side?'_'+side.line+'_'+side.axis:'')
    if(!groups.has(key))groups.set(key,{geo,mat,rows:[],side})
    obj.position.set(x,y,z);obj.rotation.set(rx,ry,rz,'YXZ')
    obj.scale.set(w,h,d);obj.updateMatrix()
    groups.get(key).rows.push([obj.matrix.clone(),new T.Color(c)])
  }
  const box=(...args)=>part(cube,...args)
  const post=(m,c,x,y,z,r,h)=>part(tube,m,c,x,y,z,r,h,r)
  const solid=(x,z,w,d,freightWall=false)=>blocks.push({x,z,w:w/2,d:d/2,area:area??region(x,z),freightWall})
  const rail=(x,z,w,d,piles=null)=>blocks.push({x,z,w:w/2,d:d/2,rail:true,area,piles})
  const dark=0x273236,cream=0xffeed0,gold=0xe89835,teal=0x4e9384,red=0xb44934
  function sign(text,x,y,z,w,color='#ffd79e',angle=0){
    const canvas=document.createElement('canvas')
    canvas.width=768;canvas.height=112
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#122328';ctx.fillRect(0,0,768,112)
    ctx.fillStyle=color;ctx.fillRect(6,5,756,3);ctx.fillRect(6,104,756,3)
    ctx.font='bold 72px Arial';ctx.textAlign='center'
    ctx.fillText(text,384,82,730)
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
    const board=new T.Mesh(new T.PlaneGeometry(w,w*112/768),new T.MeshBasicMaterial({map}))
    board.position.set(x,y,z);board.rotation.y=angle;scene.add(board);labels.push(board)
  }
  function facade(x,z,w,d,h,paint,roof=true){
    const y=groundLevel(x,z)
    box(plaster,paint,x,y+h/2-.22,z,w,h+.44,d)
    solid(x,z,w,d)
    for(const side of [-1,1]){
      const front=z+side*(d*.5+.035)
      for(const col of [-.32,.32]){
        const cx=x+col*w
        box(iron,0x162a31,cx,y+1.55,front,w*.21,1.27,.1)
        for(const dy of [.89,2.21])box(wood,cream,cx,y+dy,front,w*.25,.105,.18)
        for(const dx of [-.115,0,.115])box(iron,cream,cx+dx*w,y+1.55,front+side*.065,.065,1.29,.08)
      }
      box(wood,dark,x,y+1.12,front,1.02,2.24,.1)
      for(let j=0;j<8;j++)box(wood,0x957656,x,y+.17+j*.26,front+side*.07,.91,.2,.045)
      box(wood,cream,x,y+h-.25,front,w+.26,.16,.25)
      if(roof)box(tiles,cream,x,y+h+.29,z+side*d*.25,w+.68,.19,d*.57+.44,0,0,side*.33)
    }
    if(roof)box(wood,dark,x,y+h+.34+d*.09,z,w+.55,.17,.2)
    return y
  }
  // Octagonal courtyard, broken double colonnade and two gallery wings.
  const floor=new T.CylinderGeometry(7.7,7.7,.09,8)
  part(floor,courtyardStone(cement),0xd8d4be,0,1.071,0,1,1,1,PI/8)
  for(let i=0;i<8;i++){
    const a=i*PI/4,x=sin(a)*10,z=cos(a)*10,y=1.1
    const h=[5,4.7,5,3.7,5,5,4.1,5][i]
    solid(x,z,1.45,1.45)
    post(plaster,cream,x,y+h/2-.2,z,.49,h+.4)
    for(const [level,r,t] of [[.19,.84,.52],[.56,.68,.2],[.8,.57,.17],[h-.44,.6,.2],[h-.19,.76,.34]]){
      post(cement,cream,x,y+level,z,r,t)
    }
    for(let j=0;j<12;j++){
      const u=j*PI/6
      post(plaster,0xdfceb4,x+.48*cos(u),y+h/2+.19,z+.48*sin(u),.056,h-1.3)
    }
    if(i!==2&&i!==3&&i!==6){
      const b=a+PI/8,cx=sin(b)*9.24,cz=cos(b)*9.24
      for(const [level,w,t,d,m] of [[4.88,7.81,.59,1.15,plaster],[5.26,8.16,.22,1.63,cement],[4.49,7.92,.16,1.39,cement]]){
        box(m,cream,cx,y+level,cz,w,t,d,b)
      }
      // A narrow glazed frieze runs along the inside of each lintel.
      const trim=(c,u,h,w,d,angle=0)=>box(iron,c,sin(b)*8.647+u*cos(b),h,cos(b)*8.647-u*sin(b),w,d,.058,b,angle)
      trim(0x205453,0,5.97,7.15,.41)
      for(const h of [5.756,6.184])trim(0xbb874a,0,h,7.19,.046)
      for(let k=-7;k<=7;k++){
        const u=k*.451
        box(iron,k%3?0xba925b:0xe4c07c,8.601*sin(b)+u*cos(b),5.97,8.601*cos(b)-u*sin(b),.165,.165,.052,b,PI/4)
      }
      for(let j=-7;j<=7;j++)box(wood,0x997450,cx+j*.51*cos(b),y+5.48,cz-j*.51*sin(b),.19,.17,1.97,b)
      for(const side of [-1,1]){
        box(wood,0x785740,cx+side*2.92*cos(b),y+3.97,cz-side*2.92*sin(b),2.42,.21,.34,b,side*.73)
      }
    }
    box(iron,0xe6ba67,sin(a)*5.5,1.122,cos(a)*5.5,4.58,.012,.09,a)
    box(iron,0x354146,sin(a)*5.35,1.122,cos(a)*5.35,4.42,.012,.16,a)
  }
  for(const side of [-1,1]){
    const x=side*14.5,z=0,y=facade(x,z,5.5,6,3.4,0xe1bc89,false)
    blocks[blocks.length-1].deck=true
    box(cement,cream,x,y+3.38,z,6.6,.31,7.1)
    for(const end of [-1,1]){
      for(const col of [-1,1]){
        box(plaster,cream,x+col*2.71,y+4.9,end*2.74,.37,3,.37)
        box(cement,cream,x+col*2.71,y+6.32,end*2.74,.57,.19,.57)
        box(wood,dark,x+col*2.23,y+4.52,end*3.3,1.43,.11,.15)
        for(let j=0;j<4;j++)post(wood,dark,x+col*(1.56+j*.41),y+4.01,end*3.3,.055,1.02)
      }
      box(tiles,cream,x,y+6.65,end*1.61,6.7,.23,3.68,0,0,end*.28)
      for(let j=0;j<20;j++){
        const dz=3.53+(j+.5)*.369,top=height(x,dz)
        box(cement,j%5?0xcbbfa9:0xa09481,x,(top+y)*.5-.15,end*dz,2.75,top-y+.3,.379)
        box(wood,0xa17e54,x,top+.036,end*(dz+.16),2.79,.082,.084)
        if(j%4===0||j===19)for(const col of [-1,1]){
          post(wood,dark,x+col*1.33,top+.46,end*dz,.073,1.14)
        }
      }
      for(const col of [-1,1]){
        box(wood,dark,x+col*1.33,3.88,end*7.22,.125,.14,8.22,0,0,end*.447)
      }
    }
    for(const col of [-1,1]){
      for(let j=-5;j<=5;j++)if(j!==side*3)post(wood,dark,x+col*2.96,5.11,j*.61,.044,1)
      box(wood,dark,x+col*2.96,5.65,0,.12,.1,6.36)
    }
    sign('SHIREDEAN',x,y+6.36,3.61,4.8)
  }
  area=null
  // Shaped canvas with a shallow sag between hoops and a scalloped hem.
  const fabric=new T.MeshStandardMaterial({roughness:.94,side:T.DoubleSide})
  const sail=new T.PlaneGeometry(1,1,8,10)
  const knots=sail.attributes.position
  for(let i=0;i<knots.count;i++){
    const u=knots.getX(i),v=.5-knots.getY(i)
    const run=Math.min(1,v/.8)
    const hem=Math.max(0,(v-.8)*5)
    knots.setXYZ(i,u,-.39*run-.11*sin(PI*run)-.035*cos(u*PI)-hem*(.09+.105*cos(u*PI)),1.56*run+.02*hem)
  }
  sail.computeVertexNormals()
  const citrus=new T.IcosahedronGeometry(1,1)
  const glass=new T.MeshStandardMaterial({roughness:.23,metalness:.14})
  const bottle=new T.LatheGeometry([[0,0],[.052,0],[.055,.024],[.055,.209],[.047,.234],[.022,.272],[.021,.337],[.025,.344],[.025,.36],[0,.36]].map(([r,h])=>new T.Vector2(r,h)),9)
  function drinks(px,py,pz,index){
    const h=.78+.31*sin(index*3.9)**2
    part(bottle,glass,[0x25755f,0xab5621,0x527684,0x5a321d][index%4],px,py,pz,1,h,1)
    post(fabric,index%3?cream:gold,px,py+.124*h,pz,.056,.092*h)
    post(iron,gold,px,py+.36*h,pz,.026,.027)
  }
  function chalk(x,y,z,w,h,title,lines,tilt=0){
    const canvas=document.createElement('canvas')
    canvas.width=384;canvas.height=Math.round(384*h/w)
    const ctx=canvas.getContext('2d'),bottom=canvas.height
    ctx.fillStyle='#1a2d2b';ctx.fillRect(0,0,384,bottom)
    for(let i=0;i<3100;i++){
      ctx.fillStyle=i%2?'#d5dec318':'#10141330'
      ctx.fillRect(192+192*sin(i*73),bottom*(.5+.5*cos(i*7)),3,2)
    }
    ctx.strokeStyle='#e2d89c';ctx.lineWidth=3
    ctx.strokeRect(8,8,368,bottom-16)
    ctx.fillStyle='#ffd485';ctx.textAlign='center'
    ctx.font='italic bold 60px Georgia';ctx.fillText(title,192,69,319)
    ctx.fillStyle='#fff5d5'
    ctx.font=lines.length===1?'bold 52px Georgia':'italic 40px Georgia'
    lines.forEach((line,i)=>ctx.fillText(line,192,133+i*55,330))
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
    const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
    face.position.set(x,y,z);face.rotation.z=tilt
    scene.add(face);labels.push(face)
  }
  function bar(x,y,z,c){
    // A full-width pass with a dark recess and two backlit bottle shelves.
    box(iron,0x142328,x,y+1.69,z+1.71,4.2,1.96,.18)
    const menu=x===-29?['Palm Cooler','Pineapple','Fresh lime','Mint & ice']:
      x===-24?['House Punch','Guava','Passion fruit','Ginger fizz']:['Sundowner','Mango','Blood orange','Sea salt']
    box(wood,0xe1be83,x,y+1.84,z+2.082,.98,1.02,.04)
    chalk(x,y+1.84,z+2.106,.92,.96,'Special',menu)
    for(const level of [1.16,1.68]){
      box(wood,0x97664a,x,y+level,z+1.91,3.94,.062,.3)
      box(glow,c===teal?0x77efdb:0xffb054,x,y+level+.062,z+1.815,3.88,.046,.021)
      for(let i=0;i<19;i++){
        const seed=i+Math.abs(x)*13+Math.round(level*100)
        if(i>6&&i<12||sin(seed*2.7)<-.62)continue
        drinks(x+(i-9)*.185,y+level+.031,z+1.92,seed)
      }
    }
    for(const dx of [-2.04,2.04,-.535,.535])box(wood,0x734732,x+dx,y+1.67,z+1.94,.084,1.88,.24)
    for(const dy of [.28,.96])box(iron,0xcd9149,x,y+dy,z+2.34,3.98,.038,.052)
    for(let j=-11;j<=11;j++)box(wood,j%2?c:cream,x+j*.17,y+.62,z+2.33,.146,.62,.054)
    box(glow,c===teal?0x76fbdd:0xffab5e,x,y+1.023,z+2.354,3.91,.022,.036)
  }
  // Bars above the surf and striped awnings in the market.
  for(const [x,z,name,c] of [[-29,25,'THE PALMS',teal],[-24,25,'PALMY ROW',red],[-19,25,'SUNSET',gold],[-36,10,'MARKET',red],[-31,10,'LEE’S PARK',teal]]){
    const y=facade(x,z,4.6,3.2,3.15,c)
    const market=x< -30
    for(let j=-5;j<=5;j++){
      const tint=market?(j%2?cream:c):c
      part(sail,fabric,tint,x+j*.42,y+2.68,z+1.54,.421,market?1.05:.65,market?1.22:1)
    }
    if(!market)bar(x,y,z,c)
    box(iron,dark,x,y+(market?2.23:2.38),z+(market?3.42:3.08),4.6,.043,.045)
    for(const side of [-1,1])box(wood,dark,x+side*2.16,y+1.03,z+(market?3.42:3.08),.084,2.73,.084)
    sign(name,x,y+2.995,z+1.99,3.68,c===teal?'#7affd2':'#ffd99b')
    box(wood,0x785239,x,y+.53,z+1.99,3.96,1.04,.65)
    box(wood,cream,x,y+1.09,z+2,4.1,.1,.8)
    // The stools are closer together than a fighter's stance. Use
    // one continuous front edge so a slide cannot catch between seats.
    if(market)solid(x,z+2,4.1,.8)
    else solid(x,z+2.38,4.1,1.56)
    for(const side of [-1,1])solid(x+side*2.16,z+(market?3.42:3.08),.084,.084)
  }
  // Market counters, fruit trays and shaded seating.
  for(const x of [-36,-31,-29,-24,-19]){
    const z=x< -30?10:25,y=height(x,z)
    for(let j=-1;j<=1;j++){
      const px=x+j*1.24
      if(x< -30){
        box(wood,0xbc8a54,px,y+1.185,z+2,.98,.083,.57)
        for(const side of [-1,1]){
          box(wood,cream,px+side*.475,y+1.29,z+2,.038,.215,.57)
          for(const level of [1.22,1.31])box(wood,0xd7965e,px,y+level,z+2+side*.28,.96,.071,.04)
        }
        const type=x===-31?1-j:1+j
        const fruit=[0xa7c839,0xffaa12,0xdf3619][type]
        for(let row=0;row<2;row++){
          const level=y+1.74+row*.405
          box(wood,0x895731,px,level,z+1.8,1.19,.07,.35)
          for(let n=0;n<5;n++){
            const tx=px+(n-2)*.205
            post(glass,[0xa55225,0x6d371c,0xb28027][(n+row+type)%3],tx,level+.144,z+1.82,.076,.212)
            post(fabric,cream,tx,level+.133,z+1.82,.078,.081)
            post(iron,gold,tx,level+.256,z+1.82,.08,.024)
          }
        }
        for(let k=0;k<16;k++){
          const top=k>=10
          const dx=top?(k-12.5)*.148:(k%5-2)*.174
          const dz=top?.085*sin(k*3.7):k<5?-.121:.121
          const a=k*3.17+j*2.7+x
          const tint=new T.Color(fruit).offsetHSL(.017*sin(a),-.04,.046*cos(a*3))
          const cy=y+(top?1.464:1.32)+.012*cos(a)
          const cx=px+dx+.015*sin(a),cz=z+2+dz+.016*cos(a)
          const r=.091+.007*sin(a*7)
          part(citrus,fabric,tint,cx,cy,cz,r,r*(type===0?1.19:.99),r,k)
          if(top){
            part(tube,wood,0x70452a,cx,cy+r,cz,.006,.046,.006,a,.26)
            part(citrus,fabric,0x40672a,cx+.032*cos(a),cy+r+.014,cz-.032*sin(a),.048,.009,.022,a,.28)
          }
        }
        box(iron,dark,px,y+1.17,z+2.38,.39,.19,.032,0,.07*j)
        chalk(px,y+1.17,z+2.401,.38,.175,['Limes','Oranges','Apples'][type],[['3 for $2','$1 each','2 for $3'][type]],.07*j)
      }else{
        const base=groundLevel(px,z+2.79)
        post(iron,dark,px,(base+y+.72)*.5,z+2.79,.074,y+.72-base)
        post(wood,red,px,y+.79,z+2.79,.29,.13)
        post(iron,dark,px,base+.023,z+2.79,.231,.091)
        post(iron,gold,px,y+.714,z+2.79,.264,.041)
        for(let k=0;k<2;k++)drinks(px+.143*k-.21,y+1.14,z+2.21,Math.abs(x)+j+k)
        post(fabric,cream,px+.19,y+1.233,z+2.21,.064,.185)
      }
    }
  }
  const shade=beachPanel()
  for(let i=0;i<5;i++){
    const x=-25+i*4.2,z=36.6+1.16*sin(i*4),y=earth(...shift(1,x,z))
    if(Math.abs(x+16)<2.5)continue
    const tint=i%2?teal:red
    post(wood,dark,x,y+1.29,z,.046,2.85)
    post(iron,gold,x,y+2.74,z,.077,.14)
    post(iron,dark,x,y+.057,z,.256,.14)
    for(let k=0;k<12;k++){
      const a=k*PI/6
      part(shade,fabric,k%2?tint:cream,x,y+2.16,z,1,1,1,a)
      box(wood,0x93633b,x+.72*cos(a),y+2.41,z-.72*sin(a),1.52,.032,.032,a,-.348)
    }
    for(const side of [-1,1]){
      const px=x+side*.67
      for(const end of [-1,1]){
        box(wood,dark,px,y+.1,z+end*.61,.56,.24,.09)
        box(wood,0xb27c48,px+end*.33,y+.24,z,.061,.14,1.57)
        box(wood,0xb27c48,px+end*.33,y+.54,z-.99,.059,.13,.86,0,0,.78)
      }
      for(let k=-3;k<=3;k++){
        const c=k%2?cream:tint
        box(fabric,c,px+k*.087,y+.286,z,.088,.084,1.5)
        box(fabric,c,px+k*.087,y+.577,z-1.024,.088,.089,.804,0,0,.78)
      }
      box(fabric,cream,px,y+.83,z-1.11,.48,.13,.186,0,0,.78)
    }
  }
  // Terraced gardens, distribution yard and port.
  area=4
  gardens({box,part,post,wood,tiles,iron,cement,fabric,solid,sign,glow,citrus})
  area=null
  const clad=freight(part,low)
  function cargo(x,z,c,stack=0,base=height(x,z),open=false){
    const y=base+stack*2.56
    if(open){
      // Recess the liner behind the corrugated exterior. The apron
      // continues through both ends without a step at the threshold.
      box(iron,c,x,y+2.47,z,2.46,.12,5.49)
      for(const side of [-1,1]){
        solid(x+side*1.196,z,.23,5.58,true)
        box(iron,0x646864,x+side*1.19,y+1.21,z,.08,2.42,5.44)
        box(iron,dark,x+side*1.12,y+.14,z,.08,.28,5.43)
        box(iron,0xd19332,x+side*.93,y+.008,z,.075,.014,5.5)
        for(let j=-3;j<=3;j++){
          box(iron,c,x+side*1.119,y+1.28,z+j*.79,.067,2.25,.1)
        }
        // Portal lintels and recessed lamps mark both approaches.
        box(iron,dark,x,y+2.42,z+side*2.73,2.52,.21,.14)
        for(let j=-4;j<=4;j++)
          box(iron,0xf2ab37,x+j*.255,y+2.42,z+side*2.81,.122,.19,.021,0,.43)
        box(iron,dark,x,y+2.36,z+side*1.68,1.08,.1,.24)
        box(glow,0xffe6b3,x,y+2.3,z+side*1.68,.92,.035,.15)
      }
    }else{
      if(!stack)solid(x,z,2.5,5.5,true)
      box(iron,c,x,y+1.27,z,2.46,2.52,5.49)
    }
    clad(x,y,z,c)
    if(!stack&&!open)box(cement,0x908671,x,y-.21,z,2.63,.48,5.74)
    if(!open)for(const side of [-1,1]){
      for(const dx of [-1.1,-.89,-.68,-.31,-.1,.1,.31,.68,.89,1.1]){
        box(iron,c,x+dx,y+1.28,z+side*2.755,.09,2.29,.049)
      }
      for(const dx of [-1.15,1.15]){
        for(const h of [.18,2.35])box(iron,0x57514a,x+dx,y+h,z+side*2.806,.22,.15,.09)
        for(const h of [.45,1.21,2.06])box(iron,0x96938a,x+dx,y+h,z+side*2.8,.17,.09,.11)
      }
    }
    for(let j=-5;j<=5;j++)box(iron,c,x+.21*j,y+2.54,z,.09,.058,5.44)
    for(const side of [-1,1]){
      box(iron,dark,x,y+2.46,z+side*2.78,2.56,.12,.1)
      box(iron,dark,x,y+.08,z+side*2.78,2.56,.12,.1)
      box(iron,dark,x,y+1.27,z+side*2.771,.042,2.47,.09)
      for(const dx of [-.5,.5])box(iron,dark,x+dx,y+1.1,z+side*2.87,.36,.052,.056)
    }
    for(const s of [-1,1]){
      for(const end of [-1,1]){
        box(iron,c,x+s*1.25,y+1.28,z+end*2.71,.124,2.46,.136)
        for(const h of [.12,2.43]){
          box(iron,0x635849,x+s*1.25,y+h,z+end*2.69,.165,.2,.19)
          box(iron,0x1d2320,x+s*1.335,y+h,z+end*2.69,.012,.068,.104)
        }
      }
      for(const h of [.1,2.49])box(iron,dark,x+s*1.23,y+h,z,.14,.12,5.6)
      if(open)continue
      for(let i=-2;i<=2;i++)box(iron,cream,x+i*.5,y+1.25,z+s*2.79,.049,2.41,.06)
      box(iron,cream,x+.7,y+1.82,z+s*2.82,.48,.3,.04)
    }
  }
  cargo(12,35,red);cargo(12,35,teal,1);cargo(19,35,teal);cargo(22,35,gold)
  cargo(-25,-16,teal);cargo(-17,-18,gold)
  const pumps=pumpHouse(scene,{box,post,part,cement,plaster,iron,glow,solid,sign})
  const rim=new T.TorusGeometry(.687,.079,8,32)
  const guardRail=new T.TorusGeometry(1,.026,6,32,PI*1.78)
  const stacks=[]
  for(const x of [-25,-17]){
    const y=height(x,-23)
    post(iron,0x714539,x,y+3.5,-23,.66,7.9)
    for(let j=0;j<5;j++)post(iron,j%2?cream:red,x,y+6+j*.47,-23,.71,.45)
    const top=y+8.105
    stacks.push([x,top])
    part(rim,iron,0x413e36,x,top+.063,-23,1,1,1,0,0,PI/2)
    post(iron,0x100f0b,x,top+.012,-23,.639,.018)
    for(let i=0;i<12;i++){
      const a=i*PI/6
      post(iron,0x918478,x+.69*cos(a),top+.139,-23+.69*sin(a),.029,.051)
    }
    // A maintenance landing below the last ladder rung.
    post(iron,0x393f3b,x,top-.66,-23,1.079,.093)
    for(let j=0;j<10;j++){
      const a=j*PI/5
      post(iron,0xce8f37,x+cos(a),top-.244,-23+sin(a),.022,.83)
    }
    for(const h of [-.25,.144])part(guardRail,iron,0xd39947,x,top+h,-23,1,1,1,-.61,0,PI/2)
  }
  area=11
  const bob=launch(stage)
  const dock=groundLevel(16,38)
  const fender=new T.TorusGeometry(.213,.071,8,24)
  const line=new T.CylinderGeometry(.025,.025,1,8)
  for(const side of [-1,1]){
    const x=16+side*1.94
    rail(x,43,.18,9.96)
    // Close the last rope span on the end pile, just inside the stop rail.
    for(let i=0;i<=7;i++){
      const z=i===7?47.82:38+i*1.44
      post(wood,0xb5966b,x,dock-.82,z,.145,2.52)
      post(iron,dark,x,dock+.15,z,.15,.077)
      post(iron,0x706f60,x,dock+.47,z,.161,.114)
      if(i===7)break
      const span=Math.min(1.44,47.82-z)
      const rake=Math.atan2(1.04,span)
      box(wood,0x805a41,x-side*.17,dock-.91,z+span/2,
        Math.hypot(span,1.04),.156,.136,PI/2,i%2?rake:-rake)
      for(let j=0;j<6;j++){
        const a=.113*sin(PI*j/6),b=.113*sin(PI*(j+1)/6)
        part(line,wood,0xb69b6f,x,dock+.37-(a+b)/2,z+span*(j+.5)/6,
          1,Math.hypot(span/6,b-a)+.006,1,0,0,PI/2+Math.atan2(b-a,span/6))
      }
      if(i%2===1){
        part(fender,iron,0x232429,x+side*.167,dock-.24,z,1,1,1,PI/2)
        post(wood,0xb5966b,x+side*.162,dock+.173,z,.025,.46)
      }
    }
    for(const z of [38.65,44.23,47.76]){
      post(iron,dark,x-side*.23,dock+.13,z,.095,.24)
      post(iron,gold,x-side*.23,dock+.26,z,.139,.057)
    }
  }
  // Leave the middle of the end rail open. The handrails finish
  // where the swimmer floats free of the submerged boards.
  const [sx,sz]=local(11,quaySlip.x,quaySlip.z)
  const {half,run,drop}=quaySlip
  const pitch=Math.atan2(drop,run),grade=drop/run
  const top=dock+.03
  const tread=run/24
  for(let i=0;i<24;i++){
    const d=(i+.5)*tread,y=top-grade*d
    const color=y<0?0x4c5340:y<.26?0x745339:[0xad8060,0x966d4b,0x987754][i%3]
    box(wood,color,sx,y-.068/cos(pitch),sz+d,2*half,.136,tread/cos(pitch)-.008,0,0,pitch)
    if(i<11)for(const side of [-1,1]){
      box(iron,i%4?dark:gold,sx+side*(half-.24),y+.005,sz+d,.104,.012,.19,0,0,pitch)
    }
  }
  for(const side of [-1,1]){
    const width=2-half,x=sx+side*(half+width/2)
    solid(x,sz-.08,width,.111)
    box(wood,dark,x,dock+.21,sz-.08,width,.38,.11)
    const edge=sx+side*(half-.076),length=run*.875
    box(wood,0x513b2b,edge,top-drop*.5-.24,sz+run*.5,.16,.22,run/cos(pitch),0,0,pitch)
    rail(edge,sz+length*.5,.144,length)
    for(let i=0;i<=4;i++){
      const d=length*i/4,y=top-grade*d
      post(iron,dark,edge,y+.34,sz+d,.072,1.36)
      post(iron,gold,edge,y+.94,sz+d,.083,.144)
    }
    for(const h of [.46,.99]){
      box(iron,h>.8?gold:dark,edge,top+h-grade*length*.5,sz+length*.5,.083,.083,length/cos(pitch),0,0,pitch)
    }
  }
  for(const z of [39.44,46.64]){
    post(iron,dark,14.06,dock+1.03,z,.056,1.7)
    post(glow,0xffcf7f,14.06,dock+1.89,z,.131,.29)
    post(iron,dark,14.06,dock+2.07,z,.192,.084)
  }
  for(let j=0;j<28;j++){
    const z=38+j*.36
    const tint=[0xab8061,0xb78d6a,0x997458,0xaf8468,0xa67d5e][(j*3)%5]
    box(wood,tint,16,dock-.05,z,4,.16,.349)
    for(const s of [-1,1])post(iron,dark,16+s*1.73,dock+.03,z,.026,.008)
  }
  for(const x of [14.27,16,17.73])box(wood,0x644933,x,dock-.27,42.86,.24,.28,10.06)
  const hoist=quayCrane(stage,{box,post,iron,cement,glow,gold,dark})
  // Squat concrete shelters and open-air training court.
  area=10
  const passageLights=shelters(scene,{box,post,part,solid,sign,cement,iron,glow,dark})
  for(const [x,z] of [[37,15]]){
    const y=height(x,z)
    post(cement,0x8a8e7d,x,y+1.07,z,2.46,2.91)
    post(cement,0x777b6c,x,y+2.5,z,2.81,.48)
    solid(x,z,4.68,4.68)
    for(let j=0;j<16;j++){
      const a=j*PI/8
      if(j%8===0)continue
      box(cement,0x828070,x+sin(a)*2.46,y+.95,z+cos(a)*2.46,.22,2.83,.25,a)
    }
    post(iron,dark,x,y+2.79,z,.93,.18)
    post(iron,0x7a7368,x,y+2.89,z,.79,.1)
    for(let j=-3;j<=3;j++)box(iron,dark,x+j*.16,y+2.97,z,.07,.055,1.12)
    post(iron,dark,x+1.5,y+3.9,z,.037,2.68)
    post(glow,0xff6346,x+1.5,y+5.29,z,.095,.16)
    for(const s of [-1,1]){
      box(iron,dark,x,y+1.08,z+s*2.4,1.55,2.32,.21)
      box(glow,s>0?0x8bffcf:0xff7f3a,x,y+2.31,z+s*2.54,1.36,.085,.08)
      for(let j=0;j<6;j++)box(iron,0x435550,x,y+.21+j*.34,z+s*2.51,1.34,.29,.048)
    }
  }
  const ventilate=airPlant(scene,{box,post,part,iron,glow,sign,solid})
  area=9
  const bags=trainingBags()
  for(const x of [17.8,24.2]){
    const y=height(x,-4)
    for(const z of [-7,-1]){
      post(iron,dark,x,y+1.4,z,.108,3.35)
      solid(x,z,.22,.22)
    }
    box(iron,dark,x,y+3,-4,.24,.24,6.4)
    for(const z of [-5.6,-2.4]){
      const bag=bags.hang()
      const mount=x+Math.sign(21-x)*.38
      box(iron,dark,(mount+x)/2,y+3,z,.51,.139,.145)
      bag.position.set(mount,y+3,z)
      scene.add(bag)
    }
  }
  sign('RIPPED ROAD',21,4.32,-6.88,4.3)
  area=1
  for(let j=-4;j<=4;j++){
    const x=-16+j*2.6,z=39+1.5*cos(j*.6)
    if(Math.abs(j)!==1){
      const y=earth(...shift(1,x,z))
      box(cement,cream,x,y+.16,z,2.58,.94,.48)
      box(wood,0xb88b57,x,y+.677,z,2.65,.116,.58)
      for(let k=-4;k<=4;k++)
        box(wood,k%2?teal:0x426563,x+k*.282,y+.318,z,.243,.49,.502)
      for(const d of [-1,1]){
        box(wood,dark,x+d*1.18,y+.354,z,.098,.84,.54)
        post(iron,gold,x+d*1.18,y+.756,z,.061,.058)
      }
      solid(x,z,2.58,.48)
    }
  }
  area='wild'
  const clock={value:0}
  const water=current(riverbed,clock,stone.map,riverMaps)
  const channel=new T.PlaneGeometry(68,33,68,1).rotateX(-PI/2)
  const bed=channel.attributes.position
  for(let i=0;i<bed.count;i++){
    bed.setY(i,channelHeight(bed.getX(i)+10))
  }
  channel.computeVertexNormals()
  const river=new T.Mesh(channel,water)
  river.scale.set(scale,1,scale);river.position.set(65,0,-152.75);river.receiveShadow=true
  area=0
  const timber=deckTimber(wood)
  for(const b of spans){
    const axis=b.across?'z':'x',along=b.across?'x':'z'
    crossing=(x,z)=>{
      const line=b.across?z:x
      return Math.abs(line-b[axis])>4&&{axis,line:line/scale,centre:b[along]/scale,span:b.half/scale}
    }
    spanDeck(b,{box,post,wood:timber,iron,glow,rail})
  }
  // Fractured stone shelves mark the shallow end of the plunge pool.
  const blocksByShape=Array.from({length:low?3:6},(_,i)=>bankShape(i,false,low))
  for(let j=0;j<34;j++){
    const a=j*2.4,x=-117+cos(a)*(10.6+1.42*sin(j)),z=-201.5+sin(a)*(9.35+1.5*cos(j))
    if(Math.abs(x+117)<3.25||Math.abs(z+201.5)<2.66)continue
    const r=.69+.49*sin(j*.78)**2
    part(blocksByShape[j%blocksByShape.length],bankFinish,j%3?0x88978c:0xb4a780,x,earth(x,z)-.24,z,r*1.59,r*.77,r,a,.16)
    solid(x,z,r*1.53,r*1.6)
  }
  crossing=x=>Math.abs(x-221)>3.78&&{axis:'x',line:x/scale,centre:-14,span:3.8}
  footbridge({box,post,wood,iron,solid:rail,glow})
  area='wild'
  crossing=null
  for(let i=0;i<80;i++){
    const x=-16+i*.72
    if(Math.abs(x-13)<2.2||Math.abs(x-34)<1.72)continue
    const z=riverZ(x)+(i%2?1:-1)*(1.46+.45*sin(i*6.1))
    if(Math.abs(z-fallsBridgeZ)<1.55&&Math.abs(x+12)<5)continue
    const size=.17+.14*(1+sin(i*5.3))
    // Wild placements scale horizontal dimensions into metres. Leave
    // these unblocked ledges low enough to cross at the water's edge.
    part(blocksByShape[i%blocksByShape.length],bankFinish,0xa99d83,x,height(x,z)-.18,z,size*.77,size,size*.59,i)
  }
  // Basalt, glowing caldera fissures and the falls.
  const turbulence=`
    float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float valueAt(vec2 p){
      vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    float billow(vec2 p){return .58*valueAt(p)+.28*valueAt(p*2.31)+.14*valueAt(p*5.71);}
  `
  const bounce=new T.PointLight(0xff4a0a,24,8)
  bounce.position.set(130,19,-221);scene.add(bounce)
  // Broken clinker at the rim leaves the approach from the south open.
  for(let i=0;i<68;i++){
    const a=i*2.4,r=2.53+.67*Math.sin(17*i)**2
    const x=20+r*cos(a),z=-34+r*sin(a)
    if(z> -34&&Math.abs(x-20)<1.22)continue
    const size=.085+.21*cos(i*43)**4
    part(rock,stone,0x433a37,x,groundLevel(x,z)-size*.48,z,size*1.41,size,size*.97,a,.32)
  }
  // Scatter broken clinker along the base of each outcrop. Follow
  // the surface on the downhill side and leave the southern route open.
  const slag=new T.IcosahedronGeometry(1,1)
  for(let i=0;i<(low?165:430);i++){
    const a=i*2.4,r=2.95+8.49*((i*.71387)%1)
    const x=20+sin(a)*r,z=-34+cos(a)*r
    if(Math.abs(x-20)<2.62&&z> -34||Math.hypot(x,z)>44.6)continue
    const band=cos(a*7.9+.52*sin(r*1.7))
    if(band<-.47)continue
    const size=.045+(.12+.15*band)*sin(i*1.46)**2
    part(slag,stone,i%3?0x493837:0x332c2b,x,riverbed(x,z)-size*.34,z,
      size*1.54,size*.73,size*.86,a,.38*sin(i))
  }
  const cinders=new T.BufferGeometry(),ember=[]
  for(let i=0;i<(low?72:180);i++)ember.push(20+sin(i*2.4)*1.84*Math.sqrt((i*.618)%1),i*.217,-34+cos(i*2.4)*1.84*Math.sqrt((i*.618)%1))
  cinders.setAttribute('position',new T.Float32BufferAttribute(ember,3))
  const cliff=sprayRock(surface('rock_face_03',6),clock)
  for(let j=-6;j<=6;j++){
    const x=-16+j*1.49,z=-39+.08*j*j,h=6.8-.61*Math.abs(j)
    part(rock,cliff,0x75807b,x,h*.35,z,2,h*.65,1.95,j*.43,.15)
    part(rock,cliff,0x70705c,x,h*.91,z,1.84,.73+.3*sin(j*3.7),1.38,j,.16)
    solid(x,z,2.5,2.4)
  }
  // Fractured shelves break the flow into separate channels. Keep the
  // ledges inside the existing rock wall along the path to the bridge.
  for(let i=0;i<49;i++){
    const u=i*.618034%1,x=-16+12*(u-.5),y=.73+5.39*(i*.3717%1)*(1-.061*Math.abs(x+16))
    const ridge=Math.abs(x+16)
    const z=-37.91+.038*ridge*ridge+.22*sin(i*17.)
    part(rock,cliff,y<1.65?0x384645:0x625e4d,x,y,z,.57+.66*u,.38+.41*cos(i)**2,.68+.29*sin(i),i,.12*sin(i))
    if(i%3===0)part(rock,cliff,0x5e793e,x,y+.41,z+.15,.64,.29,.61,i,.24)
  }
  for(const [x,y,z,w] of [[-19.3,5.43,-37.37,.72],[-17.17,6.84,-37.59,.53],[-15.39,5.94,-37.58,.48],[-13.28,5.32,-37.29,.82]]){
    part(rock,cliff,0x687451,x,y,z,w,1.47,.83,x,.12)
  }
  const stream=new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{time:clock},
    vertexShader:`attribute float lipWidth;
      varying vec2 v;varying vec3 waterSite,waterFace;varying float phase,fallTime;uniform float time;
      void main(){
        v=uv;vec3 p=position;
        phase=modelMatrix[3].x*5.71;
        fallTime=sqrt(4.*modelMatrix[3].y/9.81);
        float t=1.-uv.y;
        float lane=uv.x*9.+phase;
        float drop=t*t;
        // Carry each fold with the water released from this lip.
        float ripple=lane*5.+time-t*fallTime;
        p.z+=1.94*t+.155*sin(lane)+.093*cos(lane*3.+t)+.054*sin(ripple)*t;
        p.x+=(uv.x-.5)*drop*.74+.18*cos(phase)*t;
        p.y+=(.12*sin(lane)+.076*cos(lane*3.))*(1.-drop);
        waterSite=(modelMatrix*vec4(p,1.)).xyz;
        // Differentiate the lip and ballistic arc before interpolation
        // so adjoining triangles share the same moving highlight.
        vec3 across=vec3(lipWidth+.74*drop,9.*(.12*cos(lane)-.228*sin(3.*lane))*(1.-drop),
          9.*(.155*cos(lane)-.279*sin(lane*3.+t)+.27*cos(ripple)*t));
        vec3 down=vec3((uv.x-.5)*t*1.48+.18*cos(phase),
          -t*(modelMatrix[3].y+.24*sin(lane)+.152*cos(3.*lane)),
          1.94-.093*sin(3.*lane+t)+.054*(sin(ripple)-t*fallTime*cos(ripple)));
        waterFace=normalize(cross(mat3(modelMatrix)*down,mat3(modelMatrix)*across));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec2 v;varying vec3 waterSite,waterFace;varying float phase,fallTime;uniform float time;${turbulence}${chutePulse}
      void main(){
        float t=1.-v.y;
        float d=t*t;
        float advect=t-time/fallTime;
        float pulse=chuteSurge(time-t*fallTime,phase);
        float ridge=billow(vec2(v.x*5.+phase,t*.87));
        float roll=billow(vec2(13.*v.x+phase+ridge,advect*8.));
        float spray=billow(vec2(46.*v.x+ridge*2.+phase,advect*18.));
        float edge=min(v.x,1.-v.x)+.13*(roll-.57)+.1*(ridge-.45);
        float mask=smoothstep(.015,.16,edge)*smoothstep(.0,.12,t);
        float froth=smoothstep(.27,.85,.43*spray+.32*roll+.27*ridge+.22*d+.13*(pulse-.5));
        float aeration=smoothstep(.22,.64,ridge+.25*roll-.15*spray);
        vec3 c=mix(vec3(.028,.112,.106),vec3(.56,.74,.72),froth*froth);
        c*=.63+.37*ridge+.19*spray;
        c+=vec3(.11,.13,.125)*smoothstep(.65,.94,d);
        // Light the folds of the displaced water sheet. Clear lanes
        // reflect the sky at grazing angles, spray scatters sunlight.
        vec3 eye=normalize(cameraPosition-waterSite);
        vec3 face=normalize(waterFace);
        vec3 sun=normalize(vec3(-.52,.87,-.44));
        float rim=pow(1.-clamp(abs(dot(face,eye)),0.,1.),4.);
        float lit=abs(dot(face,sun));
        float sky=smoothstep(-.23,.57,reflect(-eye,face).y);
        float light=pow(max(0.,dot(reflect(-eye,face),sun)),18.);
        c*=.74+.37*lit+.13*pulse;
        c+=vec3(.29,.43,.54)*rim*(.28+.72*sky)*(1.-.69*froth);
        c+=vec3(.95,.83,.62)*light*(.28+.46*spray);
        gl_FragColor=vec4(c,mask*(.12+.55*aeration+.19*froth+.09*pulse));
      }`
  })
  scene.add(river)
  const sparks=new T.Points(cinders,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:stream.uniforms,
    vertexShader:`uniform float time;varying float alpha;void main(){
      float a=fract(time*.41+position.y);
      vec3 p=vec3(position.x+a*.86,7.37+4.*a,position.z+sin(position.y*8.+time)*a);
      vec4 eye=modelViewMatrix*vec4(p,1.);
      alpha=1.-a;gl_PointSize=clamp(54./-eye.z,1.,14.);gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader:`varying float alpha;void main(){vec2 uv=gl_PointCoord-.5;gl_FragColor=vec4(1.,.27,.03,alpha*exp(-11.*dot(uv,uv)));}`
  }))
  sparks.scale.set(scale,1,scale);sparks.frustumCulled=false;scene.add(sparks)
  for(const [x,z,w,h] of chutes){
    const geometry=new T.PlaneGeometry(w,h,low?22:42,28)
    geometry.setAttribute('lipWidth',new T.BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(w),1))
    // Equal time steps along the arc, with vertical acceleration.
    const {position,uv}=geometry.attributes
    for(let j=0;j<position.count;j++)position.setY(j,h*(.5-(1-uv.getY(j))**2))
    part(rock,cliff,0x536052,x,h-.36,z-.39,w*.82,.49,.66,x,.045)
    const falls=new T.Mesh(geometry,stream)
    geometry.computeBoundingSphere()
    geometry.boundingSphere.radius+=2.42
    falls.scale.set(scale,4,scale);falls.position.set(x*scale,h*2,z*scale);scene.add(falls)
  }
  // Summit ash uses world-sized billows so it keeps its scale from
  // the far coast to the lookout. The rising core cools into a wind
  // shear layer above the tallest part of the rim.
  const ashCount=low?24:48
  const ashSheet=new T.PlaneGeometry(1,1)
  const ages=new Float32Array(ashCount)
  for(let i=0;i<ashCount;i++)ages[i]=i/ashCount
  ashSheet.setAttribute('age',new T.InstancedBufferAttribute(ages,1))
  const ashCloud=new T.InstancedMesh(ashSheet,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:stream.uniforms,
    vertexShader:`uniform float time;
      attribute float age;
      varying vec2 q;
      varying float life,opacity,seed;
      void main(){
        seed=age*137.1;
        life=fract(age+time*.042);
        float rise=life*(1.38-.38*life);
        float spread=3.8+life*16.;
        float angle=seed*3.1+life*4.6;
        vec3 p=vec3(130.,39.+92.*rise,-221.);
        p.xz+=spread*vec2(cos(angle),sin(angle))*(.64+.32*sin(seed));
        p.xz+=vec2(67.,-13.)*life*life;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float radius=10.+life*24.+3.*sin(seed*2.);
        opacity=smoothstep(.0,.18,life)*(1.-smoothstep(.48,1.,life))
          *smoothstep(radius*.7,radius*1.65,-eye.z);
        eye.xy+=position.xy*radius*vec2(2.5,2.);
        q=position.xy*2.;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`varying vec2 q;
      varying float life,opacity,seed;
      ${turbulence}
      void main(){
        if(dot(q,q)>1.)discard;
        vec2 st=q*2.35+vec2(seed,seed*.39-life*2.5);
        float n=billow(st);
        float curl=billow(st*2.04+vec2(n*2.7,life*3.));
        float mass=1.-smoothstep(.14,1.,length(q)+.68*(.54-n)+.28*(.5-curl));
        float sun=smoothstep(-.4,.95,q.y-.48*q.x+.89*(curl-.5));
        vec3 soot=mix(vec3(.029,.023,.024),vec3(.29,.259,.22),sun*(.35+.65*n));
        soot+=vec3(.29,.041,.004)*(1.-smoothstep(.08,.38,life))*(1.-q.y);
        float haze=smoothstep(100.,520.,distance(cameraPosition,vec3(130.,84.,-221.)));
        gl_FragColor=vec4(mix(soot,vec3(.34,.39,.42),haze*.66),mass*opacity*${low?'.59':'.38'});
      }`
  }),ashCount)
  ashCloud.name='Tidy Mountain • Summit ash'
  ashCloud.frustumCulled=false
  scene.add(ashCloud)
  // Low mist from the falls and the foundry stacks.
  const clouds=new T.BufferGeometry(),seeds=[]
  for(let i=0;i<(low?20:39);i++){
    const entry=poolEntry(i,.5+.36*sin(i*2.4))
    seeds.push(-entry.x,i*.618,entry.y)
  }
  for(const [x,y] of stacks){
    for(let i=0;i<(low?8:17);i++)seeds.push(x,i*.618+x*.13,y)
  }
  clouds.setAttribute('position',new T.Float32BufferAttribute(seeds,3))
  const plume=new T.Points(clouds,new T.ShaderMaterial({
    depthWrite:false,transparent:true,uniforms:stream.uniforms,
    vertexShader:`uniform float time;varying float opacity,seed,fogBank;
      void main(){
        fogBank=1.;
        float t=fract(position.y+time*.34);
        vec3 p=vec3(-position.x+t*.71,.39+t*1.74,position.z+t*.83);
        p.xz*=6.5;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        opacity=.22*smoothstep(0.,.17,t)*(1.-smoothstep(.32,1.,t))*smoothstep(1.,5.,-eye.z);
        seed=position.y;
        float size=(1.+t)*3200.;
        if(position.x< -10.){
          fogBank=.86;
          t=fract(position.y+time*.24);
          float curl=sin(position.y*8.+time*1.31);
          vec3 vent=vec3(position.x+t*t*3.5+.34*curl*t,position.z+5.6*t,-23.+t*.84*cos(seed*17.+time));
          eye=modelViewMatrix*vec4(vent+vec3(-115.5,0.,-99.),1.);
          float cycle=.58+.42*sin(.94*time+position.x);
          opacity=.195*cycle*smoothstep(0.,.1,t)*(1.-smoothstep(.17,1.,t))*smoothstep(2.,6.,-eye.z);
          size=465.+1030.*t;
        }
        gl_PointSize=clamp(size/-eye.z,1.,230.);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`varying float opacity,seed,fogBank;${turbulence}
      void main(){
        vec2 q=gl_PointCoord-.5;
        float n=billow(q*4.+seed);
        float a=1.-smoothstep(.03,.46,length(q)+.32*(.5-n));
        gl_FragColor=vec4(mix(vec3(.07,.061,.057),vec3(.83,.93,.92),fogBank),a*opacity);
      }`
  }))
  plume.frustumCulled=false;scene.add(plume)
  const spray=new T.BufferGeometry(),drops=[],launches=[],amplitudes=[]
  for(let i=0;i<(low?230:520);i++){
    const u=.1+.8*((i*.618034)%1),j=i%chutes.length
    const entry=poolEntry(j,u),[x,,,h]=chutes[j],timing=chuteTimings[j]
    const surface=channelHeight(x)
    drops.push(entry.x*scale,surface,entry.y*scale)
    amplitudes.push(scale*.054*Math.sqrt(1-surface/(4*h)))
    launches.push(i*.2137,timing.x,timing.y,5*(9*u+timing.y))
  }
  spray.setAttribute('position',new T.Float32BufferAttribute(drops,3))
  spray.setAttribute('foldAmplitude',new T.Float32BufferAttribute(amplitudes,1))
  spray.setAttribute('launch',new T.Float32BufferAttribute(launches,4))
  // Bound the full flight in world metres for turns on the high bridge.
  spray.boundingSphere=new T.Sphere(new T.Vector3(-104,2,-228),32)
  scene.add(new T.Points(spray,new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:stream.uniforms,
    vertexShader:`uniform float time;varying float alpha;attribute vec4 launch;attribute float foldAmplitude;
    ${chutePulse}
    void main(){
      float seed=launch.x;
      float speed=4.8+2.65*sin(seed*4.37);
      float life=2.*speed/9.81;
      float a=fract(time/life+seed);
      float age=a*life;
      // Sample the surge at launch. A later wave cannot redirect a
      // droplet already in flight or change its brightness mid-arc.
      float released=time-age-launch.y;
      float surge=chuteSurge(released,launch.z);
      vec2 drift=vec2(2.7*sin(seed*7.1),3.7+1.86*cos(seed*3.1));
      vec3 p=position;
      p.y+=age*(speed-4.905*age);
      p.z+=foldAmplitude*sin(launch.w+released);
      p.xz+=drift*age*(.68+.54*surge);
      vec4 eye=modelViewMatrix*vec4(p,1.);
      alpha=(.19+.52*surge)*smoothstep(.0,.08,a)*(1.-smoothstep(.57,1.,a))*smoothstep(.4,2.,-eye.z);
      gl_PointSize=clamp((49.+37.*surge)/max(.1,-eye.z),1.,23.);gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader:`varying float alpha;void main(){vec2 uv=gl_PointCoord-.5;gl_FragColor=vec4(.85,.96,1.,alpha*exp(-14.*dot(uv,uv)));}`
  })))
  area=0
  compound({box,post,part,solid,sign,iron,glow,cement})
  athletics({box,part,post,solid,iron,cement,glow,wood,sign})
  resort({clock,box,part,post,sign,solid,wood,cement,tiles,plaster,iron,glow})
  const mulch=surface('forest_leaves_03',1)
  const irrigate=valley(stage,{box,part,post,sign,solid,cargo,wood,cement,tiles,plaster,iron,glow,low,earth,mulch})
  southern({box,post,part,sign,solid,rail,cargo,wood,iron,tiles,plaster,cement,glow,earth,clock})
  area=null
  landmarks(scene,{part,post,box,iron,wood,glow,solid,sign,clock})
  for(const {geo,mat,rows,side} of groups.values()){
    const grid=new Map()
    for(const row of rows){
      const e=row[0].elements
      const tile=rows.length>60?Math.floor(e[12]/24)+','+Math.floor(e[14]/24):'all'
      if(!grid.has(tile))grid.set(tile,[])
      grid.get(tile).push(row)
    }
    for(const tile of grid.values()){
      const set=new T.InstancedMesh(geo,mat,tile.length)
      tile.forEach(([matrix,tint],j)=>{set.setMatrixAt(j,matrix);set.setColorAt(j,tint)})
      set.castShadow=mat!==glow&&mat.userData.castShadow!==false;set.receiveShadow=true
      if(mat.userData.windDepth)set.customDepthMaterial=mat.userData.windDepth
      if(geo===rock&&tile.some(([m])=>m.elements[14]<-227&&Math.abs(m.elements[12]+104)<52))
        set.userData.fallsRock=true
      set.computeBoundingSphere()
      stage.add(set)
      if(side)rails.push({set,axis:side.axis,line:side.line*scale,centre:side.centre*scale,span:side.span*scale})
    }
  }
  return (time,eye,player,radius,bagSound)=>{
    for(const {set,axis,line,centre,span} of rails){
      const p=player?.p,along=axis==='x'?'z':'x'
      set.visible=!(p&&Math.abs(p[along]-centre)<span+.35&&Math.abs(p[axis]-line)<2.26&&
        (p[axis]-line)*(eye[axis]-line)<0&&eye.distanceToSquared(p)<12)
    }
    irrigate(time)
    bob(time)
    hoist(time)
    ventilate(time)
    passageLights(time,eye,radius)
    pumps(time,eye)
    clock.value=time;bounce.intensity=22+4*sin(time*6)+3*cos(time*11)
    for(const board of labels)board.visible=eye.distanceToSquared(board.position)<900
    bags.update(time,player,bagSound)
  }
}
