import { RefObject, useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'

// Главные вкладки: с них возвращаться некуда, свайп не работает
const ROOTS = ['/', '/workouts', '/recipes', '/profile', '/cabinet', '/course']
const EDGE = 28 // свайп начинается у левого края экрана
const BG = '#F6F4EF'

type Shot = { key: string; el: HTMLElement; scroll: number }

/**
 * Свайп «назад», как в телефоне: палец ведут от левого края вправо, страница
 * едет за пальцем, под ней видна предыдущая. Отпустили дальше трети экрана или
 * быстрым движением — возвращаемся назад, иначе страница встаёт на место.
 *
 * Предыдущую страницу показываем «снимком»: при каждом нажатии запоминаем копию
 * текущего экрана, а при переходе вперёд кладём её в стопку. Копия неживая
 * (нажать в ней ничего нельзя) и нужна только на время жеста.
 */
export const useSwipeBack = (pageRef: RefObject<HTMLElement>) => {
  const navigate = useNavigate()
  const location = useLocation()
  const navType = useNavigationType()
  const stack = useRef<Shot[]>([])
  const lastShot = useRef<Shot | null>(null)
  const prevKey = useRef(location.key)
  const restoreScroll = useRef<number | null>(null)
  const backdrop = useRef<HTMLDivElement | null>(null)

  const cleanup = () => {
    backdrop.current?.remove()
    backdrop.current = null
    const page = pageRef.current
    if (page) page.style.cssText = ''
    document.documentElement.style.overflowX = ''
  }

  // Копия экрана на каждое нажатие (до того, как сработает переход)
  useEffect(() => {
    const onClick = () => {
      const page = pageRef.current
      if (!page || backdrop.current) return
      const el = page.cloneNode(true) as HTMLElement
      // видео и встроенные плееры в копии не нужны — иначе они начнут грузиться заново
      el.querySelectorAll('iframe,video').forEach((n) => {
        const ph = document.createElement('div')
        ph.style.cssText = `height:${(n as HTMLElement).offsetHeight || 200}px;background:#1f201c`
        n.replaceWith(ph)
      })
      el.style.cssText = ''
      lastShot.current = { key: location.key, el, scroll: window.scrollY }
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [location.key, pageRef])

  // Стопка экранов: вперёд — кладём снимок предыдущего, назад — снимаем
  useLayoutEffect(() => {
    if (location.key === prevKey.current) return
    cleanup()
    if (navType === 'PUSH') {
      const s = lastShot.current
      if (s && s.key === prevKey.current) {
        stack.current.push(s)
        if (stack.current.length > 8) stack.current.shift()
      } else {
        stack.current = []
      }
    } else if (navType === 'POP') {
      stack.current.pop()
    }
    lastShot.current = null
    prevKey.current = location.key
    // после свайпа возвращаем экран туда, где он был пролистан
    const y = restoreScroll.current
    restoreScroll.current = null
    if (y != null) {
      const apply = () => window.scrollTo(0, y)
      setTimeout(apply, 0)
      requestAnimationFrame(() => requestAnimationFrame(apply))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])

  useEffect(() => {
    const path = location.pathname.replace(/\/+$/, '') || '/'
    if (ROOTS.includes(path)) return
    let sx = 0
    let sy = 0
    let st = 0
    let armed = false
    let dragging = false
    let dx = 0
    let leaving = false

    const begin = () => {
      const page = pageRef.current
      if (!page) return false
      const shot = stack.current[stack.current.length - 1]
      const bd = document.createElement('div')
      bd.style.cssText = `position:fixed;inset:0;z-index:30;overflow:hidden;background:${BG};pointer-events:none`
      if (shot) {
        const inner = document.createElement('div')
        inner.style.cssText = `transform:translate3d(-22%,${-shot.scroll}px,0);padding-top:var(--app-safe-top,0px);will-change:transform`
        inner.appendChild(shot.el)
        bd.appendChild(inner)
      }
      const dim = document.createElement('div')
      dim.style.cssText = 'position:absolute;inset:0;background:#000;opacity:.18'
      bd.appendChild(dim)
      document.body.appendChild(bd)
      backdrop.current = bd
      // пока страница едет вбок, экран не должен прокручиваться по горизонтали
      document.documentElement.style.overflowX = 'hidden'
      // страница едет как один лист поверх снимка
      page.style.cssText = `position:relative;z-index:35;min-height:100vh;background:${BG};box-shadow:-10px 0 28px rgba(40,35,20,.16);will-change:transform`
      return true
    }
    const paint = (x: number, animate: boolean) => {
      const page = pageRef.current
      const bd = backdrop.current
      if (!page || !bd) return
      const w = window.innerWidth
      const p = Math.max(0, Math.min(1, x / w))
      const tr = animate ? 'transform .2s ease-out, opacity .2s ease-out' : 'none'
      page.style.transition = tr
      page.style.transform = `translate3d(${Math.max(0, x)}px,0,0)`
      const inner = bd.firstElementChild as HTMLElement | null
      const dim = bd.lastElementChild as HTMLElement
      const shot = stack.current[stack.current.length - 1]
      if (inner && inner !== dim && shot) {
        inner.style.transition = tr
        inner.style.transform = `translate3d(${-22 + 22 * p}%,${-shot.scroll}px,0)`
      }
      dim.style.transition = tr
      dim.style.opacity = String(0.18 * (1 - p))
    }

    const start = (e: TouchEvent) => {
      if (leaving || backdrop.current) return
      const t = e.touches[0]
      armed =
        e.touches.length === 1 && t.clientX <= EDGE && !document.querySelector('[data-no-swipe-back]')
      dragging = false
      sx = t.clientX
      sy = t.clientY
      st = Date.now()
      dx = 0
    }
    const move = (e: TouchEvent) => {
      if (!armed || leaving) return
      const t = e.touches[0]
      dx = t.clientX - sx
      const dy = Math.abs(t.clientY - sy)
      if (!dragging) {
        if (dy > 14 && dy > dx) {
          armed = false // это прокрутка, а не жест «назад»
          return
        }
        if (dx < 10) return
        dragging = begin()
        if (!dragging) {
          armed = false
          return
        }
      }
      if (e.cancelable) e.preventDefault()
      paint(dx, false)
    }
    const end = () => {
      if (!armed) return
      armed = false
      if (!dragging) return
      dragging = false
      const w = window.innerWidth
      const fast = dx > 50 && dx / Math.max(1, Date.now() - st) > 0.5
      if (dx > w * 0.33 || fast) {
        leaving = true
        const shot = stack.current[stack.current.length - 1]
        restoreScroll.current = shot ? shot.scroll : null
        paint(w, true)
        setTimeout(() => navigate(-1), 190)
        // страховка: если переход не случился, возвращаем страницу на место
        setTimeout(() => {
          if (backdrop.current) cleanup()
          leaving = false
        }, 900)
      } else {
        paint(0, true)
        setTimeout(cleanup, 210)
      }
    }
    document.addEventListener('touchstart', start, { passive: true })
    document.addEventListener('touchmove', move, { passive: false })
    document.addEventListener('touchend', end, { passive: true })
    document.addEventListener('touchcancel', end, { passive: true })
    return () => {
      document.removeEventListener('touchstart', start)
      document.removeEventListener('touchmove', move)
      document.removeEventListener('touchend', end)
      document.removeEventListener('touchcancel', end)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, navigate, pageRef])
}
