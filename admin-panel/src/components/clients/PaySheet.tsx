import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import clsx from 'clsx'
import { adminPassesApi } from '@/lib/api'
import {
  PACKAGES,
  WD_ORDER,
  WD_SHORT,
  addDays,
  fmtShort,
  groupDigits,
  nextOn,
  plural,
  previewEnd,
  todayIso,
} from '@/lib/passes'

interface Props {
  clientId: string
  name: string
  /** Дни и время из прошлого абонемента — чтобы не выбирать заново */
  defaultDays?: number[]
  defaultTime?: string | null
  /** Когда кончается текущий абонемент: новый начнётся после него */
  after?: string | null
  onClose: () => void
  onSaved: () => void
}

// Внести оплату: пакет, дни, сумма, даты. Закрывается только кнопкой «Отмена».
export const PaySheet = ({ clientId, name, defaultDays, defaultTime, after, onClose, onSaved }: Props) => {
  const today = todayIso()
  const initDays = defaultDays?.length ? defaultDays : [2, 4, 6]
  const [total, setTotal] = useState(12)
  const [amount, setAmount] = useState(String(PACKAGES[1].amount))
  const [days, setDays] = useState<number[]>(initDays)
  const [paidAt, setPaidAt] = useState(today)
  const [start, setStart] = useState(
    nextOn(initDays, after && after >= today ? addDays(after, 1) : today),
  )
  const [time, setTime] = useState(defaultTime || '')
  const [error, setError] = useState('')

  const save = useMutation({
    mutationFn: () =>
      adminPassesApi.add(clientId, {
        total,
        amount: Number(amount.replace(/\D/g, '')),
        paidAt,
        startDate: start,
        days,
        ...(time ? { time } : {}),
      }),
    onSuccess: onSaved,
    onError: (e: any) => {
      const m = e?.response?.data?.message
      setError(Array.isArray(m) ? m.join(', ') : m || 'Не получилось сохранить')
    },
  })

  const pickPackage = (p: { total: number; amount: number }) => {
    const was = Number(amount.replace(/\D/g, ''))
    const std = PACKAGES.find((x) => x.total === total)?.amount
    if (!was || was === std) setAmount(String(p.amount))
    setTotal(p.total)
  }
  const toggleDay = (d: number) => {
    const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort()
    setDays(next)
    if (next.length && start) setStart(nextOn(next, start))
  }

  const end = previewEnd(total, start, days)
  const amountNum = Number(amount.replace(/\D/g, ''))
  const problem = !days.length
    ? 'Выберите дни тренировок'
    : !amountNum
      ? 'Впишите сумму оплаты'
      : !start || !paidAt
        ? 'Выберите даты'
        : ''

  const field = 'w-full px-3 py-2.5 rounded-xl bg-[#F6F4EF] text-base text-gray-900 border-0'

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/50" />
      <div className="relative w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-5 space-y-4 max-h-[92vh] overflow-y-auto">
        <div>
          <h3 className="text-lg font-bold text-gray-900">Оплата</h3>
          <p className="text-sm text-gray-600">{name}</p>
        </div>

        <div>
          <p className="text-[13px] text-gray-500 mb-1.5">Пакет</p>
          <div className="grid grid-cols-2 gap-2">
            {PACKAGES.map((p) => {
              const on = total === p.total
              return (
                <button
                  key={p.total}
                  onClick={() => pickPackage(p)}
                  className={clsx(
                    'text-left px-3.5 py-3 rounded-[14px]',
                    on
                      ? 'bg-[#EDF0E4] text-primary-dark shadow-[inset_0_0_0_2px_#717C5A]'
                      : 'bg-white text-gray-900 shadow-[inset_0_0_0_1px_#E4E0D6]',
                  )}
                >
                  <span className="text-2xl font-bold leading-none">{p.total}</span>{' '}
                  <span className={clsx('text-sm font-medium', on ? '' : 'text-gray-500')}>
                    {plural(p.total, 'занятие', 'занятия', 'занятий')}
                  </span>
                  <span className={clsx('block text-[13.5px] font-semibold mt-1 tabular-nums', on ? '' : 'text-gray-500')}>
                    {groupDigits(p.amount)} сум
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <p className="text-[13px] text-gray-500 mb-1.5">Дни тренировок</p>
          <div className="grid grid-cols-7 gap-1.5">
            {WD_ORDER.map((d) => {
              const on = days.includes(d)
              return (
                <button
                  key={d}
                  onClick={() => toggleDay(d)}
                  aria-pressed={on}
                  className={clsx(
                    'py-2.5 rounded-xl text-sm font-semibold capitalize',
                    on
                      ? 'bg-[#EDF0E4] text-primary-dark shadow-[inset_0_0_0_2px_#717C5A]'
                      : 'bg-white text-gray-700 shadow-[inset_0_0_0_1px_#E4E0D6]',
                  )}
                >
                  {WD_SHORT[d]}
                </button>
              )
            })}
          </div>
        </div>

        <label className="block text-[13px] text-gray-500">
          Сумма, сум (можно изменить)
          <input
            inputMode="numeric"
            value={groupDigits(amount)}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
            className={clsx(field, 'mt-1.5 tabular-nums')}
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block text-[13px] text-gray-500">
            Когда оплатила
            <input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} className={clsx(field, 'mt-1.5')} />
          </label>
          <label className="block text-[13px] text-gray-500">
            Первая тренировка
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={clsx(field, 'mt-1.5')} />
          </label>
        </div>

        <label className="block text-[13px] text-gray-500">
          Время тренировки (необязательно)
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={clsx(field, 'mt-1.5')} />
          <span className="block text-xs text-gray-400 mt-1">
            Если указать, клиентка сможет заморозить день не позже чем за 2 часа. Без времени — не позже чем накануне.
          </span>
        </label>

        <div className="rounded-[14px] bg-[#EDF0E4] text-primary-dark px-3.5 py-3 text-sm font-semibold">
          {problem ||
            (end
              ? `${total} ${plural(total, 'тренировка', 'тренировки', 'тренировок')}: с ${fmtShort(start)} по ${fmtShort(end)}, 2 заморозки`
              : 'Проверьте даты')}
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="space-y-2">
          <button
            disabled={!!problem || save.isPending}
            onClick={() => save.mutate()}
            className="w-full py-3.5 rounded-[14px] bg-primary text-white font-semibold disabled:opacity-50"
          >
            {save.isPending ? 'Сохраняю…' : 'Сохранить'}
          </button>
          <button onClick={onClose} className="w-full py-3.5 rounded-[14px] bg-[#F1EEE7] text-gray-900 font-semibold">
            Отмена
          </button>
        </div>
      </div>
    </div>
  )
}
