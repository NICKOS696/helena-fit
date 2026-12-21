import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

// Главные вкладки: с них возвращаться некуда, свайп не работает
const ROOTS = ['/', '/workouts', '/recipes', '/profile', '/cabinet', '/course']

/**
 * Свайп «назад»: палец ведут от левого края экрана вправо — возвращаемся на
 * предыдущий экран, как по стрелке в шапке. Только на внутренних экранах и
 * только когда не открыт полноэкранный просмотр (data-no-swipe-back).
 */
export const useSwipeBack = () => {
  const navigate = useNavigate()
  const { pathname } = useLocation()

  useEffect(() => {
    if (ROOTS.includes(pathname.replace(/\/+$/, '') || '/')) return
    let sx = 0
    let sy = 0
    let active = false
    const start = (e: TouchEvent) => {
      const t = e.touches[0]
      active =
        e.touches.length === 1 && t.clientX <= 28 && !document.querySelector('[data-no-swipe-back]')
      sx = t.clientX
      sy = t.clientY
    }
    const end = (e: TouchEvent) => {
      if (!active) return
      active = false
      const t = e.changedTouches[0]
      const dx = t.clientX - sx
      const dy = Math.abs(t.clientY - sy)
      if (dx > 70 && dy < dx / 2) navigate(-1)
    }
    document.addEventListener('touchstart', start, { passive: true })
    document.addEventListener('touchend', end, { passive: true })
    return () => {
      document.removeEventListener('touchstart', start)
      document.removeEventListener('touchend', end)
    }
  }, [pathname, navigate])
}
