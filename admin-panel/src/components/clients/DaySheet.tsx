import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Snowflake } from 'lucide-react'
import { adminPassesApi } from '@/lib/api'
import { SessionState, fmtDay, todayIso } from '@/lib/passes'

const NOW: Record<SessionState, string> = {
  done: 'тренировка была',
  plan: 'тренировка по абонементу',
  missed: 'пропуск, тренировка списана',
  frozen: 'день заморожен клиенткой',
  gift: 'день заморожен вами, без списания',
  off: 'выходной для всех',
}

interface Props {
  clientId: string
  name: string
  date: string
  st: SessionState
  freezesLeft: number
  onClose: () => void
  onSaved: () => void
}

// Отметка тренера на день: пришла / не пришла / заморозить
export const DaySheet = ({ clientId, name, date, st, freezesLeft, onClose, onSaved }: Props) => {
  const [error, setError] = useState('')
  const past = date <= todayIso()
  const mark = useMutation({
    mutationFn: (kind: string) => adminPassesApi.setMark(clientId, date, kind),
    onSuccess: onSaved,
    onError: (e: any) => setError(e?.response?.data?.message || 'Не получилось сохранить'),
  })
  const canSpend = freezesLeft > 0 || st === 'frozen'
  const btn = 'w-full py-3.5 rounded-[14px] font-semibold disabled:opacity-45'

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/50" />
      <div className="relative w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-5 space-y-2.5">
        <h3 className="text-lg font-bold text-gray-900">{fmtDay(date)}</h3>
        <p className="text-sm text-gray-600 pb-1">
          {name} · сейчас: {NOW[st]}
        </p>
        {st === 'off' ? (
          <p className="text-sm text-gray-600">
            В этот день выходной для всех. Тренировка не сгорела и заморозка не потрачена: она
            перенесена в конец абонемента. Убрать выходной можно на экране «Клиенты» → «Выходные дни».
          </p>
        ) : (
        <>
        <button
          disabled={mark.isPending}
          onClick={() => mark.mutate('')}
          className={`${btn} ${st === 'done' || st === 'plan' ? 'bg-[#EDF0E4] text-primary-dark' : 'bg-primary text-white'}`}
        >
          {past ? 'Пришла' : 'Придёт'}
        </button>
        {past && (
          <button disabled={mark.isPending} onClick={() => mark.mutate('MISSED')} className={`${btn} bg-[#F1EEE7] text-gray-900`}>
            Не пришла, тренировку списать
          </button>
        )}
        <button
          disabled={mark.isPending || !canSpend}
          onClick={() => mark.mutate('FROZEN')}
          className={`${btn} bg-[#E2EEF6] text-[#2F6088] flex items-center justify-center gap-2`}
        >
          <Snowflake className="w-[18px] h-[18px]" />
          Заморозить, списать её заморозку{canSpend ? '' : ' (закончились)'}
        </button>
        <button
          disabled={mark.isPending}
          onClick={() => mark.mutate('GIFT')}
          className={`${btn} bg-[#E2EEF6] text-[#2F6088] flex items-center justify-center gap-2`}
        >
          <Snowflake className="w-[18px] h-[18px]" />
          Заморозить без списания
        </button>
        <p className="text-[13px] text-gray-500">
          При заморозке тренировка не сгорает, а переносится в конец абонемента.
        </p>
        </>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button onClick={onClose} className={`${btn} bg-[#F1EEE7] text-gray-900`}>
          Закрыть
        </button>
      </div>
    </div>
  )
}
