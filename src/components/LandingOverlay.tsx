import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'

const key = 'lcs_island_intro_v3'

export default function LandingOverlay() {
  const { pathname, search } = useLocation()
  const dialog = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [entered, setEntered] = useState(false)
  const [visible, setVisible] = useState(() => {
    if (pathname !== '/' || (search && search !== '?intro')) return false
    try {
      return search === '?intro' || !localStorage.getItem(key)
    } catch {
      return true
    }
  })

  function dismiss() {
    try { localStorage.setItem(key, '1') } catch { /* Storage is optional. */ }
    setVisible(false)
  }

  useEffect(() => {
    const node = dialog.current
    if (!node) return
    node.showModal()
    function receive(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return
      if (event.data === 'lcs:site') dismiss()
      if (event.data === 'lcs:entered') {
        setEntered(true)
        try { localStorage.setItem(key, '1') } catch { /* Storage is optional. */ }
      }
    }
    window.addEventListener('message', receive)
    return () => {
      window.removeEventListener('message', receive)
      node.close()
    }
  }, [visible, pathname])

  if (!visible || pathname !== '/') return null
  return (
    <dialog ref={dialog} onCancel={dismiss} aria-label="Last Chad Standing"
      className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden border-0 bg-black p-0">
      <iframe ref={frame} title="Island Royale" src="/play?opening" className="h-full w-full border-0" />
      {!entered && <button onClick={dismiss} className="absolute right-3 top-3 rounded bg-black/80 px-3 py-2 text-sm font-bold text-white">
        Back to site
      </button>}
    </dialog>
  )
}
