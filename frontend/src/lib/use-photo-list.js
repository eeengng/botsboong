// Shared photo thumbnail list hook with automatic blob: URL revocation on remove/clear/unmount.
// Prevents Android WebView memory leaks across OCR & share sheets.
import { useCallback, useEffect, useRef, useState } from 'react'

function safeRevoke(url) {
  if (typeof url === 'string' && url.startsWith('blob:')) {
    try { URL.revokeObjectURL(url) } catch { /* ignore */ }
  }
}

export function usePhotoList(initialFactory = [], max = 6) {
  const [photos, setPhotos] = useState(initialFactory)
  const listRef = useRef(photos)
  listRef.current = photos

  useEffect(() => () => {
    for (const p of listRef.current) safeRevoke(p?.url)
  }, [])

  const addFiles = useCallback(files => {
    const added = [...(files || [])].map(file => {
      let url = null
      try { url = URL.createObjectURL(file) } catch { /* test env */ }
      return { file, url }
    })
    const next = [...listRef.current, ...added].slice(0, max)
    const dropped = [...listRef.current, ...added].slice(max)
    for (const p of dropped) safeRevoke(p?.url)
    listRef.current = next
    setPhotos(next)
    return next
  }, [max])

  const addEntries = useCallback(entries => {
    const next = [...listRef.current, ...(entries || [])].slice(0, max)
    listRef.current = next
    setPhotos(next)
    return next
  }, [max])

  const removeAt = useCallback(idx => {
    const cur = listRef.current
    safeRevoke(cur[idx]?.url)
    const next = cur.filter((_, i) => i !== idx)
    listRef.current = next
    setPhotos(next)
    return next
  }, [])

  const clear = useCallback(() => {
    for (const p of listRef.current) safeRevoke(p?.url)
    listRef.current = []
    setPhotos([])
  }, [])

  return { photos, addFiles, addEntries, removeAt, clear }
}
