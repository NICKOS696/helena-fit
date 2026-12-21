import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Eye, EyeOff, KeyRound, Plus, UserCog } from 'lucide-react'
import clsx from 'clsx'
import { adminStaffApi } from '@/lib/api'

const CARD = 'bg-white rounded-[20px] shadow-[0_1px_2px_rgba(60,50,30,.04),0_6px_20px_rgba(60,50,30,.06)]'
const FIELD =
  'w-full px-3.5 py-3 bg-[#F3F1EB] rounded-[13px] text-base text-gray-900 border-0 outline-none focus:ring-2 focus:ring-primary/30'
const ROLE: Record<string, string> = {
  ADMIN: 'Владелец · полный доступ',
  SUPER_ADMIN: 'Владелец · полный доступ',
  MODERATOR: 'Тренер · клиенты и статистика',
}
const errText = (e: any) => {
  const m = e?.response?.data?.message
  return Array.isArray(m) ? m.join('. ') : m || 'Не получилось. Попробуйте ещё раз.'
}

// Поле пароля с «глазом»: пароль виден при вводе, чтобы не ошибиться
const PasswordField = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => {
  const [show, setShow] = useState(true)
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="new-password"
        placeholder="Не короче 8 символов"
        className={clsx(FIELD, 'pr-11')}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? 'Скрыть пароль' : 'Показать пароль'}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-gray-400"
      >
        {show ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
      </button>
    </div>
  )
}

// Кто может входить в панель: добавить человека, сменить пароль, отключить вход
export const StaffPage = () => {
  const qc = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'MODERATOR' | 'ADMIN'>('MODERATOR')
  const [resetId, setResetId] = useState<string | null>(null)
  const [newPass, setNewPass] = useState('')
  const [done, setDone] = useState('')

  const { data, isLoading } = useQuery({ queryKey: ['admin-staff'], queryFn: () => adminStaffApi.list() })
  const rows: any[] = data?.data || []
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-staff'] })

  const createMut = useMutation({
    mutationFn: () => adminStaffApi.create({ username: username.trim(), password, role }),
    onSuccess: () => {
      setDone(`Добавлено: логин ${username.trim()}. Передайте человеку логин и пароль.`)
      setAdding(false)
      setUsername('')
      setPassword('')
      refresh()
    },
  })
  const passMut = useMutation({
    mutationFn: () => adminStaffApi.setPassword(resetId!, newPass),
    onSuccess: () => {
      const who = rows.find((r) => r.id === resetId)?.username
      setDone(`Пароль для ${who} изменён. Старый больше не работает.`)
      setResetId(null)
      setNewPass('')
    },
  })
  const activeMut = useMutation({
    mutationFn: (r: any) => adminStaffApi.setActive(r.id, !r.isActive),
    onSuccess: refresh,
  })

  if (isLoading) return <p className="text-center text-gray-500 py-16">Загрузка…</p>

  return (
    <div className="p-4 md:p-8 max-w-xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Доступ в панель</h1>
        <p className="text-[13.5px] text-gray-500">Кто может входить в эту админку и с каким паролем</p>
      </div>

      {done && (
        <p className="bg-[#EDF0E4] text-primary-dark rounded-[14px] px-4 py-3 text-sm font-medium">{done}</p>
      )}

      <section className={clsx(CARD, 'divide-y divide-[#EFECE4]')}>
        {rows.map((r) => (
          <div key={r.id} className="px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span
                className={clsx(
                  'w-[38px] h-[38px] rounded-full flex items-center justify-center shrink-0',
                  r.isActive ? 'bg-[#EDF0E4] text-primary-dark' : 'bg-[#EFEDE7] text-[#8B8A82]',
                )}
              >
                <UserCog className="w-[18px] h-[18px]" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-semibold text-gray-900 truncate">
                  {r.username}
                  {r.isMe && <span className="font-normal text-gray-400"> · это вы</span>}
                </span>
                <span className={clsx('block text-[13.5px]', r.isActive ? 'text-gray-500' : 'text-[#B24E38]')}>
                  {r.isActive ? ROLE[r.role] || r.role : 'вход отключён'}
                </span>
              </span>
              <button
                onClick={() => {
                  setDone('')
                  setNewPass('')
                  passMut.reset()
                  setResetId(resetId === r.id ? null : r.id)
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-[11px] bg-[#EDF0E4] text-primary-dark text-sm font-semibold whitespace-nowrap"
              >
                <KeyRound className="w-4 h-4" />
                Пароль
              </button>
            </div>
            {resetId === r.id && (
              <div className="mt-3 space-y-2.5">
                <label className="block text-[13px] text-gray-500">Новый пароль для {r.username}</label>
                <PasswordField value={newPass} onChange={setNewPass} />
                {passMut.isError && <p className="text-sm text-[#B24E38]">{errText(passMut.error)}</p>}
                <div className="flex gap-2">
                  <button
                    onClick={() => passMut.mutate()}
                    disabled={newPass.length < 8 || passMut.isPending}
                    className="flex-1 py-3 rounded-[14px] bg-primary text-white font-semibold disabled:opacity-50"
                  >
                    {passMut.isPending ? 'Сохраняю…' : 'Сохранить пароль'}
                  </button>
                  <button
                    onClick={() => setResetId(null)}
                    className="px-5 rounded-[14px] bg-[#EFEDE7] text-gray-900 font-semibold"
                  >
                    Отмена
                  </button>
                </div>
                {!r.isMe && (
                  <button
                    onClick={() => {
                      if (
                        r.isActive
                          ? confirm(`Отключить вход для ${r.username}? Человек не сможет войти в панель.`)
                          : true
                      )
                        activeMut.mutate(r)
                    }}
                    className={clsx('text-sm underline underline-offset-2', r.isActive ? 'text-[#B24E38]' : 'text-primary-dark')}
                  >
                    {r.isActive ? 'Отключить вход' : 'Включить вход обратно'}
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </section>

      {adding ? (
        <section className={clsx(CARD, 'p-4 space-y-3')}>
          <h2 className="text-[19px] font-bold text-gray-900">Новый человек</h2>
          <div>
            <label className="block text-[13px] text-gray-500 mb-1">Логин (латиницей)</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              placeholder="например, anna"
              className={FIELD}
            />
          </div>
          <div>
            <label className="block text-[13px] text-gray-500 mb-1">Пароль</label>
            <PasswordField value={password} onChange={setPassword} />
          </div>
          <div>
            <label className="block text-[13px] text-gray-500 mb-1">Что может</label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['MODERATOR', 'Тренер', 'клиенты, пользователи, статистика'],
                  ['ADMIN', 'Владелец', 'всё, включая контент и доступы'],
                ] as const
              ).map(([k, t, d]) => (
                <button
                  key={k}
                  onClick={() => setRole(k)}
                  aria-pressed={role === k}
                  className={clsx(
                    'text-left rounded-[14px] p-3',
                    role === k
                      ? 'bg-[#EDF0E4] shadow-[inset_0_0_0_2px_#717C5A]'
                      : 'bg-white shadow-[inset_0_0_0_1px_#E4E0D6]',
                  )}
                >
                  <b className="block text-gray-900">{t}</b>
                  <span className="block text-[12.5px] text-gray-500 leading-snug mt-0.5">{d}</span>
                </button>
              ))}
            </div>
          </div>
          {createMut.isError && <p className="text-sm text-[#B24E38]">{errText(createMut.error)}</p>}
          <div className="flex gap-2">
            <button
              onClick={() => createMut.mutate()}
              disabled={username.trim().length < 3 || password.length < 8 || createMut.isPending}
              className="flex-1 py-3.5 rounded-[14px] bg-primary text-white font-semibold disabled:opacity-50"
            >
              {createMut.isPending ? 'Добавляю…' : 'Добавить'}
            </button>
            <button
              onClick={() => setAdding(false)}
              className="px-5 rounded-[14px] bg-[#EFEDE7] text-gray-900 font-semibold"
            >
              Отмена
            </button>
          </div>
        </section>
      ) : (
        <button
          onClick={() => {
            setDone('')
            createMut.reset()
            setAdding(true)
          }}
          className="w-full flex items-center justify-center gap-2 py-3.5 rounded-[14px] bg-primary text-white font-semibold"
        >
          <Plus className="w-[18px] h-[18px]" />
          Добавить человека
        </button>
      )}

      <p className="text-[13px] text-gray-500 px-1">
        Пароли нигде не показываются: если человек забыл пароль, задайте ему новый кнопкой «Пароль».
      </p>
    </div>
  )
}
