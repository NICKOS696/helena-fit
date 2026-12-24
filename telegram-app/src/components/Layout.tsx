import { useRef } from 'react'
import { Outlet } from 'react-router-dom'
import { BottomNav } from './BottomNav'
import { useSwipeBack } from '@/hooks/useSwipeBack'
import { NewYearSnow } from './NewYearSnow'
import { isNewYearMood } from '@/lib/newYear'

export const Layout = () => {
  const pageRef = useRef<HTMLDivElement>(null)
  useSwipeBack(pageRef)
  return (
    <div
      className="min-h-screen bg-background"
      style={{
        paddingTop: 'var(--app-safe-top)',
        paddingBottom: 'calc(5rem + var(--app-safe-bottom))',
      }}
    >
      {/* Брендовая полоса safe-area сверху: в fullscreen не даёт контенту
          «просвечивать» под кнопками Telegram при скролле и читается как
          намеренный топ-бар. Высота 0 вне fullscreen (вид не меняется). */}
      <div
        className="fixed top-0 left-0 right-0 bg-primary z-40"
        style={{ height: 'var(--app-safe-top)' }}
      />
      {/* обёртка экрана: её двигает свайп «назад» */}
      <div ref={pageRef}>
        <Outlet />
      </div>
      {/* новогодний снег — на всех экранах, до 10 января */}
      {isNewYearMood() && <NewYearSnow />}
      <BottomNav />
    </div>
  )
}
