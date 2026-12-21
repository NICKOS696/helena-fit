import { useEffect, useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Coffee, Check, ChevronLeft, ChevronRight, CreditCard, Search } from 'lucide-react'
import clsx from 'clsx'
import { adminClientsApi, adminPassesApi, adminUsersApi } from '@/lib/api'
import {
  MONTHS,
  Session,
  addDays,
  clientName,
  fmtDay,
  fmtDays,
  fmtShort,
  initials,
  money,
  plural,
} from '@/lib/passes'
import { PaySheet } from '@/components/clients/PaySheet'
import { DaySheet } from '@/components/clients/DaySheet'
import { DayOff, DaysOffSheet } from '@/components/clients/DaysOffSheet'

const HERO = 'linear-gradient(135deg,#5E6A48 0%,#7F8B66 55%,#A3AD8A 100%)'
const CARD = 'bg-white rounded-[20px] shadow-[0_1px_2px_rgba(60,50,30,.04),0_6px_20px_rgba(60,50,30,.06)]'

const ST_PILL: Record<string, [string, string]> = {
  done: ['была', 'bg-[#EDF0E4] text-primary-dark'],
  plan: ['придёт', 'bg-[#EDF0E4] text-primary-dark'],
  missed: ['не пришла', 'bg-[#EFEDE7] text-[#6f6d65]'],
  frozen: ['заморозка', 'bg-[#E2EEF6] text-[#2F6088]'],
  gift: ['заморозка', 'bg-[#E2EEF6] text-[#2F6088]'],
  off: ['выходной', 'bg-[#FBF0D2] text-[#96711F]'],
}

// Отчёты клиентки: когда были последние замеры и фото и не прошёл ли срок.
// Срок — месяц с прошлого раза (как в напоминаниях бота).
const dShort = (iso: string) =>
  new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '')
const monthPassed = (iso: string) => {
  const due = new Date(iso)
  due.setMonth(due.getMonth() + 1)
  return Date.now() >= due.getTime()
}
const reportInfo = (r: any) => {
  const m = r?.lastMeasurement
  const ph = r?.lastPhoto
  const meas = !m
    ? { text: 'замеров нет', late: true }
    : monthPassed(m.date)
      ? { text: `замеры ${dShort(m.date)} · просрочены`, late: true }
      : { text: `замеры ${dShort(m.date)}`, late: false }
  const photo = !ph
    ? { text: 'фото нет', late: true }
    : monthPassed(ph.date)
      ? { text: `фото ${dShort(ph.date)} · просрочены`, late: true }
      : ph.count < 4
        ? { text: `фото ${dShort(ph.date)} · ${ph.count} из 4`, late: true }
        : { text: `фото ${dShort(ph.date)}`, late: false }
  return { meas, photo, late: meas.late || photo.late }
}

// Аватарка из Telegram; если её нет или она не загрузилась — инициалы
const Avatar = ({ name, grey, src }: { name: string; grey?: boolean; src?: string | null }) => {
  const [broken, setBroken] = useState(false)
  if (src && !broken)
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className={clsx('w-[38px] h-[38px] rounded-full object-cover shrink-0 bg-[#EFEDE7]', grey && 'opacity-80')}
      />
    )
  return (
    <span
      className={clsx(
        'w-[38px] h-[38px] rounded-full flex items-center justify-center shrink-0 font-bold text-[13px]',
        grey ? 'bg-[#EFEDE7] text-[#6f6d65]' : 'bg-[#EDF0E4] text-primary-dark',
      )}
    >
      {initials(name)}
    </span>
  )
}

// Кабинет тренера на телефоне: кто придёт, кому пора продлить, клиентки и пользователи
export const ClientsPage = () => {
  const navigate = useNavigate()
  const qc = useQueryClient()
  // Вкладка и внутренний экран живут в адресе: жест «назад» возвращает на шаг назад
  // внутри «Клиентов», а после карточки клиентки открывается та же вкладка
  const [sp, setSp] = useSearchParams()
  const tab: 'cl' | 'us' = sp.get('tab') === 'us' ? 'us' : 'cl'
  const setTab = (t: 'cl' | 'us') => setSp(t === 'us' ? { tab: 'us' } : {}, { replace: true })
  type View = { kind: 'home' } | { kind: 'day'; date: string } | { kind: 'money' }
  const vDate = sp.get('d') || ''
  const view: View =
    sp.get('v') === 'money'
      ? { kind: 'money' }
      : sp.get('v') === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(vDate)
        ? { kind: 'day', date: vDate }
        : { kind: 'home' }
  const setView = (v: View) => {
    if (v.kind === 'home') {
      // назад по истории; если экран открыли по прямой ссылке — просто на главный
      if (view.kind !== 'home' && window.history.length > 1) navigate(-1)
      else setSp({}, { replace: true })
    } else {
      setSp(v.kind === 'day' ? { v: 'day', d: v.date } : { v: 'money' }, { replace: view.kind !== 'home' })
      window.scrollTo(0, 0)
    }
  }
  const [monthShift, setMonthShift] = useState(0)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [showArchive, setShowArchive] = useState(false)
  const [onlyLate, setOnlyLate] = useState(false)
  const [pay, setPay] = useState<any>(null)
  const [mark, setMark] = useState<{ c: any; s: Session } | null>(null)
  // Выходные зала: null — закрыто, строка — открыто с этой датой ('' — без даты)
  const [offSheet, setOffSheet] = useState<string | null>(null)

  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 350)
    return () => clearTimeout(t)
  }, [search])

  const { data: ovData, isLoading } = useQuery({
    queryKey: ['admin-passes-overview'],
    queryFn: () => adminPassesApi.overview(),
  })
  const { data: listData } = useQuery({
    queryKey: ['admin-clients'],
    queryFn: () => adminClientsApi.list(),
  })
  const { data: usersData, isFetching: usersLoading } = useQuery({
    queryKey: ['admin-users', query, '', ''],
    queryFn: () => adminUsersApi.getUsers(query || undefined),
    enabled: tab === 'us',
  })

  const today: string = ovData?.data?.today || ''
  const clients: any[] = useMemo(() => ovData?.data?.clients || [], [ovData])
  const daysOff: DayOff[] = useMemo(() => ovData?.data?.daysOff || [], [ovData])
  const all: any[] = listData?.data || []
  const archived = all.filter((c) => c.status !== 'ACTIVE')
  const clientUserIds = new Set(all.filter((c) => c.status === 'ACTIVE').map((c) => c.user?.id))

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin-passes-overview'] })
    qc.invalidateQueries({ queryKey: ['admin-clients'] })
  }
  const markClient = useMutation({
    mutationFn: (userId: string) => adminClientsApi.mark(userId),
    onSuccess: (res: any) => {
      refresh()
      const id = res?.data?.id
      if (id) navigate(`/clients/${id}?pay=1`)
    },
  })

  // Ближайший день, когда кто-то придёт, и последний прошедший день тренировок
  const { nextDay, lastDay } = useMemo(() => {
    let next = ''
    let last = ''
    for (const c of clients)
      for (const s of c.sessions as Session[]) {
        if (s.date >= today && s.st === 'plan' && (!next || s.date < next)) next = s.date
        if (s.date <= today && (!last || s.date > last)) last = s.date
      }
    return { nextDay: next, lastDay: last }
  }, [clients, today])

  const onDay = (date: string) =>
    clients
      .map((c) => ({ c, s: (c.sessions as Session[]).find((x) => x.date === date) }))
      .filter((r): r is { c: any; s: Session } => !!r.s)

  if (isLoading) return <p className="text-center text-gray-500 py-16">Загрузка…</p>

  const wrap = 'p-4 md:p-8 max-w-xl mx-auto space-y-4'
  const back = (
    <button
      onClick={() => setView({ kind: 'home' })}
      className="hidden md:inline-flex items-center gap-1 text-primary-dark font-semibold text-[15px]"
    >
      <ChevronLeft className="w-[18px] h-[18px]" />
      Назад
    </button>
  )
  const sheets = (
    <>
      {pay && (
        <PaySheet
          clientId={pay.id}
          name={clientName(pay)}
          defaultDays={pay.days}
          defaultTime={pay.time}
          after={pay.left > 0 ? pay.end : null}
          onClose={() => setPay(null)}
          onSaved={() => {
            setPay(null)
            refresh()
          }}
        />
      )}
      {offSheet !== null && (
        <DaysOffSheet
          daysOff={daysOff}
          initialDate={offSheet || undefined}
          onClose={() => setOffSheet(null)}
          onChanged={refresh}
        />
      )}
      {mark && (
        <DaySheet
          clientId={mark.c.id}
          name={clientName(mark.c)}
          date={mark.s.date}
          st={mark.s.st}
          freezesLeft={mark.c.freezesLeft}
          onClose={() => setMark(null)}
          onSaved={() => {
            setMark(null)
            refresh()
          }}
        />
      )}
    </>
  )

  // ===== День: кто пришёл / придёт =====
  if (view.kind === 'day') {
    const rows = onDay(view.date)
    return (
      <div className={wrap}>
        {back}
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{fmtDay(view.date)}</h1>
          <p className="text-[13.5px] text-gray-500">
            {view.date < today
              ? 'Все отмечены сами. Кто-то не пришёл? Нажмите на неё.'
              : 'Нажмите на клиентку, чтобы заморозить день или отметить.'}
          </p>
          {view.date >= today && (
            <button
              onClick={() => setOffSheet(view.date)}
              className="mt-2 inline-flex items-center gap-1.5 text-[14px] font-medium text-primary-dark"
            >
              <Coffee className="w-4 h-4" />
              {daysOff.some((d) => d.date === view.date) ? 'Это выходной для всех' : 'Сделать этот день выходным для всех'}
            </button>
          )}
        </div>
        <section className={clsx(CARD, 'divide-y divide-[#EFECE4]')}>
          {rows.length === 0 && <p className="p-4 text-sm text-gray-500">Никого нет</p>}
          {rows.map(({ c, s }) => (
            <button key={c.id} onClick={() => setMark({ c, s })} className="w-full flex items-center gap-3 px-4 py-3.5 text-left">
              <Avatar name={clientName(c)} src={c.user?.photoUrl} />
              <span className="flex-1 min-w-0 font-semibold text-gray-900 truncate">{clientName(c)}</span>
              <span className={clsx('text-[12.5px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap', ST_PILL[s.st][1])}>
                {ST_PILL[s.st][0]}
              </span>
            </button>
          ))}
        </section>
        {sheets}
      </div>
    )
  }

  // ===== Оплаты за месяц =====
  if (view.kind === 'money') {
    const base = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + monthShift, 1))
    const ym = `${base.getUTCFullYear()}-${String(base.getUTCMonth() + 1).padStart(2, '0')}`
    const rows = clients
      .flatMap((c) => (c.passes as any[]).filter((p) => p.paidAt.slice(0, 7) === ym).map((p) => ({ c, p })))
      .sort((a, b) => b.p.paidAt.localeCompare(a.p.paidAt))
    const sum = rows.reduce((a, r) => a + r.p.amount, 0)
    const nav = 'w-8 h-8 rounded-full flex items-center justify-center text-white bg-white/20'
    // Скоро оплата: у кого осталось 3 тренировки и меньше — ближайшие сверху
    const soon = clients
      .filter((c) => c.hasPass && c.left <= 3)
      .map((c) => {
        const last = [...(c.passes as any[])].sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0]
        return { c, amount: (last?.amount as number) || 0 }
      })
      .sort((a, b) => a.c.left - b.c.left || String(a.c.end).localeCompare(String(b.c.end)))
    const soonSum = soon.reduce((a, r) => a + r.amount, 0)
    return (
      <div className={wrap}>
        {back}
        <h1 className="text-2xl font-bold text-gray-900">Оплаты</h1>
        <section className="relative overflow-hidden rounded-[20px] text-white p-[18px]" style={{ background: HERO }}>
          <span className="absolute -top-16 -left-10 w-44 h-44 rounded-full bg-white/10" />
          <div className="relative flex items-end justify-between gap-3">
            <div>
              <p className="text-[13.5px] text-white/90">
                {MONTHS[base.getUTCMonth()]} {base.getUTCFullYear()}
              </p>
              <p className="text-[32px] leading-tight font-bold tabular-nums">{money(sum)}</p>
            </div>
            <div className="flex gap-1.5 pb-1">
              <button onClick={() => setMonthShift((v) => v - 1)} aria-label="Предыдущий месяц" className={nav}>
                <ChevronLeft className="w-[18px] h-[18px]" />
              </button>
              <button
                onClick={() => setMonthShift((v) => Math.min(0, v + 1))}
                aria-label="Следующий месяц"
                disabled={monthShift >= 0}
                className={clsx(nav, 'disabled:opacity-40')}
              >
                <ChevronRight className="w-[18px] h-[18px]" />
              </button>
            </div>
          </div>
        </section>
        {monthShift === 0 && soon.length > 0 && (
          <section className={CARD}>
            <div className="flex items-baseline justify-between gap-3 px-4 pt-3.5 pb-1">
              <h2 className="font-bold text-gray-900">Скоро оплата</h2>
              {soonSum > 0 && (
                <span className="text-[13px] text-gray-500 whitespace-nowrap">примерно {money(soonSum)}</span>
              )}
            </div>
            <div className="divide-y divide-[#EFECE4]">
              {soon.map(({ c, amount }) => (
                <button
                  key={c.id}
                  onClick={() => navigate(`/clients/${c.id}`)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left"
                >
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold text-gray-900 truncate">{clientName(c)}</span>
                    <span className={clsx('block text-[13.5px]', c.left ? 'text-[#9A6A16]' : 'text-[#B24E38]')}>
                      {c.left
                        ? `${plural(c.left, 'осталась', 'осталось', 'осталось')} ${c.left} · до ${fmtShort(c.end)}`
                        : 'абонемент закончился'}
                    </span>
                  </span>
                  {amount > 0 && (
                    <span className="text-[14px] text-gray-500 whitespace-nowrap tabular-nums">{money(amount)}</span>
                  )}
                  <ChevronRight className="w-[18px] h-[18px] text-[#B9B6AC] shrink-0" />
                </button>
              ))}
            </div>
          </section>
        )}
        <section className={clsx(CARD, 'divide-y divide-[#EFECE4]')}>
          {rows.length === 0 && <p className="p-4 text-sm text-gray-500">Оплат за этот месяц нет</p>}
          {rows.map(({ c, p }) => (
            <button
              key={p.id}
              onClick={() => navigate(`/clients/${c.id}`)}
              className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
            >
              <span className="flex-1 min-w-0">
                <span className="block font-semibold text-gray-900 truncate">{clientName(c)}</span>
                <span className="block text-[13.5px] text-gray-500">
                  {fmtShort(p.paidAt)} · {p.total} {plural(p.total, 'тренировка', 'тренировки', 'тренировок')}
                </span>
              </span>
              <span className="font-bold text-gray-900 whitespace-nowrap tabular-nums">{money(p.amount)}</span>
            </button>
          ))}
        </section>
      </div>
    )
  }

  // ===== Главный экран =====
  const come = nextDay ? onDay(nextDay).filter((r) => r.s.st === 'plan') : []
  const when = !nextDay ? '' : nextDay === today ? 'Сегодня' : nextDay === addDays(today, 1) ? 'Завтра' : 'Ближайшая'
  const sorted = [...clients].sort((a, b) => {
    if (a.hasPass !== b.hasPass) return a.hasPass ? 1 : -1
    return a.left - b.left
  })
  const renew = sorted.filter((c) => c.hasPass && c.left <= 2)
  // Отчёты: данные из списка клиентов, сопоставляем по id
  const reports = new Map(all.map((r) => [r.id, reportInfo(r)]))
  const lateCount = sorted.filter((c) => reports.get(c.id)?.late).length
  const shown = onlyLate ? sorted.filter((c) => reports.get(c.id)?.late) : sorted
  const users: any[] = (usersData?.data || []).filter((u: any) => !clientUserIds.has(u.id)).slice(0, 40)
  const userName = (u: any) =>
    [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || (u.username ? `@${u.username}` : `ID ${u.telegramId}`)

  return (
    <div className={wrap}>
      {/* Кто придёт */}
      <button
        disabled={!nextDay}
        onClick={() => nextDay && setView({ kind: 'day', date: nextDay })}
        className="relative overflow-hidden w-full text-left rounded-[20px] text-white p-[18px] shadow"
        style={{ background: HERO }}
      >
        <span className="absolute -top-16 -left-10 w-44 h-44 rounded-full bg-white/10" />
        {come.length > 0 && (
          <span className="absolute -top-5 right-1 text-[130px] leading-none font-bold text-white/15 select-none">
            {come.length}
          </span>
        )}
        <span className="relative block">
          {nextDay ? (
            <>
              <span className="block text-[13.5px] text-white/90">
                {when}, {fmtDay(nextDay).toLowerCase()}
              </span>
              <span className="block text-2xl font-bold leading-tight mt-1">
                {plural(come.length, 'Придёт', 'Придут', 'Придут')} {come.length}{' '}
                {plural(come.length, 'клиентка', 'клиентки', 'клиенток')}
              </span>
              <span className="flex items-center justify-between mt-4">
                <span className="flex">
                  {come.slice(0, 6).map(({ c }, i) => (
                    <i
                      key={c.id}
                      className={clsx(
                        'not-italic w-[34px] h-[34px] rounded-full bg-white/90 text-primary-dark font-bold text-xs flex items-center justify-center ring-2 ring-[#7A8662]',
                        i > 0 && '-ml-2',
                      )}
                    >
                      {initials(clientName(c))}
                    </i>
                  ))}
                </span>
                <span className="w-[30px] h-[30px] rounded-full bg-white/20 flex items-center justify-center">
                  <ChevronRight className="w-4 h-4" />
                </span>
              </span>
            </>
          ) : (
            <>
              <span className="block text-2xl font-bold leading-tight">Тренировок в календаре нет</span>
              <span className="block text-sm text-white/90 mt-1">
                Внесите оплату клиентке, и здесь будет видно, кто придёт
              </span>
            </>
          )}
        </span>
      </button>

      {/* Посещения и оплаты */}
      <div className={clsx(CARD, 'flex py-1.5 px-1')}>
        <button
          disabled={!lastDay}
          onClick={() => lastDay && setView({ kind: 'day', date: lastDay })}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 text-[14.5px] font-semibold text-gray-900 disabled:opacity-40"
        >
          <Check className="w-[19px] h-[19px] text-primary" strokeWidth={1.9} />
          Посещения
        </button>
        <button
          onClick={() => {
            setMonthShift(0)
            setView({ kind: 'money' })
          }}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 text-[14.5px] font-semibold text-gray-900 border-l border-[#EFECE4]"
        >
          <CreditCard className="w-[19px] h-[19px] text-primary" strokeWidth={1.9} />
          Оплаты
        </button>
      </div>

      {/* Выходные зала */}
      <button
        onClick={() => setOffSheet('')}
        className={clsx(CARD, 'w-full flex items-center gap-3 px-4 py-3.5 text-left')}
      >
        <Coffee className="w-5 h-5 text-primary-dark shrink-0" strokeWidth={1.9} />
        <span className="flex-1 min-w-0">
          <span className="block font-semibold text-gray-900">Выходные дни</span>
          <span className="block text-[13.5px] text-gray-500 truncate">
            {(() => {
              const up = daysOff.filter((d) => d.date >= today)
              if (!up.length) return 'Праздник, зал закрыт или вас нет: отметьте день у всех сразу'
              return `Ближайший: ${fmtShort(up[0].date)}${up[0].note ? `, ${up[0].note}` : ''}${up.length > 1 ? ` · ещё ${up.length - 1}` : ''}`
            })()}
          </span>
        </span>
        <ChevronRight className="w-[18px] h-[18px] text-[#B9B6AC] shrink-0" />
      </button>

      {/* Пора продлить */}
      {renew.length > 0 && (
        <section className={CARD}>
          <div className="flex items-center justify-between px-4 pt-3.5 pb-1">
            <h2 className="font-bold text-gray-900">Пора продлить</h2>
            <span className="text-[13.5px] text-gray-500">{renew.length}</span>
          </div>
          <div className="divide-y divide-[#EFECE4]">
            {renew.map((c) => (
              <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                <button onClick={() => navigate(`/clients/${c.id}`)} className="flex items-center gap-3 flex-1 min-w-0 text-left">
                  <Avatar name={clientName(c)} src={c.user?.photoUrl} />
                  <span className="min-w-0">
                    <span className="block font-semibold text-gray-900 truncate">{clientName(c)}</span>
                    <span className={clsx('block text-[13.5px]', c.left ? 'text-[#9A6A16]' : 'text-[#B24E38]')}>
                      {c.left ? `осталось ${c.left} · до ${fmtShort(c.end)}` : 'абонемент закончился'}
                    </span>
                  </span>
                </button>
                <button
                  onClick={() => setPay(c)}
                  className="px-3.5 py-2.5 rounded-[11px] bg-[#EDF0E4] text-primary-dark text-sm font-semibold whitespace-nowrap"
                >
                  Оплата
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Клиентки / Пользователи */}
      <div className="flex bg-[#D9D4C7] rounded-[14px] p-[3px] gap-[3px]">
        {(
          [
            ['cl', `Клиентки · ${clients.length}`],
            ['us', 'Пользователи'],
          ] as const
        ).map(([k, t]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            aria-pressed={tab === k}
            className={clsx(
              'flex-1 py-2.5 rounded-[11px] text-sm font-semibold',
              tab === k ? 'bg-white text-gray-900 shadow-sm' : 'text-[#5d5c55]',
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'cl' ? (
        <>
          {(lateCount > 0 || archived.length > 0) && (
            <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-0.5">
              {(
                [
                  ['all', 'Все'],
                  ...(lateCount > 0 ? [['late', `Просрочили отчёт · ${lateCount}`]] : []),
                  ...(archived.length > 0 ? [['arch', `Архив · ${archived.length}`]] : []),
                ] as [string, string][]
              ).map(([v, t]) => {
                const cur = showArchive ? 'arch' : onlyLate ? 'late' : 'all'
                return (
                  <button
                    key={v}
                    onClick={() => {
                      setShowArchive(v === 'arch')
                      setOnlyLate(v === 'late')
                    }}
                    aria-pressed={cur === v}
                    className={clsx(
                      'px-3.5 py-2 rounded-full text-[13.5px] font-semibold whitespace-nowrap shrink-0',
                      cur === v
                        ? v === 'late'
                          ? 'bg-[#F8E5DF] text-[#B24E38] shadow-[inset_0_0_0_1.5px_#B24E38]'
                          : 'bg-[#EDF0E4] text-primary-dark shadow-[inset_0_0_0_1.5px_#717C5A]'
                        : 'bg-white text-gray-500 shadow-[inset_0_0_0_1px_#E4E0D6]',
                    )}
                  >
                    {t}
                  </button>
                )
              })}
            </div>
          )}
          {!showArchive && (
          <section className={clsx(CARD, 'divide-y divide-[#EFECE4]')}>
            {sorted.length === 0 && (
              <p className="p-4 text-sm text-gray-500">
                Клиенток пока нет. Откройте «Пользователи» и нажмите «В клиентки».
              </p>
            )}
            {shown.map((c) => (
              <button
                key={c.id}
                onClick={() => navigate(`/clients/${c.id}`)}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
              >
                <Avatar name={clientName(c)} src={c.user?.photoUrl} />
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold text-gray-900 truncate">{clientName(c)}</span>
                  <span className="block text-[13.5px] text-gray-500 truncate">
                    {!c.hasPass
                      ? 'абонемент не внесён'
                      : c.left
                        ? `${fmtDays(c.days)} · до ${fmtShort(c.end)}`
                        : `последняя была ${fmtShort(c.end)}`}
                  </span>
                  {reports.get(c.id) && (
                    <span className="block text-[12.5px] leading-snug mt-0.5">
                      <span className={reports.get(c.id)!.meas.late ? 'text-[#B24E38]' : 'text-gray-500'}>
                        {reports.get(c.id)!.meas.text}
                      </span>
                      <span className="text-[#C9C6BB]"> · </span>
                      <span className={reports.get(c.id)!.photo.late ? 'text-[#B24E38]' : 'text-gray-500'}>
                        {reports.get(c.id)!.photo.text}
                      </span>
                    </span>
                  )}
                </span>
                {c.hasPass && (
                  <span className="flex items-baseline gap-1 whitespace-nowrap tabular-nums">
                    <b
                      className={clsx(
                        'text-lg',
                        c.left === 0 ? 'text-[#B24E38]' : c.left <= 2 ? 'text-[#9A6A16]' : 'text-primary-dark',
                      )}
                    >
                      {c.left}
                    </b>
                    <em className="not-italic text-[12.5px] text-gray-500">из {c.total}</em>
                  </span>
                )}
                <ChevronRight className="w-[18px] h-[18px] text-[#B9B6AC] shrink-0" />
              </button>
            ))}
          </section>
          )}
          {showArchive && (
            <>
            <section className={clsx(CARD, 'divide-y divide-[#EFECE4]')}>
              {archived.map((c) => (
                <button
                  key={c.id}
                  onClick={() => navigate(`/clients/${c.id}`)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left"
                >
                  <Avatar name={clientName(c)} src={c.user?.photoUrl} grey />
                  <span className="flex-1 min-w-0 font-semibold text-gray-600 truncate">{clientName(c)}</span>
                  <ChevronRight className="w-[18px] h-[18px] text-[#B9B6AC] shrink-0" />
                </button>
              ))}
            </section>
              <p className="text-[13.5px] text-gray-500 px-1">
                В архиве вся история сохраняется. Откройте клиентку и нажмите «Вернуть», чтобы она снова стала активной.
              </p>
            </>
          )}
        </>
      ) : (
        <>
          <label className="flex items-center gap-2 bg-white rounded-[14px] px-3.5 shadow-[inset_0_0_0_1px_#E4E0D6] text-gray-500">
            <Search className="w-[18px] h-[18px] shrink-0" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Имя, @ник или ID"
              autoComplete="off"
              className="flex-1 min-w-0 py-3 bg-transparent text-base text-gray-900 border-0 outline-none focus:ring-0"
            />
          </label>
          <section className={clsx(CARD, 'divide-y divide-[#EFECE4]')}>
            {usersLoading && users.length === 0 && <p className="p-4 text-sm text-gray-500">Загрузка…</p>}
            {!usersLoading && users.length === 0 && (
              <p className="p-4 text-sm text-gray-500">
                Никого не нашлось. Человек должен хотя бы раз открыть бота.
              </p>
            )}
            {users.map((u) => (
              <div key={u.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar name={userName(u)} src={u.photoUrl} />
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold text-gray-900 truncate">{userName(u)}</span>
                  <span className="block text-[13.5px] text-gray-500 truncate">
                    {u.username ? `@${u.username}` : `ID ${u.telegramId}`}
                  </span>
                </span>
                <button
                  disabled={markClient.isPending}
                  onClick={() => markClient.mutate(u.id)}
                  className="px-3.5 py-2.5 rounded-[11px] bg-[#EDF0E4] text-primary-dark text-sm font-semibold whitespace-nowrap disabled:opacity-50"
                >
                  В клиентки
                </button>
              </div>
            ))}
          </section>
          <p className="text-[13.5px] text-gray-500 px-1">
            Здесь все, кто открывал бота{users.length >= 40 ? ' (показаны первые 40, уточните поиск)' : ''}. Нажмите
            «В клиентки», и у человека появится кабинет с календарём.
          </p>
        </>
      )}

      {sheets}
    </div>
  )
}
