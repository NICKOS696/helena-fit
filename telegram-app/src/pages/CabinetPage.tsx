import { useEffect, useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { hasNativeBack } from '@/components/HeaderBack'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  CalendarClock,
  Coffee,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Dumbbell,
  Send,
  Snowflake,
  X,
} from 'lucide-react'
import clsx from 'clsx'
import { clientsApi } from '@/lib/api'
import { haptic, tg } from '@/lib/telegram'
import { pluralize } from '@/utils/plural'

// Кабинет личной клиентки: абонемент, календарь тренировок, заморозки, отчёты.
// Оплаты вносит Елена в админке — к Payme этот раздел отношения не имеет.

// Ник Елены в Telegram для кнопки «Написать Елене». Пусто — кнопка не показывается.
const ELENA_USERNAME = 'Readytowinnow'

type St = 'done' | 'plan' | 'frozen' | 'gift' | 'missed' | 'off'
interface Session {
  date: string
  st: St
  passId: string
}

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const MONTHS_ACC = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']
const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота']
const ANGLE_COUNT = 4

const parts = (iso: string) => iso.split('-').map(Number) as [number, number, number]
const fmtShort = (iso: string) => {
  const [, m, d] = parts(iso)
  return `${d} ${MONTHS_GEN[m - 1]}`
}
const fmtDay = (iso: string) => {
  const [y, m, d] = parts(iso)
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${wd[0].toUpperCase()}${wd.slice(1)}, ${d} ${MONTHS_GEN[m - 1]}`
}
const money = (n: number) => `${n.toLocaleString('ru-RU').replace(/,/g, ' ')} сум`
const num = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',')
const delta = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + num(Math.abs(n))
// день по Ташкенту (UTC+5) для дат из базы
const dayKey = (d: string) =>
  new Date(new Date(d).getTime() + 5 * 3600 * 1000).toISOString().slice(0, 10)

const HERO_BG = 'linear-gradient(135deg,#5E6A48 0%,#7F8B66 55%,#A3AD8A 100%)'

export const CabinetPage = () => {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [shift, setShift] = useState(0) // сдвиг месяца в календаре
  const [sheetDate, setSheetDate] = useState<string | null>(null)
  // «Мои оплаты» — отдельный адрес, чтобы работала системная кнопка «Назад»
  const showPay = useLocation().pathname.endsWith('/payments')
  useEffect(() => {
    const bb = (tg as any)?.BackButton
    if (!bb || !showPay) return
    const handler = () => navigate(-1)
    bb.onClick(handler)
    bb.show()
    return () => {
      bb.hide()
      bb.offClick(handler)
    }
  }, [showPay, navigate])
  const [error, setError] = useState('')

  const { data: meData, isLoading: meLoading } = useQuery({
    queryKey: ['client-me'],
    queryFn: () => clientsApi.getMe(),
  })
  const isClient = meData?.data?.isClient

  const { data: passData, isLoading: passLoading } = useQuery({
    queryKey: ['client-pass'],
    queryFn: () => clientsApi.getPass(),
    enabled: !!isClient,
  })
  const { data: measData } = useQuery({
    queryKey: ['client-measurements'],
    queryFn: () => clientsApi.getMeasurements(),
    enabled: !!isClient,
  })
  const { data: photosData } = useQuery({
    queryKey: ['client-photos'],
    queryFn: () => clientsApi.getPhotos(),
    enabled: !!isClient,
  })

  const pass = passData?.data
  const sessions: Session[] = useMemo(() => pass?.sessions || [], [pass])
  const byDate = useMemo(() => {
    const m: Record<string, Session> = {}
    for (const s of sessions) m[s.date] = s
    return m
  }, [sessions])
  const today: string = pass?.today || new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10)

  const freezeMut = useMutation({
    mutationFn: (v: { date: string; undo: boolean }) =>
      v.undo ? clientsApi.unfreezeDay(v.date) : clientsApi.freezeDay(v.date),
    onSuccess: (res) => {
      haptic.notify('success')
      qc.setQueryData(['client-pass'], res)
      setSheetDate(null)
      setError('')
    },
    onError: (e: any) => {
      setError(e?.response?.data?.message || 'Не получилось. Попробуйте ещё раз')
    },
  })

  // Результат по весу: первый замер → последний
  const result = useMemo(() => {
    const list: any[] = [...(measData?.data || [])]
      .filter((m) => m.weight != null)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    if (list.length < 2) return { count: (measData?.data || []).length, diff: null as number | null, since: '' }
    const a = list[0]
    const b = list[list.length - 1]
    return { count: list.length, diff: b.weight - a.weight, since: fmtShort(dayKey(a.date)) }
  }, [measData])

  // Отчёты за текущий месяц: замеры и фото (четыре ракурса)
  const report = useMemo(() => {
    const ym = today.slice(0, 7)
    const measDone = (measData?.data || []).some((m: any) => dayKey(m.date).slice(0, 7) === ym)
    const days = new Map<string, Set<string>>()
    for (const p of photosData?.data || []) {
      const k = dayKey(p.date)
      if (k.slice(0, 7) !== ym) continue
      if (!days.has(k)) days.set(k, new Set())
      days.get(k)!.add(p.angle)
    }
    const photoCount = Math.max(0, ...[...days.values()].map((s) => s.size))
    // Срок: месяц с последних замеров (как в напоминаниях бота)
    const lastDay = (measData?.data || [])
      .map((m: any) => dayKey(m.date))
      .sort()
      .pop() as string | undefined
    let due: string | null = null
    if (lastDay) {
      const [y, mo, d] = lastDay.split('-').map(Number)
      const lastOfNext = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate()
      due = new Date(Date.UTC(y, mo, Math.min(d, lastOfNext))).toISOString().slice(0, 10)
    }
    return { measDone, photoCount, photoDone: photoCount >= ANGLE_COUNT, due, hasAny: !!lastDay }
  }, [measData, photosData, today])

  if (meLoading || (isClient && passLoading)) {
    return <div className="p-4 text-center text-text-secondary pt-16">Загрузка…</div>
  }
  if (!isClient) return <Navigate to="/profile" replace />

  const monthName = MONTHS_ACC[Number(today.slice(5, 7)) - 1]
  const reportsDone = report.measDone && report.photoDone
  // Строка про срок сдачи отчёта
  const deadline = !report.hasAny
    ? { text: 'Первый отчёт: сдай, как будешь готова', tone: 'text-text-secondary' }
    : report.measDone
      ? { text: 'Замеры есть, осталось загрузить фото', tone: 'text-[#9A6A16]' }
      : report.due! > today
        ? { text: `Сдать до ${fmtShort(report.due!)}`, tone: 'text-text-secondary' }
        : report.due === today
          ? { text: 'Срок сдачи сегодня', tone: 'text-[#9A6A16]' }
          : { text: `Срок был ${fmtShort(report.due!)}, сдай сегодня`, tone: 'text-[#B24E38]' }
  const doneCount = (report.measDone ? 1 : 0) + (report.photoDone ? 1 : 0)
  const hasPass = !!pass?.hasPass
  const left: number = pass?.left || 0
  const total: number = pass?.total || 0
  const done: number = pass?.done || 0

  // ===== Экран «Мои оплаты» =====
  if (showPay) {
    return (
      <div className="p-4 space-y-4">
        {!hasNativeBack() && (
          <button
            onClick={() => navigate('/cabinet')}
            className="inline-flex items-center gap-1 text-primary-dark font-semibold text-[15px]"
          >
            <ChevronLeft className="w-[18px] h-[18px]" />
            Мой кабинет
          </button>
        )}
        <h1 className="text-2xl font-bold text-text-primary">Мои оплаты</h1>
        {(pass?.passes || []).length === 0 && (
          <div className="bg-white rounded-[20px] shadow-card px-6 py-14 flex flex-col items-center text-center">
            <span className="w-16 h-16 rounded-full bg-[#EDF0E4] text-primary-dark flex items-center justify-center mb-4">
              <CreditCard className="w-7 h-7" strokeWidth={1.7} />
            </span>
            <p className="text-[17px] font-bold text-text-primary">Оплат пока нет</p>
            <p className="text-sm text-text-secondary mt-1.5 max-w-[250px]">
              Когда Елена внесёт оплату за абонемент, она появится здесь: пакет, дата и сумма
            </p>
          </div>
        )}
        <div className="bg-white rounded-[20px] shadow-card divide-y divide-[#EFECE4]">
          {(pass?.passes || []).map((p: any) => (
            <div key={p.id} className="flex items-center gap-3 px-4 py-3.5">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-text-primary">
                  Пакет на {p.total} {pluralize(p.total, 'тренировку', 'тренировки', 'тренировок')}
                </p>
                <p className="text-[13px] text-text-secondary">оплачено {fmtShort(p.paidAt)}</p>
              </div>
              <span className="font-bold text-text-primary whitespace-nowrap tabular-nums">
                {money(p.amount)}
              </span>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // ===== Календарь =====
  const [ty, tm] = parts(today)
  const first = new Date(Date.UTC(ty, tm - 1 + shift, 1))
  const cy = first.getUTCFullYear()
  const cm = first.getUTCMonth()
  const daysInMonth = new Date(Date.UTC(cy, cm + 1, 0)).getUTCDate()
  const lead = (first.getUTCDay() + 6) % 7
  const iso = (d: number) => `${cy}-${String(cm + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`

  const tileCls: Record<string, string> = {
    done: 'bg-primary text-white font-bold',
    plan: 'bg-[#EDF0E4] text-primary-dark font-bold shadow-[inset_0_0_0_1px_#DCE3CC]',
    frozen: 'bg-[#E2EEF6] text-[#2F6088] font-bold',
    missed: 'bg-[#F6E6DC] text-[#A8623C] font-bold',
    off: 'bg-[#FBF0D2] text-[#96711F] font-bold border border-dashed border-[#DDBE73]',
  }
  const tileIcon = (st: string) =>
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

  const sheet = sheetDate ? byDate[sheetDate] : null
  const deadlineText = pass?.time
    ? 'Заморозить можно не позже чем за 2 часа до тренировки.'
    : 'Заморозить можно не позже чем накануне тренировки.'

  const writeElena = () => {
    const url = `https://t.me/${ELENA_USERNAME}`
    const w: any = tg
    if (w?.openTelegramLink) w.openTelegramLink(url)
    else window.open(url, '_blank')
  }

  return (
    <div className="p-4 space-y-4">
      {/* Главная карточка: абонемент + результат */}
      <section
        className="relative overflow-hidden rounded-card shadow-card text-white p-[18px]"
        style={{ background: hasPass && left > 0 ? HERO_BG : 'linear-gradient(135deg,#8B8A82,#A9A79E)' }}
      >
        <span className="absolute -top-16 -left-10 w-44 h-44 rounded-full bg-white/10" />
        {hasPass && left > 0 && (
          <span className="absolute -top-5 right-1 text-[130px] leading-none font-bold text-white/15 select-none">
            {left}
          </span>
        )}
        <div className="relative">
          {!hasPass ? (
            <>
              <p className="text-2xl font-bold leading-tight">Абонемент пока не внесён</p>
              <p className="text-sm text-white/90 mt-1">
                Как только Елена внесёт оплату, здесь появится календарь тренировок
              </p>
            </>
          ) : left > 0 ? (
            <>
              <p className="text-2xl font-bold leading-tight">
                Осталось {left} {pluralize(left, 'тренировка', 'тренировки', 'тренировок')}
              </p>
              <p className="text-sm text-white/90 mt-0.5">абонемент до {fmtShort(pass.end)}</p>
            </>
          ) : (
            <>
              <p className="text-2xl font-bold leading-tight">Абонемент закончился</p>
              <p className="text-sm text-white/90 mt-0.5">последняя была {fmtShort(pass.end)}</p>
            </>
          )}
          {hasPass && total > 0 && (
            <div className="mt-3">
              <div className="flex gap-1">
                {Array.from({ length: total }).map((_, i) => (
                  <i
                    key={i}
                    className={clsx('h-[7px] flex-1 rounded-full', i < done ? 'bg-white' : 'bg-white/30')}
                  />
                ))}
              </div>
              <div className="flex justify-between text-[13px] text-white/90 mt-1.5">
                <span>пройдено {done}</span>
                <span>всего {total}</span>
              </div>
            </div>
          )}
          <button
            onClick={() => navigate('/progress')}
            className="w-full flex items-center justify-between text-left mt-3 pt-3 border-t border-white/20 active:opacity-80"
          >
            <span>
              <span className="block text-[13px] text-white/90">
                {result.diff != null ? `Мой результат с ${result.since}` : 'Мой результат'}
              </span>
              {result.diff != null ? (
                <span className="block text-[28px] leading-tight font-bold tracking-tight">
                  {delta(result.diff)}
                  <span className="text-[15px] font-semibold opacity-90"> кг</span>
                </span>
              ) : (
                <span className="block text-sm font-semibold mt-0.5">
                  {result.count ? 'появится после второго замера' : 'появится после первых замеров'}
                </span>
              )}
            </span>
            <span className="h-7 pl-3 pr-1.5 rounded-full bg-white/20 flex items-center gap-0.5 shrink-0 text-[13px] font-medium">
              Подробнее
              <ChevronRight className="w-4 h-4" />
            </span>
          </button>
        </div>
      </section>

      {/* Скоро закончится */}
      {hasPass && left > 0 && left <= 2 && (
        <section className="bg-white rounded-card shadow-card p-4">
          <div className="flex items-start gap-3">
            <span className="w-[38px] h-[38px] rounded-full bg-[#FBF0DA] text-[#9A6A16] flex items-center justify-center shrink-0">
              <Bell className="w-[18px] h-[18px]" />
            </span>
            <div>
              <p className="font-semibold text-text-primary">Абонемент скоро закончится</p>
              <p className="text-[13.5px] text-text-secondary">
                Последняя тренировка {fmtShort(pass.end)}. Продлите заранее, чтобы не прерываться.
              </p>
            </div>
          </div>
          {ELENA_USERNAME && (
            <button
              onClick={writeElena}
              className="w-full mt-3 py-3 rounded-[11px] bg-primary/10 text-primary-dark font-semibold active:scale-[0.98] transition-transform"
            >
              Написать Елене
            </button>
          )}
        </section>
      )}

      {/* Отчёты за месяц — пока не сданы, стоят над календарём */}
      {!reportsDone && (
        <section className="bg-white rounded-card shadow-card p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold text-text-primary">Отчёты за {monthName}</h2>
            <span className="text-[13.5px] text-text-secondary">сдано {doneCount} из 2</span>
          </div>
          <p className={clsx('flex items-center gap-1.5 text-[13px] font-normal mt-1', deadline.tone)}>
            <CalendarClock className="w-4 h-4 shrink-0" />
            {deadline.text}
          </p>
          <div className="flex gap-1.5 mt-2.5">
            <i className={clsx('h-1.5 flex-1 rounded-full', doneCount > 0 ? 'bg-primary' : 'bg-[#EBE7DD]')} />
            <i className={clsx('h-1.5 flex-1 rounded-full', doneCount > 1 ? 'bg-primary' : 'bg-[#EBE7DD]')} />
          </div>
          <div className="mt-3 space-y-3">
            {[
              {
                n: 1,
                ok: report.measDone,
                title: 'Замеры',
                sub: report.measDone ? 'внесены' : 'шесть замеров',
                btn: 'Внести',
                open: 'meas',
              },
              {
                n: 2,
                ok: report.photoDone,
                title: 'Фото',
                sub: report.photoDone
                  ? 'сданы'
                  : report.photoCount
                    ? `загружено ${report.photoCount} из ${ANGLE_COUNT}`
                    : 'четыре ракурса',
                btn: report.photoCount ? 'Догрузить' : 'Загрузить',
                open: 'photo',
              },
            ].map((s) => (
              <div key={s.n} className="flex items-center gap-3">
                <span
                  className={clsx(
                    'w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm shrink-0',
                    s.ok ? 'bg-primary text-white' : 'text-primary-dark shadow-[inset_0_0_0_2px_#717C5A]',
                  )}
                >
                  {s.ok ? <Check className="w-4 h-4" strokeWidth={2.6} /> : s.n}
                </span>
                <span className="flex-1 min-w-0">
                  <span className={clsx('block font-semibold', s.ok ? 'text-text-secondary' : 'text-text-primary')}>
                    {s.title}
                  </span>
                  <span className="block text-[13px] text-text-secondary">{s.sub}</span>
                </span>
                {!s.ok && (
                  <button
                    onClick={() => {
                      haptic.selection()
                      navigate('/progress', { state: { open: s.open } })
                    }}
                    className="w-[104px] py-2.5 rounded-[11px] bg-primary text-white text-sm font-semibold active:scale-95 transition-transform"
                  >
                    {s.btn}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Календарь */}
      {hasPass && (
        <section className="bg-white rounded-card shadow-card p-4">
          <div className="flex items-center gap-2">
            <strong className="flex-1 text-[17px] text-text-primary">
              {MONTHS[cm]} {cy}
            </strong>
            <button
              onClick={() => setShift((v) => v - 1)}
              aria-label="Предыдущий месяц"
              className="w-8 h-8 rounded-full flex items-center justify-center text-primary-dark shadow-[inset_0_0_0_1px_#E4E0D6]"
            >
              <ChevronLeft className="w-[18px] h-[18px]" />
            </button>
            <button
              onClick={() => setShift((v) => v + 1)}
              aria-label="Следующий месяц"
              className="w-8 h-8 rounded-full flex items-center justify-center text-primary-dark shadow-[inset_0_0_0_1px_#E4E0D6]"
            >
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
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const d = i + 1
              const k = iso(d)
              const s = byDate[k]
              const st = s ? (s.st === 'gift' ? 'frozen' : s.st) : null
              const base =
                'h-[46px] rounded-[13px] flex flex-col items-center justify-center gap-[3px] text-[13px] leading-none tabular-nums w-full'
              if (!st) {
                return (
                  <span
                    key={k}
                    className={clsx(
                      base,
                      k === today
                        ? 'text-text-primary font-bold shadow-[inset_0_0_0_1.5px_#717C5A]'
                        : 'text-[#A8A69D]',
                    )}
                  >
                    {d}
                  </span>
                )
              }
              return (
                <button
                  key={k}
                  aria-label={fmtDay(k)}
                  onClick={() => {
                    haptic.selection()
                    setError('')
                    setSheetDate(k)
                  }}
                  className={clsx(base, tileCls[st], 'active:scale-95 transition-transform')}
                >
                  <span>{d}</span>
                  {tileIcon(st)}
                </button>
              )
            })}
          </div>
          <div className="flex flex-wrap justify-between gap-x-2 gap-y-1.5 text-[13px] text-text-secondary mt-3">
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
          <div className="flex items-center gap-2.5 mt-3 pt-3 border-t border-gray-100">
            <span className="w-[38px] h-[38px] rounded-full bg-[#E2EEF6] text-[#2F6088] flex items-center justify-center shrink-0">
              <Snowflake className="w-[18px] h-[18px]" />
            </span>
            <span className="text-[13.5px] text-text-secondary">
              <b className="block text-[14.5px] font-semibold text-text-primary">
                Заморозки: осталось {pass.freezesLeft} из {pass.freezes}
              </b>
              Не получается прийти? Нажмите на день тренировки
            </span>
          </div>
        </section>
      )}

      {/* Отчёты сданы — одна строка */}
      {reportsDone && (
        <button
          onClick={() => navigate('/progress')}
          className="w-full flex items-center gap-3 bg-white rounded-card shadow-card p-4 text-left active:scale-[0.98] transition-transform"
        >
          <span className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center shrink-0">
            <Check className="w-4 h-4" strokeWidth={2.6} />
          </span>
          <span className="flex-1">
            <b className="block text-text-primary">Отчёты за {monthName} сданы</b>
            <span className="block text-[13px] text-text-secondary">
              {report.due ? `следующий отчёт до ${fmtShort(report.due)}` : 'замеры и фото'}
            </span>
          </span>
          <ChevronRight className="w-[18px] h-[18px] text-gray-300" />
        </button>
      )}

      {/* Оплаты и связь */}
      <div className="flex bg-white rounded-card shadow-card py-1.5 px-1">
        <button
          onClick={() => navigate('/cabinet/payments')}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 text-[14.5px] font-semibold text-text-primary"
        >
          <CreditCard className="w-[19px] h-[19px] text-primary" strokeWidth={1.9} />
          Мои оплаты
        </button>
        {ELENA_USERNAME && (
          <button
            onClick={writeElena}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 text-[14.5px] font-semibold text-text-primary border-l border-gray-100"
          >
            <Send className="w-[19px] h-[19px] text-primary" strokeWidth={1.9} />
            Чат с Еленой
          </button>
        )}
      </div>

      {/* Шторка дня. Закрывается только кнопкой, чтобы не терять случайным касанием */}
      {sheet && sheetDate && (
        <div data-no-swipe-back className="fixed inset-0 z-[70] flex items-end justify-center">
          <div className="absolute inset-0 bg-black/50" />
          <div
            className="relative w-full max-w-md bg-white rounded-t-2xl p-5 space-y-3"
            style={{ paddingBottom: 'calc(1.25rem + var(--app-safe-bottom))' }}
          >
            <h3 className="text-lg font-bold text-text-primary">{fmtDay(sheetDate)}</h3>
            {sheet.st === 'plan' && pass.freezesLeft > 0 && (
              <>
                <p className="text-sm text-text-secondary">
                  Не получается прийти? Заморозьте этот день. Тренировка не сгорит, абонемент
                  продлится на одно занятие.
                </p>
                <p className="text-sm text-text-secondary">
                  Заморозок после этого останется: {pass.freezesLeft - 1}. {deadlineText}
                </p>
                <button
                  disabled={freezeMut.isPending}
                  onClick={() => freezeMut.mutate({ date: sheetDate, undo: false })}
                  className="w-full flex items-center justify-center gap-2 py-3.5 rounded-[14px] bg-[#E2EEF6] text-[#2F6088] font-semibold disabled:opacity-50 active:scale-[0.98] transition-transform"
                >
                  <Snowflake className="w-[18px] h-[18px]" />
                  {freezeMut.isPending ? 'Сохраняю…' : 'Заморозить этот день'}
                </button>
              </>
            )}
            {sheet.st === 'plan' && pass.freezesLeft <= 0 && (
              <p className="text-sm text-text-secondary">
                Заморозки на этот абонемент закончились. Если не получается прийти, напишите Елене.
              </p>
            )}
            {sheet.st === 'frozen' && sheetDate >= today && (
              <>
                <p className="text-sm text-text-secondary">
                  Вы заморозили этот день. Планы изменились? Тренировку можно вернуть, заморозка
                  тоже вернётся.
                </p>
                <button
                  disabled={freezeMut.isPending}
                  onClick={() => freezeMut.mutate({ date: sheetDate, undo: true })}
                  className="w-full py-3.5 rounded-[14px] bg-primary/10 text-primary-dark font-semibold disabled:opacity-50 active:scale-[0.98] transition-transform"
                >
                  {freezeMut.isPending ? 'Сохраняю…' : 'Вернуть тренировку'}
                </button>
              </>
            )}
            {sheet.st === 'frozen' && sheetDate < today && (
              <p className="text-sm text-text-secondary">День заморожен.</p>
            )}
            {sheet.st === 'off' && (
              <p className="text-sm text-text-secondary">
                В этот день тренировок нет, это выходной. Тренировка не сгорела и заморозка не
                потрачена: она перенесена в конец абонемента.
              </p>
            )}
            {sheet.st === 'gift' && (
              <p className="text-sm text-text-secondary">День заморожен Еленой, ваша заморозка не потрачена.</p>
            )}
            {sheet.st === 'done' && <p className="text-sm text-text-secondary">Тренировка была.</p>}
            {sheet.st === 'missed' && (
              <p className="text-sm text-text-secondary">
                Пропуск, тренировка списана. Если это ошибка, напишите Елене.
              </p>
            )}
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              onClick={() => {
                setSheetDate(null)
                setError('')
              }}
              className="w-full py-3.5 rounded-[14px] bg-[#F1EEE7] text-text-primary font-semibold"
            >
              Закрыть
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
