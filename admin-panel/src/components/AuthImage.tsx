import { useEffect, useState } from 'react'
import { api } from '@/lib/api'

// Миниатюры держим в памяти: при возврате к фото они показываются сразу.
const thumbCache = new Map<string, string>()

// Приватная картинка: <img> не умеет слать токен — качаем blob через axios.
export const AuthImage = ({
  src,
  className,
  alt,
}: {
  src: string
  className?: string
  alt?: string
}) => {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let objectUrl: string | null = null
    let cancelled = false
    const isThumb = src.includes('thumb=1')
    const cached = isThumb ? thumbCache.get(src) : undefined
    if (cached) {
      setUrl(cached)
      setFailed(false)
      return
    }
    setUrl(null)
    setFailed(false)
    api
      .get(src, { responseType: 'blob' })
      .then((res) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(res.data)
        if (isThumb) thumbCache.set(src, objectUrl)
        setUrl(objectUrl)
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
      if (objectUrl && !isThumb) URL.revokeObjectURL(objectUrl)
    }
  }, [src])

  if (failed) {
    return (
      <div className={`${className} bg-gray-100 flex items-center justify-center text-gray-300 text-xs`}>
        —
      </div>
    )
  }
  if (!url) return <div className={`${className} bg-gray-100 animate-pulse`} />
  return <img src={url} className={className} alt={alt || ''} />
}
