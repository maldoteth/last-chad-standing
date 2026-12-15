import * as T from 'three'

// One depth sample keeps foreground silhouettes sharp while distant scenery softens.
export function lens(renderer,camera,low){
  const target=new T.WebGLRenderTarget(1,1,{
    depthTexture:new T.DepthTexture(1,1),samples:low?0:2,
    type:!low&&renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
  })
  const quad=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const uniforms={
    color:{value:target.texture},depthMap:{value:target.depthTexture},
    nearClip:{value:camera.near},focus:{value:2},pixel:{value:new T.Vector2()}
  }
  const material=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 vUv;
      uniform sampler2D color,depthMap;
      uniform float nearClip,focus;
      uniform vec2 pixel;
      void main(){
        float z=nearClip/max(.00001,1.-texture2D(depthMap,vUv).r);
        float blur=smoothstep(focus+1.,focus+10.,z);
        vec3 c=texture2D(color,vUv).rgb;
        if(blur>.03){
          float angle=0.;
          for(int i=0;i<${low?6:12};i++){
            angle+=2.39996;
            vec2 offset=vec2(cos(angle),sin(angle))*sqrt(float(i)+1.)*pixel*blur;
            c+=texture2D(color,vUv+offset).rgb;
          }
          c/=${low?'7.':'13.'};
        }
        float luma=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(luma),c,1.09);
        vec2 edge=vUv-.5;
        c*=1.16-.91*dot(edge,edge);
        gl_FragColor=vec4(max(c,vec3(0.)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  quad.add(new T.Mesh(new T.PlaneGeometry(2,2),material))
  const size=new T.Vector2()
  return (scene,focus)=>{
    renderer.getDrawingBufferSize(size)
    target.setSize(size.x,size.y)
    uniforms.pixel.value.set(size.y/size.x,1).multiplyScalar(low?.0018:.0021)
    uniforms.focus.value=focus
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    renderer.render(quad,flat)
  }
}
