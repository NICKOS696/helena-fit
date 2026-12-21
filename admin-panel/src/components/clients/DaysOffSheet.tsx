import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Coffee, X } from 'lucide-react'
import { adminPassesApi } from '@/lib/api'
import { fmtDay, todayIso } from '@/lib/passes'

export interface DayOff {
  date: string
  note?: string | null
}

interface Props {
  daysOff: DayOff[]
  /** дата, подставленная заранее (например, открытый день) */
  initialDate?: string
  onClose: () => void
  onChanged: () => void
}

// Выходные зала: день закрыт для всех. Тренировки этого дня не сгорают и заморозку
// не тратят — у каждой клиентки они переносятся в конец абонемента.
export const DaysOffSheet = ({ daysOff, initialDate, onClose, onChanged }: Props) => {
  const today = todayIso()
  const [date, setDate] = useState(initialDate || today)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  // длинный список сворачиваем: сначала три ближайших
  const [showAll, setShowAll] = useState(false)
  const fail = (e: any) => setError(e?.response?.data?.message || 'Не получилось сохранить')
  const add = useMutation({
    mutationFn: () => adminPassesApi.addDayOff(date, note.trim() || undefined),
    onSuccess: () => {
      setNote('')
      setError('')
      onChanged()
    },
    onError: fail,
  })
  const remove = useMutation({
    mutationFn: (d: string) => adminPassesApi.removeDayOff(d),
    onSuccess: () => {
      setError('')
      onChanged()
    },
    onError: fail,
  })
  const upcoming = daysOff.filter((d) => d.date >= today)
  const past = daysOff.filter((d) => d.date < today).slice(-3).reverse()
  const already = daysOff.some((d) => d.date === date)
  const field = 'w-full h-12 px-3.5 bg-[#F3F1EB] rounded-[13px] text-[16px] text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/30'
  const btn = 'w-full py-3.5 rounded-[14px] font-semibold disabled:opacity-45'

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-t-2xl sm:rounded-2xl p-5 space-y-3">
        <h3 className="text-lg font-bold text-gray-900">Выходной для всех</h3>
        <p className="text-sm text-gray-600">
          Праздник, зал закрыт или вас нет: день отмечается сразу у всех клиенток. Занятия не
          сгорают и заморозки не тратятся, у каждой тренировка переносится в конец абонемента.
        </p>
        <div>
          <label className="block text-[12.5px] text-gray-500 mb-1.5">Дата</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
        </div>
        <div>
          <label className="block text-[12.5px] text-gray-500 mb-1.5">Причина (необязательно)</label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={80}
            placeholder="Например: Новый год или я в отъезде"
            className={field}
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          disabled={!date || add.isPending}
          onClick={() => add.mutate()}
          className={`${btn} bg-primary text-white flex items-center justify-center gap-2`}
        >
          <Coffee className="w-[18px] h-[18px]" />
          {add.isPending ? 'Сохраняю…' : already ? 'Обновить причину' : 'Отметить выходным'}
        </button>

        {upcoming.length > 0 && (
          <div className="pt-1">
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#A8A69D] mb-1">
              Впереди{upcoming.length > 3 ? ` · ${upcoming.length}` : ''}
            </p>
            <div className="divide-y divide-[#EFECE4]">
              {(showAll ? upcoming : upcoming.slice(0, 3)).map((d) => (
                <div key={d.date} className="flex items-center gap-3 py-1.5">
                  <span className="flex-1 min-w-0 truncate text-[15px] text-gray-900">
                    {fmtDay(d.date)}
                    {d.note && <span className="text-gray-500"> · {d.note}</span>}
                  </span>
                  <button
                    disabled={remove.isPending}
                    onClick={() => {
                      if (confirm(`Убрать выходной ${fmtDay(d.date).toLowerCase()}? Тренировки вернутся на этот день.`))
                        remove.mutate(d.date)
                    }}
                    aria-label="Убрать выходной"
                    className="w-8 h-8 shrink-0 rounded-full bg-[#F1EEE7] text-gray-600 flex items-center justify-center disabled:opacity-45"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            {upcoming.length > 3 && (
              <button
                onClick={() => setShowAll((v) => !v)}
                className="mt-1.5 text-[14px] font-medium text-primary-dark"
              >
                {showAll ? 'Свернуть' : `Показать все ${upcoming.length}`}
              </button>
            )}
          </div>
        )}
        {past.length > 0 && (
          <p className="text-[13px] text-gray-500">
            Недавние: {past.map((d) => fmtDay(d.date).toLowerCase()).join('; ')}
          </p>
        )}
        <button onClick={onClose} className={`${btn} bg-[#F1EEE7] text-gray-900`}>
          Закрыть
        </button>
      </div>
    </div>
  )
}
