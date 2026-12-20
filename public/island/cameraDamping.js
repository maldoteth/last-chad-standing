/*
 * Scalar damping adapted from camera-controls, src/utils/math-utils.ts
 * https://github.com/yomotsu/camera-controls/tree/c51601107e266097edf6a9caa57bfa9eaa77427c
 *
 * MIT License
 *
 * Copyright (c) 2017 @yomotsu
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
export function cameraDamper(smoothTime,maxSpeed=Infinity){
  let velocity=0
  const omega=2/Math.max(.0001,smoothTime)
  const bound=maxSpeed*smoothTime
  return (current,target,dt,cut=false)=>{
    if(cut||current===target){
      velocity=0
      return target
    }
    if(dt<=0)return current
    const x=omega*dt
    const decay=1/(1+x+.48*x*x+.235*x*x*x)
    const change=Math.max(-bound,Math.min(bound,current-target))
    const temp=(velocity+omega*change)*dt
    velocity=(velocity-omega*temp)*decay
    const output=current-change+(change+temp)*decay
    if((target>current)===(output>target)){
      velocity=0
      return target
    }
    return output
  }
}
