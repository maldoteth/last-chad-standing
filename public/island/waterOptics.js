/*
 * Water interface and foam transport adapted from src/water.wgsl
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
