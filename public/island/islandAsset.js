// Retry a dropped transfer once without rebuilding the island or
// reloading the other fighters. Image errors have no HTTP status.
// Skip known permanent HTTP failures and mesh parsing errors.
export async function islandAsset(loader,path){
  try{
    return await loader.loadAsync(path)
  }catch(error){
    const status=error?.response?.status
    const network=status===408||status>=500&&status<600||
      error?.type==='error'||error?.name==='NetworkError'||
      error instanceof TypeError&&/fetch|network|load failed/i.test(error.message)
    if(!network||navigator.onLine===false)throw error
    await new Promise(resolve=>setTimeout(resolve,480))
    try{
      return await loader.loadAsync(path)
    }catch(cause){
      throw new Error('Could not load '+path+' after retry',{cause})
    }
  }
}
