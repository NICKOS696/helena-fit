import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Snowflake, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import { adminPassesApi } from '@/lib/api'
import { Session, fmtDays, fmtShort, money, plural } from '@/lib/passes'
import { PassCalendar } from './PassCalendar'
import { PaySheet } from './PaySheet'
import { DaySheet } from './DaySheet'

const HERO = 'linear-gradient(135deg,#5E6A48 0%,#7F8B66 55%,#A3AD8A 100%)'

// Абонемент в карточке клиентки: сколько осталось, календарь с отметками, оплаты
export const PassBlock = ({
  clientId,
  name,
  openPay,
}: {
  clientId: string
  name: string
  /** сразу открыть внесение оплаты (после «В клиентки») */
  openPay?: boolean
}) => {
  const qc = useQueryClient()
  const [pay, setPay] = useState(!!openPay)
  const [day, setDay] = useState<Session | null>(null)
  const [paysOpen, setPaysOpen] = useState(false)
  const { data, isLoading } = useQuery({
    queryKey: ['admin-client-pass', clientId],
    queryFn: () => adminPassesApi.get(clientId),
  })
  const p = data?.data
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-client-pass', clientId] })
    qc.invalidateQueries({ queryKey: ['admin-passes-overview'] })
  }
  const del = useMutation({
    mutationFn: (passId: string) => adminPassesApi.deletePass(passId),
    onSuccess: refresh,
  })

  if (isLoading || !p) return null
  const left: number = p.left
  const active = p.hasPass && left > 0

  return (
    <div className="space-y-4 mb-6 max-w-xl">
      <section
        className="relative overflow-hidden rounded-[20px] text-white p-[18px] shadow"
        style={{ background: active ? HERO : 'linear-gradient(135deg,#8B8A82,#A9A79E)' }}
      >
        <span className="absolute -top-16 -left-10 w-44 h-44 rounded-full bg-white/10" />
        {active && (
          <span className="absolute -top-5 right-1 text-[130px] leading-none font-bold text-white/15 select-none">
            {left}
          </span>
        )}
        <div className="relative">
          {!p.hasPass ? (
            <>
              <p className="text-2xl font-bold leading-tight">Абонемент не внесён</p>
              <p className="text-sm text-white/90 mt-0.5">Внесите оплату, и у клиентки появится календарь</p>
            </>
          ) : left > 0 ? (
            <>
              <p className="text-2xl font-bold leading-tight">
                Осталось {left} {plural(left, 'тренировка', 'тренировки', 'тренировок')}
              </p>
              <p className="text-sm text-white/90 mt-0.5">
                абонемент до {fmtShort(p.end)} · ходит: {fmtDays(p.days)}
                {p.time ? `, ${p.time}` : ''}
              </p>
            </>
          ) : (
            <>
              <p className="text-2xl font-bold leading-tight">Абонемент закончился</p>
              <p className="text-sm text-white/90 mt-0.5">последняя была {fmtShort(p.end)}</p>
            </>
          )}
          {p.hasPass && p.total > 0 && (
            <div className="mt-3">
              <div className="flex gap-1">
                {Array.from({ length: p.total }).map((_, i) => (
                  <i key={i} className={clsx('h-[7px] flex-1 rounded-full', i < p.done ? 'bg-white' : 'bg-white/30')} />
                ))}
              </div>
              <div className="flex justify-between text-[13px] text-white/90 mt-1.5">
                <span>пройдено {p.done}</span>
                <span>всего {p.total}</span>
              </div>
            </div>
          )}
        </div>
      </section>

      <button onClick={() => setPay(true)} className="w-full py-3.5 rounded-[14px] bg-primary text-white font-semibold">
        Внести оплату
      </button>

      {p.hasPass && (
        <section className="bg-white rounded-[20px] shadow p-4">
          <PassCalendar sessions={p.sessions} today={p.today} onPick={setDay} />
          <div className="flex items-center gap-2.5 mt-3 pt-3 border-t border-gray-100">
            <span className="w-[38px] h-[38px] rounded-full bg-[#E2EEF6] text-[#2F6088] flex items-center justify-center shrink-0">
              <Snowflake className="w-[18px] h-[18px]" />
            </span>
            <span className="text-[13.5px] text-gray-500">
              <b className="block text-[14.5px] font-semibold text-gray-900">
                Заморозки: осталось {p.freezesLeft} из {p.freezes}
              </b>
              Нажмите на день, чтобы изменить отметку
            </span>
          </div>
        </section>
      )}

      {/* Оплаты: свёрнуты, в заголовке — сколько их и когда последняя */}
      {p.passes.length > 0 && (
        <section className="bg-white rounded-[20px] shadow">
          <button
            onClick={() => setPaysOpen((v) => !v)}
            aria-expanded={paysOpen}
            className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
          >
            <span className="flex-1 min-w-0 truncate font-bold text-gray-900">
              Оплаты
              <span className="ml-2 text-[13px] font-normal text-gray-500">
                {p.passes.length} · последняя {fmtShort(p.passes[0].paidAt)}
              </span>
            </span>
            <span className="text-[13.5px] font-medium text-primary-dark">{paysOpen ? 'Скрыть' : 'Показать'}</span>
            <ChevronDown className={`w-[18px] h-[18px] text-gray-500 transition-transform ${paysOpen ? 'rotate-180' : ''}`} />
          </button>
          {paysOpen && (
            <div className="divide-y divide-[#EFECE4] px-4 pb-2">
              {p.passes.map((x: any) => (
                <div key={x.id} className="flex items-center gap-2 py-2.5">
                  <div className="flex-1 min-w-0">
                    <p className="text-[15px] font-semibold text-gray-900 truncate">
                      {x.total} {plural(x.total, 'тренировка', 'тренировки', 'тренировок')}
                    </p>
                    <p className="text-[12.5px] text-gray-500 truncate">
                      {fmtShort(x.paidAt)} · с {fmtShort(x.startDate)}
                    </p>
                  </div>
                  <span className="text-[15px] font-semibold text-gray-900 whitespace-nowrap tabular-nums">
                    {money(x.amount)}
                  </span>
                  <button
                    aria-label="Удалить оплату"
                    onClick={() => {
                      if (confirm('Удалить эту оплату? Календарь клиентки пересчитается.')) del.mutate(x.id)
                    }}
                    className="p-1 -mr-1 text-gray-300 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {pay && (
        <PaySheet
          clientId={clientId}
          name={name}
          defaultDays={p.days}
          defaultTime={p.time}
          after={left > 0 ? p.end : null}
          onClose={() => setPay(false)}
          onSaved={() => {
            setPay(false)
            refresh()
          }}
        />
      )}
      {day && (
        <DaySheet
          clientId={clientId}
          name={name}
          date={day.date}
          st={day.st}
          freezesLeft={p.freezesLeft}
          onClose={() => setDay(null)}
          onSaved={() => {
            setDay(null)
            refresh()
          }}
        />
      )}
    </div>
  )
}
