import { useMemo, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Dumbbell, Coffee, Snowflake, X } from 'lucide-react'
import clsx from 'clsx'
import { MONTHS, Session, fmtDay, parts } from '@/lib/passes'

const TILE: Record<string, string> = {
  done: 'bg-primary text-white font-bold',
  plan: 'bg-[#EDF0E4] text-primary-dark font-bold shadow-[inset_0_0_0_1px_#DCE3CC]',
  frozen: 'bg-[#E2EEF6] text-[#2F6088] font-bold',
  missed: 'bg-[#F6E6DC] text-[#A8623C] font-bold',
  off: 'bg-[#FBF0D2] text-[#96711F] font-bold border border-dashed border-[#DDBE73]',
}

// Календарь абонемента — тот же вид, что у клиентки в боте
export const PassCalendar = ({
  sessions,
  today,
  onPick,
}: {
  sessions: Session[]
  today: string
  onPick: (s: Session) => void
}) => {
  const [shift, setShift] = useState(0)
  const byDate = useMemo(() => {
    const m: Record<string, Session> = {}
    for (const s of sessions) m[s.date] = s
    return m
  }, [sessions])
  const [ty, tm] = parts(today)
  const first = new Date(Date.UTC(ty, tm - 1 + shift, 1))
  const cy = first.getUTCFullYear()
  const cm = first.getUTCMonth()
  const count = new Date(Date.UTC(cy, cm + 1, 0)).getUTCDate()
  const lead = (first.getUTCDay() + 6) % 7
  const iso = (d: number) => `${cy}-${String(cm + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const icon = (st: string) =>
    st === 'done' ? (
      <Check className="w-3.5 h-3.5" strokeWidth={2.6} />
    ) : st === 'plan' ? (
      <Dumbbell className="w-3.5 h-3.5" strokeWidth={2.2} />
    ) : st === 'frozen' ? (
      <Snowflake className="w-3.5 h-3.5" strokeWidth={2.2} />
    ) : st === 'off' ? (
      <Coffee className="w-3.5 h-3.5" strokeWidth={2.2} />
    ) : (
      <X className="w-3.5 h-3.5" strokeWidth={2.6} />
    )
  const nav = 'w-8 h-8 rounded-full flex items-center justify-center text-primary-dark shadow-[inset_0_0_0_1px_#E4E0D6]'
  const base = 'h-[46px] rounded-[13px] flex flex-col items-center justify-center gap-[3px] text-[13px] leading-none tabular-nums w-full'

  return (
    <div>
      <div className="flex items-center gap-2">
        <strong className="flex-1 text-[17px] text-gray-900">
          {MONTHS[cm]} {cy}
        </strong>
        <button onClick={() => setShift((v) => v - 1)} aria-label="Предыдущий месяц" className={nav}>
          <ChevronLeft className="w-[18px] h-[18px]" />
        </button>
        <button onClick={() => setShift((v) => v + 1)} aria-label="Следующий месяц" className={nav}>
          <ChevronRight className="w-[18px] h-[18px]" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-[5px] text-center mt-3">
        {['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((w) => (
          <div key={w} className="text-[11px] uppercase tracking-wide text-[#B3B1A8] pb-0.5">
            {w}
          </div>
        ))}
        {Array.from({ length: lead }).map((_, i) => (
          <span key={`e${i}`} />
        ))}
        {Array.from({ length: count }).map((_, i) => {
          const k = iso(i + 1)
          const s = byDate[k]
          const st = s ? (s.st === 'gift' ? 'frozen' : s.st) : null
          if (!s || !st)
            return (
              <span
                key={k}
                className={clsx(
                  base,
                  k === today ? 'text-gray-900 font-bold shadow-[inset_0_0_0_1.5px_#717C5A]' : 'text-[#A8A69D]',
                )}
              >
                {i + 1}
              </span>
            )
          return (
            <button key={k} aria-label={fmtDay(k)} onClick={() => onPick(s)} className={clsx(base, TILE[st])}>
              <span>{i + 1}</span>
              {icon(st)}
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap justify-between gap-x-2 gap-y-1.5 text-[13px] text-gray-500 mt-3">
        {[
          ['#717C5A', 'была'],
          ['#D5DDC2', 'будет'],
          ['#CFE2F0', 'заморозка'],
          ['#F0D5C5', 'пропуск'],
        ].map(([c, t]) => (
          <span key={t} className="inline-flex items-center">
            <i className="inline-block w-[13px] h-[13px] rounded mr-1.5" style={{ background: c }} />
            {t}
          </span>
        ))}
      </div>
    </div>
  )
}
