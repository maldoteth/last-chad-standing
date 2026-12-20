/*
 * Water interface, capillary slope, riverbed, environment and foam
 * adapted from src/water.wgsl, src/world.wgsl and src/base.wgsl
 * https://github.com/petergpt/salmon-run/tree/47a7e3463c0968861c001becc584ace90245aae0
 *
 * MIT License
 *
 * Copyright (c) 2026 Peter (petergpt) and Salmon Run contributors
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
// The outer coast needs more angular range than the sheltered river.
// Encode and read the same range through the estuary.
export const reflectionRange=`
  float waterRayScale(vec2 metres){
    return mix(.21,.72,smoothstep(242.,277.,length(metres)));
  }
`
// Data maps are linear. The three channels describe different bands of
// surface height or foam structure, not the colour of the water.
export const surfaceFilm=`
  uniform sampler2D swellBands,foamCells;
  uniform float filmReady;
  vec3 microWave(vec2 q,float lod){
    return textureLod(swellBands,q,lod).rgb-.5;
  }
  vec2 corrugation(vec2 q,float lod){
    vec2 e=vec2(.00304,0.),c=vec2(.88,.39);
    vec2 dx=microWave(q+e,lod).rg-microWave(q-e,lod).rg;
    vec2 dy=microWave(q+e.yx,lod).rg-microWave(q-e.yx,lod).rg;
    return vec2(dot(dx,c),dot(dy,c));
  }
  vec2 capillarySlope(vec2 p,float t,vec2 velocity,float lod,float agitation){
    vec2 drift=vec2(.034,1.19);
    vec3 slow=microWave(mat2(.863,.506,-.506,.863)*((p-vec2(.12,.63)*t)*vec2(.376,.43)),lod*.7);
    float energy=clamp(.46+slow.b*1.56+.43*slow.r,0.,1.);
    vec2 dv=(velocity-drift)*.219;
    float ph=3.48*t+.45*slow.r;
    float t0=fract(ph)-.5,t1=fract(ph+.5)-.5;
    float w=smoothstep(0.,.5,abs(t0));
    vec2 u=p-drift*t+.028*slow.bg,band=vec2(.741,1.194);
    vec2 a=corrugation((u-dv*t0)*band,lod);
    vec2 b=corrugation((u-dv*t1)*band,lod);
    float gap=length(dv*band)*.5,spread=gap/(.012+gap);
    float amplitude=inversesqrt(1.-2.*w*(1.-w)*spread)-.125*spread;
    vec3 fast=microWave(mat2(.909,-.417,.417,.909)*(p-vec2(-.061,1.58)*t)*2.21+slow.br*.044,lod+1.41);
    vec3 broad=microWave(mat2(.943,.333,-.333,.943)*((p-vec2(.027,1.072)*t)*2.14)-.032*dv,lod+1.38);
    vec2 slope=mix(a,b,w)*band*amplitude+.086*vec2(fast.r-broad.g,broad.r+fast.g)+slow.rg*.07;
    return slope*(.55+.58*agitation)*(.49+.71*energy+.31*agitation);
  }
  vec2 bubbleLayer(vec2 q,float lod){
    vec2 shear=textureLod(foamCells,q*vec2(.61,.794),lod).rb-.5;
    vec3 foam=textureLod(foamCells,(q+.039*shear)*vec2(1.29,.521),lod).rgb;
    vec3 fine=textureLod(foamCells,mat2(.973,.229,-.229,.973)*q*1.95+shear*.035,lod+1.).rgb;
    vec3 little=textureLod(foamCells,q*vec2(3.72,3.08)+foam.rb*.022,lod+1.8).rgb;
    return vec2(.56*(foam.r-.5)+.31*(fine.r-.5)+.195*(little.b-.5)+.42*shear.x,
                .73*(foam.g-.761)+.53*(fine.g-.761)+.46*(little.g-.761));
  }
  float foamFilm(vec2 a,vec2 b,float w,vec2 gain,float lod){
    vec2 layers=mix(bubbleLayer(a,lod),bubbleLayer(b,lod),w)*gain;
    return smoothstep(-.19,.23,layers.x+.087+layers.y);
  }
`
export const waterOptics=reflectionRange+`
  float dielectric(float c){
    float k=sqrt(.4375+.5625*c*c);
    vec2 r=vec2(.75*c-k,c-.75*k)/vec2(.75*c+k,c+.75*k);
    return .5*dot(r,r);
  }
  // Two overlapping advection intervals carry the film without
  // stretching it indefinitely around bends or a moving swimmer.
  float filmFlow(vec2 xz,float t,vec2 drift,vec2 velocity,out vec2 q1,out vec2 q2){
    float ph=t*3.37+.14*sin(2.16*xz.x-.63*xz.y);
    float t1=fract(ph)-.5,t2=fract(ph+.5)-.5;
    vec2 p0=xz-drift*t;
    q1=p0-(velocity-drift)*(t1/3.37);
    q2=p0-(velocity-drift)*(t2/3.37);
    return smoothstep(.0,.5,abs(t1));
  }
  vec2 filmContrast(float separation,float weight){
    float overlap=2.*weight*(1.-weight);
    vec2 loss=separation/(vec2(.027,.004)+separation);
    return 1.+vec2(1.26,1.12)*(inversesqrt(1.-overlap*loss)-1.)-vec2(.157,.142)*loss;
  }
`
