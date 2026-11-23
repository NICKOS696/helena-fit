import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { adminClientsApi } from '@/lib/api'
import { HeartHandshake, ChevronRight, Users } from 'lucide-react'

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString('ru-RU') : '—'

// Отчётность клиента: когда сдал замеры по факту и когда следующие по плану
// (через месяц после последних)
const pluralDays = (n: number) => {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return 'день'
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'дня'
  return 'дней'
}
const reportStatus = (
  c: any,
): { fact: string | null; plan: string | null; text: string; cls: string } => {
  if (!c.lastMeasurement)
    return { fact: null, plan: null, text: 'ждём первые замеры', cls: 'bg-amber-50 text-amber-700' }
  const last = new Date(c.lastMeasurement.date)
  const due = new Date(last)
  due.setMonth(due.getMonth() + 1)
  const today = new Date()
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  const daysLeft = Math.round((day(due) - day(today)) / 86400000)
  const fact = fmtDate(c.lastMeasurement.date)
  const plan = fmtDate(due.toISOString())
  if (daysLeft < 0) {
    const n = -daysLeft
    return { fact, plan, text: `просрочено на ${n} ${pluralDays(n)}`, cls: 'bg-red-50 text-red-600' }
  }
  if (daysLeft === 0) return { fact, plan, text: 'сегодня', cls: 'bg-primary/10 text-primary-dark' }
  if (daysLeft <= 3)
    return { fact, plan, text: `через ${daysLeft} ${pluralDays(daysLeft)}`, cls: 'bg-primary/10 text-primary-dark' }
  return { fact, plan, text: `через ${daysLeft} ${pluralDays(daysLeft)}`, cls: 'bg-gray-100 text-gray-500' }
}

export const ClientsPage = () => {
  const navigate = useNavigate()
  const [showArchive, setShowArchive] = useState(false)
  const { data, isLoading } = useQuery({
    queryKey: ['admin-clients'],
    queryFn: () => adminClientsApi.list(),
  })
  const clients: any[] = data?.data || []
  const active = clients.filter((c) => c.status === 'ACTIVE')
  const archived = clients.filter((c) => c.status !== 'ACTIVE')

  const renderRow = (c: any) => {
    const st = reportStatus(c)
    const chip = (
      <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${st.cls}`}>
        {st.text}
      </span>
    )
    return (
    <button
      key={c.id}
      onClick={() => navigate(`/clients/${c.id}`)}
      className="w-full flex items-center gap-3 sm:gap-4 bg-white rounded-xl shadow-sm border border-gray-100 p-4 hover:bg-gray-50 text-left"
    >
      {c.user?.photoUrl ? (
        <img src={c.user.photoUrl} alt="" className="w-12 h-12 rounded-full" />
      ) : (
        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
          <Users className="w-6 h-6 text-primary" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="font-bold truncate">
          {c.user?.firstName} {c.user?.lastName}
          {c.status !== 'ACTIVE' && (
            <span className="ml-2 text-xs font-medium text-gray-400">(архив)</span>
          )}
        </p>
        <p className="text-sm text-gray-500 truncate">
          {c.user?.username ? `@${c.user.username} · ` : ''}ID {c.user?.telegramId}
          <span className="hidden sm:inline text-gray-400"> · клиент с {fmtDate(c.startedAt)}</span>
        </p>
        {/* На мобильных отчётность под именем */}
        <div className="text-xs text-gray-500 sm:hidden mt-1.5 space-y-1">
          {st.fact ? (
            <>
              <p>
                Сдал замеры: <span className="font-medium text-gray-800">{st.fact}</span>
              </p>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  Следующие: <span className="font-medium text-gray-800">{st.plan}</span>
                </span>
                {c.status === 'ACTIVE' && chip}
              </p>
            </>
          ) : (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Замеров ещё нет</span>
              {c.status === 'ACTIVE' && chip}
            </p>
          )}
        </div>
      </div>
      {/* На компьютере — два столбца: факт и план */}
      <div className="hidden sm:flex items-center gap-6 flex-shrink-0 text-sm">
        {st.fact ? (
          <>
            <div className="w-28">
              <p className="text-xs text-gray-400">Сдал замеры</p>
              <p className="font-medium text-gray-800">{st.fact}</p>
            </div>
            <div className="w-48">
              <p className="text-xs text-gray-400">Следующие по плану</p>
              <p className="font-medium text-gray-800 flex items-center gap-2">
                {st.plan}
                {c.status === 'ACTIVE' && chip}
              </p>
            </div>
          </>
        ) : (
          <div className="w-[21.5rem]">
            <p className="text-xs text-gray-400">Замеров ещё нет</p>
            <p>{c.status === 'ACTIVE' ? chip : <span className="text-gray-400">—</span>}</p>
          </div>
        )}
      </div>
      <ChevronRight className="w-5 h-5 text-gray-300 flex-shrink-0" />
    </button>
    )
  }

  return (
    <div className="p-4 md:p-8">
      <div className="flex items-center gap-3 mb-6">
        <HeartHandshake className="w-8 h-8 text-primary" />
        <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
          Мои клиенты {active.length > 0 && <span className="text-gray-400 font-normal">({active.length})</span>}
        </h1>
      </div>

      <div className="bg-primary/5 border border-primary/15 rounded-xl p-3 text-sm text-gray-600 mb-6">
        Чтобы добавить клиента — найдите человека на странице{' '}
        <b>Пользователи</b> и нажмите значок 🤝 «Сделать клиентом». У него в боте
        откроется раздел «Мой прогресс».
      </div>

      {isLoading ? (
        <p className="text-center text-gray-500 py-12">Загрузка…</p>
      ) : clients.length === 0 ? (
        <p className="text-center text-gray-500 py-12">
          Пока нет клиентов — отметьте первого на странице «Пользователи»
        </p>
      ) : (
        <div className="space-y-3">
          {active.map(renderRow)}
          {/* Архив свёрнут — раскрывается по нажатию */}
          {archived.length > 0 && (
            <>
              <button
                onClick={() => setShowArchive((v) => !v)}
                className="flex items-center gap-1.5 text-sm text-gray-400 pt-4"
              >
                Архив ({archived.length})
                <ChevronRight
                  className={`w-4 h-4 transition-transform ${showArchive ? 'rotate-90' : ''}`}
                />
              </button>
              {showArchive && archived.map(renderRow)}
            </>
          )}
        </div>
      )}
    </div>
  )
}
