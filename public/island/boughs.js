// Assemble leaf sprays from the individual specimens in leaves.webp.
// The trunk meets the bottom of the card, where wind displacement is zero.
export function boughs(source){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const c=canvas.getContext('2d')
  const leaves=[[0,5,153,497],[153,0,203,427],[356,0,151,418],[507,0,177,410],[684,0,163,450],
    [0,591,194,433],[194,577,205,416],[399,600,188,409]]
  let seed=883
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const {sin,cos,PI}=Math
  const spray=[]
  function twig(x,y,a,len,depth){
    c.lineWidth=[2.5,5,10,22][depth]
    c.strokeStyle=['#594d29','#534528','#403827','#433321'][depth]
    c.beginPath();c.moveTo(x,y)
    const points=[]
    for(let i=0;i<6;i++){
      a+=.15*(rand()-.5)
      x+=sin(a)*len/6;y-=cos(a)*len/6
      points.push([x,y,a]);c.lineTo(x,y)
    }
    c.stroke()
    for(const [i,[x,y,a]] of points.entries()){
      const s=i%2?-1:1
      if(depth>0){
        if(depth===3||i%2||i===0)twig(x,y,a+s*(.47+.68*rand()),len*(.31+.36*rand())*(1-.048*i),depth-1)
      }else{
        spray.push([x,y,a+s*(.39+rand()*.9),64+rand()*105])
        if(i===5)spray.push([x,y,a,120])
      }
    }
  }
  c.lineCap='round'
  twig(512,1024,-.047,744,3)
  for(const [x,y,a,h] of spray){
    const rect=leaves[Math.floor(rand()*leaves.length)]
    c.save()
    c.translate(x,y);c.rotate(a)
    const w=h*(.27+.235*rand())
    c.drawImage(source,...rect,-w*.5,-h,w,h)
    c.restore()
  }
  // A cool shadow at branch junctions leaves warm tips in the sun.
  c.globalCompositeOperation='source-atop'
  const shade=c.createLinearGradient(0,1010,0,110)
  shade.addColorStop(0,'rgba(10,28,15,.66)')
  shade.addColorStop(.73,'rgba(19,46,27,.21)')
  shade.addColorStop(1,'rgba(156,169,75,.09)')
  c.fillStyle=shade;c.fillRect(0,0,1024,1024)
  return canvas
}
