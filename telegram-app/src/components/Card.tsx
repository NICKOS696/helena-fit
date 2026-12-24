import { ReactNode } from 'react'
import clsx from 'clsx'
import { SnowCap } from './SnowCap'
import { isNewYearMood } from '@/lib/newYear'

interface CardProps {
  children: ReactNode
  className?: string
  onClick?: () => void
  /** новогодняя шапка снега на верхнем крае (номер — вариант рисунка) */
  snow?: number
}

export const Card = ({ children, className, onClick, snow }: CardProps) => {
  const card = (
    <div
      className={clsx(
        'bg-background-card rounded-card shadow-card p-4',
        onClick && 'cursor-pointer active:scale-[0.98] transition-transform',
        className
      )}
      onClick={onClick}
    >
      {children}
    </div>
  )
  if (snow === undefined || !isNewYearMood()) return card
  return (
    <div className="relative">
      <SnowCap variant={snow} />
      {card}
    </div>
  )
}
