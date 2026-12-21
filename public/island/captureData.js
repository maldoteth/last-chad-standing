import {islandAsset} from './islandAsset.js'

// Fetch the bytes alongside the parser. A dropped body can be retried
// within the same deadline, but decoding errors never trigger a download.
export async function captureData(name,compressed=true){
  const path='/island/capture/'+name+(compressed?'.bvh.deflate':'.bvh')
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),compressed?8000:6000)
  const loader={
    async loadAsync(url){
      const response=await fetch(url,{signal:controller.signal})
      if(!response.ok)throw Object.assign(new Error('HTTP '+response.status),{response})
      return response.arrayBuffer()
    }
  }
  const transfer=islandAsset(loader,path).finally(()=>clearTimeout(timer))
  const [buffer,{BVHLoader},codec]=await Promise.all([
    transfer,import('three/addons/loaders/BVHLoader.js'),
    compressed?import('three/addons/libs/fflate.module.js'):null
  ])
  const bytes=new Uint8Array(buffer)
  const text=new TextDecoder().decode(codec?codec.inflateSync(bytes):bytes)
  return new BVHLoader().parse(text)
}
