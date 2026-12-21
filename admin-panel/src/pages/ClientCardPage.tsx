import { useState, useMemo, useRef, useEffect } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { PassBlock } from '@/components/clients/PassBlock'
import { clientName } from '@/lib/passes'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { adminClientsApi } from '@/lib/api'
import { AuthImage } from '@/components/AuthImage'
import { ZoomableImage } from '@/components/ZoomableImage'
import { ArrowLeft, Plus, Trash2, Users, X, ChevronDown, Pencil, UserMinus, Maximize2, Camera, Send } from 'lucide-react'
import type { ReactNode } from 'react'

const ANGLES: { key: string; label: string; short: string }[] = [
  { key: 'FRONT', label: 'Вид спереди', short: 'Спереди' },
  { key: 'SIDE_LEFT', label: 'Сбоку слева', short: 'Слева' },
  { key: 'SIDE_RIGHT', label: 'Сбоку справа', short: 'Справа' },
  { key: 'BACK', label: 'Вид сзади', short: 'Сзади' },
]

const CARD = 'bg-white rounded-[20px] shadow-[0_1px_2px_rgba(60,50,30,.04),0_6px_20px_rgba(60,50,30,.06)]'
const fmtLong = (d?: string) =>
  d ? new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : '—'
const fmtFull = (d?: string) =>
  d ? new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'
const num = (v: number) => String(v).replace('.', ',')
const signed = (d: number) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${num(Math.abs(d))}`

// Поля замера: ключ, подпись, единица
const FIELDS: { key: string; label: string; unit: string }[] = [
  { key: 'weight', label: 'Вес', unit: 'кг' },
  { key: 'chest', label: 'Грудь', unit: 'см' },
  { key: 'waist', label: 'Талия', unit: 'см' },
  { key: 'belly', label: 'Живот', unit: 'см' },
  { key: 'hips', label: 'Бёдра', unit: 'см' },
  { key: 'thigh', label: 'Под ягодицами', unit: 'см' },
]

const fmtDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString('ru-RU') : '—'

const emptyForm = () => ({
  date: new Date().toISOString().slice(0, 10),
  weight: '',
  chest: '',
  waist: '',
  belly: '',
  hips: '',
  thigh: '',
  note: '',
})

// Сворачиваемая секция карточки клиента (управляется родителем —
// содержимое и запросы грузятся только после раскрытия)
const Fold = ({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  title: ReactNode
  count?: number
  open: boolean
  onToggle: () => void
  children: ReactNode
}) => (
  <section className={CARD}>
    <button onClick={onToggle} aria-expanded={open} className="w-full flex items-center gap-3 px-4 py-3.5 text-left">
      <span className="flex-1 min-w-0 font-bold text-gray-900">
        {title}
        {typeof count === 'number' && count > 0 && (
          <span className="ml-1.5 text-gray-400 font-normal text-sm">{count}</span>
        )}
      </span>
      <span className="text-[13.5px] font-medium text-primary-dark">{open ? 'Скрыть' : 'Показать'}</span>
      <ChevronDown className={`w-[18px] h-[18px] text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && <div className="px-4 pb-4">{children}</div>}
  </section>
)

// Два поля выбора дат «было → стало» — как в кабинете клиентки
const DateBar = ({
  sides,
}: {
  sides: { label: string; text: string; value: string; options: { value: string; text: string }[]; onChange: (v: string) => void }[]
}) => (
  <div className="flex items-center mb-2">
    {sides.map((sd, i) => (
      <div key={sd.label} className="contents">
        {i === 1 && <span className="px-2 text-[13px] text-[#B9B6AC]">→</span>}
        <label className="relative flex-1 min-w-0 flex items-center gap-0.5 h-[40px] px-3 rounded-xl bg-[#F6F4EF]">
          <span className="flex-1 min-w-0 truncate text-[14px] font-medium text-gray-900">{sd.text}</span>
          <ChevronDown className="w-3.5 h-3.5 text-[#B9B6AC] shrink-0" />
          <select
            aria-label={sd.label}
            value={sd.value}
            onChange={(e) => sd.onChange(e.target.value)}
            className="absolute inset-0 w-full h-full opacity-0 text-base"
          >
            {sd.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.text}
              </option>
            ))}
          </select>
        </label>
      </div>
    ))}
  </div>
)

export const ClientCardPage = () => {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm())
  const [noteText, setNoteText] = useState('')
  const [anketaOpen, setAnketaOpen] = useState(false)
  const [anketaPreview, setAnketaPreview] = useState(false)
  // окно «Изменить имя»: null — закрыто
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const [fbOpen, setFbOpen] = useState(false)
  const [histOpen, setHistOpen] = useState(false)
  const [allPhotosOpen, setAllPhotosOpen] = useState(false)
  const [cmpAngle, setCmpAngle] = useState('FRONT')
  const [compareA, setCompareA] = useState('')
  const [compareB, setCompareB] = useState('')
  // Фото
  const [photoAngle, setPhotoAngle] = useState('FRONT')
  const [photoDate, setPhotoDate] = useState(() => new Date().toISOString().slice(0, 10))
  const photoInputRef = useRef<HTMLInputElement>(null)
  const [photoUploading, setPhotoUploading] = useState(false)
  // Свёртки секций: фото и сравнения грузятся только после раскрытия
  const [measOpen, setMeasOpen] = useState(false)
  const [photosOpen, setPhotosOpen] = useState(false)
  // Сравнение фото по датам
  const [photoCmpA, setPhotoCmpA] = useState('')
  const [photoCmpB, setPhotoCmpB] = useState('')
  // Полноэкранный просмотр пары «было/стало»
  const [fullscreen, setFullscreen] = useState<{
    label: string
    a?: { id: string; caption: string } | null
    b?: { id: string; caption: string } | null
  } | null>(null)

  useEffect(() => {
    if (!fullscreen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFullscreen(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fullscreen])

  const { data, isLoading } = useQuery({
    queryKey: ['admin-client', id],
    queryFn: () => adminClientsApi.card(id!),
    enabled: !!id,
  })
  const client = data?.data
  const measurements: any[] = client?.measurements || []

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin-client', id] })
    qc.invalidateQueries({ queryKey: ['admin-clients'] })
  }

  const addMut = useMutation({
    mutationFn: () => {
      const payload: any = { date: form.date, note: form.note.trim() || undefined }
      for (const f of FIELDS) {
        const v = (form as any)[f.key]
        if (v !== '' && !isNaN(Number(v))) payload[f.key] = Number(v)
      }
      return adminClientsApi.addMeasurement(id!, payload)
    },
    onSuccess: () => {
      invalidate()
      setForm(emptyForm())
      setShowForm(false)
    },
    onError: (e: any) =>
      alert(e?.response?.data?.message || 'Не удалось сохранить замер'),
  })

  const delMut = useMutation({
    mutationFn: (mid: string) => adminClientsApi.deleteMeasurement(id!, mid),
    onSuccess: invalidate,
    onError: () => alert('Не удалось удалить замер'),
  })

  // Заметки тренера: каждая со своей датой
  const noteAddMut = useMutation({
    mutationFn: () => adminClientsApi.addNote(id!, noteText.trim()),
    onSuccess: () => {
      setNoteText('')
      invalidate()
    },
    onError: (e: any) => alert(e?.response?.data?.message || 'Не удалось сохранить заметку'),
  })
  const noteDelMut = useMutation({
    mutationFn: (noteId: string) => adminClientsApi.deleteNote(id!, noteId),
    onSuccess: invalidate,
    onError: () => alert('Не удалось удалить заметку'),
  })
  // старая общая заметка без даты (до появления заметок с датами)
  const oldNoteClearMut = useMutation({
    mutationFn: () => adminClientsApi.updateNotes(id!, ''),
    onSuccess: invalidate,
    onError: () => alert('Не удалось удалить заметку'),
  })

  // ===== Фото =====
  const { data: photosData } = useQuery({
    queryKey: ['admin-client-photos', id],
    queryFn: () => adminClientsApi.photos(id!),
    // грузим фото только когда раскрыта фото-секция или сравнение фото
    enabled: !!id && photosOpen,
  })
  const photos: any[] = useMemo(() => photosData?.data || [], [photosData])
  const photoDays = useMemo(() => {
    const map = new Map<string, any>()
    for (const p of photos) {
      const day = new Date(new Date(p.date).getTime() + 5 * 3600 * 1000).toISOString().slice(0, 10)
      const g = map.get(day) || { day, date: p.date, byAngle: {} as Record<string, any> }
      if (!g.byAngle[p.angle]) g.byAngle[p.angle] = p
      map.set(day, g)
    }
    return [...map.values()].sort((a, b) => b.day.localeCompare(a.day))
  }, [photos])

  const photoUploadMut = useMutation({
    mutationFn: (file: File) =>
      adminClientsApi.addPhoto(id!, file, photoAngle, photoDate),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-client-photos', id] })
      setPhotoUploading(false)
    },
    onError: () => {
      setPhotoUploading(false)
      alert('Не удалось загрузить фото')
    },
  })

  const photoDelMut = useMutation({
    mutationFn: (photoId: string) => adminClientsApi.deletePhoto(id!, photoId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-client-photos', id] }),
    onError: () => alert('Не удалось удалить фото'),
  })

  const nameMut = useMutation({
    mutationFn: (name: string) => adminClientsApi.updateName(id!, name),
    onSuccess: () => {
      invalidate()
      qc.invalidateQueries({ queryKey: ["admin-passes-overview"] })
      setNameDraft(null)
    },
    onError: () => alert('Не удалось сохранить имя'),
  })

  const archiveMut = useMutation({
    mutationFn: () => adminClientsApi.archive(id!),
    onSuccess: () => {
      invalidate()
      navigate('/clients')
    },
    onError: () => alert('Не удалось изменить статус'),
  })

  // Вернуть из архива: та же отметка «в клиенты», вся история остаётся
  const restoreMut = useMutation({
    mutationFn: () => adminClientsApi.mark(client.userId || client.user?.id),
    onSuccess: () => {
      invalidate()
      qc.invalidateQueries({ queryKey: ["admin-passes-overview"] })
    },
    onError: () => alert('Не удалось вернуть в клиенты'),
  })

  if (isLoading || !client) {
    return <div className="p-8 text-gray-500">Загрузка…</div>
  }

  const hasAnyValue = FIELDS.some((f) => (form as any)[f.key] !== '')

  // Сравнение произвольных дат: по умолчанию первый ↔ последний замер
  const oldest = measurements[measurements.length - 1]
  const newest = measurements[0]
  const mA = measurements.find((m) => m.id === compareA) || oldest
  const mB = measurements.find((m) => m.id === compareB) || newest
  const compareRows = FIELDS.map((f) => {
    const a = mA?.[f.key]
    const b = mB?.[f.key]
    if (a == null || b == null) return null
    return { ...f, a, b, d: Math.round((b - a) * 10) / 10 }
  }).filter(Boolean) as any[]

  // Сравнение фото: по умолчанию самая старая ↔ самая свежая дата
  const cmpDayA = photoDays.find((d) => d.day === photoCmpA) || photoDays[photoDays.length - 1]
  const cmpDayB = photoDays.find((d) => d.day === photoCmpB) || photoDays[0]

  const q = client.questionnaire
  const age = (() => {
    const b = q?.birthDate ? new Date(q.birthDate) : null
    if (!b || isNaN(b.getTime())) return null
    const t = new Date()
    let a = t.getFullYear() - b.getFullYear()
    const m = t.getMonth() - b.getMonth()
    if (m < 0 || (m === 0 && t.getDate() < b.getDate())) a--
    return a
  })()
  const notes: any[] = client.trainerNotes || []
  const twoMeas = measurements.length >= 2
  const weightDiff =
    twoMeas && mA?.weight != null && mB?.weight != null ? Math.round((mB.weight - mA.weight) * 10) / 10 : null
  const pa = cmpDayA?.byAngle[cmpAngle]
  const pb = cmpDayB && cmpDayB.day !== cmpDayA?.day ? cmpDayB.byAngle[cmpAngle] : photoDays.length === 1 ? null : cmpDayB?.byAngle[cmpAngle]
  const frame = 'relative aspect-[3/4] rounded-2xl overflow-hidden bg-[#F3F1EB] flex items-center justify-center'

  return (
    <div className="p-4 md:p-8 max-w-xl mx-auto space-y-4">
      <button
        onClick={() => navigate('/clients')}
        className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
      >
        <ArrowLeft className="w-4 h-4" />
        Все клиенты
      </button>

      {/* Шапка клиента: компактно, «убрать из клиентов» — значок в углу */}
      <section className={`${CARD} relative px-4 py-3.5`}>
        <div className="flex items-center gap-3">
        {client.user?.photoUrl ? (
          <img src={client.user.photoUrl} alt="" className="w-12 h-12 rounded-full object-cover shrink-0" />
        ) : (
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6 text-primary" />
          </div>
        )}
        <div className="flex-1 min-w-0 pr-8">
          <h1 className="flex items-center text-[18px] leading-tight font-bold text-gray-900">
            <span className="min-w-0 truncate">{clientName(client)}</span>
            <button
              onClick={() => setNameDraft(client.displayName || clientName(client))}
              aria-label="Изменить имя"
              title="Изменить имя"
              className="ml-1.5 shrink-0 text-gray-400 hover:text-primary-dark"
            >
              <Pencil className="w-[14px] h-[14px]" />
            </button>
            {client.status !== 'ACTIVE' && (
              <span className="ml-2 shrink-0 text-sm font-medium text-gray-400">(архив)</span>
            )}
          </h1>
          <p className="text-[13px] text-gray-500 truncate">
            {client.user?.username ? `@${client.user.username} · ` : ''}с {fmtDate(client.startedAt)}
          </p>
        </div>
        {client.status === 'ACTIVE' ? (
          <button
            onClick={() => {
              if (confirm('Убрать из клиентов? Замеры, фото и оплаты сохранятся в архиве, клиентку можно вернуть.'))
                archiveMut.mutate()
            }}
            aria-label="Убрать из клиентов"
            title="Убрать из клиентов"
            className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full text-gray-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center"
          >
            <UserMinus className="w-[17px] h-[17px]" />
          </button>
        ) : (
          <button
            onClick={() => restoreMut.mutate()}
            disabled={restoreMut.isPending}
            className="text-sm font-medium text-white bg-primary rounded-lg px-3 py-1.5 flex-shrink-0 disabled:opacity-60"
          >
            Вернуть
          </button>
        )}
        </div>
        {/* Чат с клиенткой в Telegram: по нику, а если ника нет — по её номеру в Telegram */}
        <a
          href={
            client.user?.username
              ? `https://t.me/${client.user.username}`
              : `tg://user?id=${client.user?.telegramId}`
          }
          target={client.user?.username ? '_blank' : undefined}
          rel="noreferrer"
          className="mt-3 w-full py-2.5 rounded-[13px] bg-[#EDF0E4] text-primary-dark text-[15px] font-medium flex items-center justify-center gap-2"
        >
          <Send className="w-4 h-4" />
          Написать в Telegram
        </a>
        {!client.user?.username && (
          <p className="mt-1.5 text-[12.5px] text-gray-500 text-center">
            У клиентки нет ника: чат откроется, только если вы уже переписывались с ней в Telegram
          </p>
        )}
      </section>

      {nameDraft !== null && (
        <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setNameDraft(null)} />
          <form
            onSubmit={(e) => {
              e.preventDefault()
              nameMut.mutate(nameDraft.trim())
            }}
            className="relative w-full max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-5 space-y-3"
          >
            <h3 className="text-lg font-bold text-gray-900">Имя клиентки</h3>
            <p className="text-sm text-gray-600">
              Как вам удобно её видеть. В Telegram она записана как «
              {[client.user?.firstName, client.user?.lastName].filter(Boolean).join(' ') || '—'}».
            </p>
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={80}
              placeholder="Фамилия Имя"
              className="w-full h-12 px-3.5 bg-[#F3F1EB] rounded-[13px] text-[16px] text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <button
              type="submit"
              disabled={nameMut.isPending}
              className="w-full py-3.5 rounded-[14px] bg-primary text-white font-semibold disabled:opacity-45"
            >
              {nameMut.isPending ? 'Сохраняю…' : 'Сохранить'}
            </button>
            {client.displayName && (
              <button
                type="button"
                disabled={nameMut.isPending}
                onClick={() => nameMut.mutate('')}
                className="w-full py-3.5 rounded-[14px] bg-[#F1EEE7] text-gray-900 font-semibold"
              >
                Вернуть имя из Telegram
              </button>
            )}
            <button type="button" onClick={() => setNameDraft(null)} className="w-full py-2 text-[15px] text-gray-500">
              Отмена
            </button>
          </form>
        </div>
      )}

      {/* Абонемент: календарь, отметки, оплаты */}
      {client.status === 'ACTIVE' && (
        <PassBlock clientId={client.id} name={clientName(client)} openPay={searchParams.get('pay') === '1'} />
      )}

      {/* Заметки тренера: каждая со своей датой */}
      <section className={`${CARD} px-4 py-3.5`}>
        <h2 className="font-bold text-gray-900">Мои заметки</h2>
        <p className="text-[13px] text-gray-500 mb-2.5">Клиентка их не видит</p>
        <textarea
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder="Например: колено беспокоит на приседах, заменили на жим ногами"
          className="w-full px-3.5 py-2.5 bg-[#F3F1EB] rounded-[13px] text-[15px] text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
        <button
          onClick={() => noteAddMut.mutate()}
          disabled={!noteText.trim() || noteAddMut.isPending}
          className="w-full mt-2 py-3 rounded-[14px] bg-primary text-white text-[15px] font-medium disabled:opacity-45"
        >
          {noteAddMut.isPending ? 'Сохраняю…' : 'Записать сегодняшней датой'}
        </button>
        {(notes.length > 0 || client.notes) && (
          <div className="mt-3 divide-y divide-[#EFECE4]">
            {notes.map((n) => (
              <div key={n.id} className="py-2.5 flex gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-[12.5px] font-semibold text-primary-dark">{fmtFull(n.createdAt)}</p>
                  <p className="text-[15px] text-gray-900 whitespace-pre-line break-words">{n.text}</p>
                </div>
                <button
                  onClick={() => {
                    if (confirm('Удалить эту заметку?')) noteDelMut.mutate(n.id)
                  }}
                  aria-label="Удалить заметку"
                  className="text-gray-300 hover:text-red-500 shrink-0 self-start mt-0.5"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {client.notes && (
              <div className="py-2.5 flex gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-[12.5px] font-semibold text-gray-400">Раньше, без даты</p>
                  <p className="text-[15px] text-gray-900 whitespace-pre-line break-words">{client.notes}</p>
                </div>
                <button
                  onClick={() => {
                    if (confirm('Удалить старую заметку?')) oldNoteClearMut.mutate()
                  }}
                  aria-label="Удалить заметку"
                  className="text-gray-300 hover:text-red-500 shrink-0 self-start mt-0.5"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Анкета, которую клиентка заполнила при первом входе в кабинет */}
      <Fold
        title={
          <>
            Анкета
            {q && (
              <span className="ml-2 text-[13px] font-normal text-gray-500">
                {age != null ? `${age} лет` : 'заполнена'}
              </span>
            )}
          </>
        }
        open={anketaOpen}
        onToggle={() => setAnketaOpen((v) => !v)}
      >
        {!q ? (
          <p className="text-sm text-gray-500">
            Клиентка ещё не заполнила анкету. Она появится здесь, когда клиентка первый раз откроет
            «Мой кабинет» в боте.
          </p>
        ) : (
          <div className="space-y-3 text-[15px]">
            <div>
              <p className="text-[12.5px] text-gray-500">ФИО</p>
              <p className="text-gray-900">{q.fullName || '—'}</p>
            </div>
            <div>
              <p className="text-[12.5px] text-gray-500">Дата рождения</p>
              <p className="text-gray-900">
                {fmtFull(q.birthDate)}
                {age != null && <span className="text-gray-500"> · {age} лет</span>}
              </p>
            </div>
            <div>
              <p className="text-[12.5px] text-gray-500">Состояние здоровья</p>
              <p className="text-gray-900 whitespace-pre-line">{q.health || '—'}</p>
            </div>
            {/* если в анкете появятся новые вопросы — покажем и их */}
            {Object.entries(q)
              .filter(([k, v]) => !['fullName', 'birthDate', 'health'].includes(k) && v != null && v !== '')
              .map(([k, v]) => (
                <div key={k}>
                  <p className="text-[12.5px] text-gray-500">{k}</p>
                  <p className="text-gray-900 whitespace-pre-line">{String(v)}</p>
                </div>
              ))}
          </div>
        )}
        <button
          onClick={() => setAnketaPreview(true)}
          className="mt-3 pt-3 w-full border-t border-[#EFECE4] text-left text-[14px] font-medium text-primary-dark"
        >
          Как анкету видит клиентка
        </button>
      </Fold>

      {/* Так анкета выглядит у клиентки при первом входе в «Мой кабинет».
          Копия формы из бота (telegram-app ProgressPage → QuestionnaireForm): меняете там — поправьте и тут. */}
      {anketaPreview && (
        <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center">
          <div className="absolute inset-0 bg-black/50" onClick={() => setAnketaPreview(false)} />
          <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-[#F6F4EF] rounded-t-2xl sm:rounded-2xl p-4 space-y-3">
            <p className="text-[13px] text-gray-500">
              Так клиентка видит анкету, когда первый раз открывает «Мой кабинет». Пока не заполнит,
              дальше не пройдёт. Здесь только просмотр.
            </p>
            <h3 className="text-2xl font-bold text-gray-900">Анкета</h3>
            <div className={`${CARD} p-4`}>
              <p className="text-sm text-gray-500 mb-4">
                Заполняется один раз — чтобы тренер знал, с чем работает. Данные видит только тренер 💚
              </p>
              <div className="space-y-3">
                {[
                  ['Фамилия Имя Отчество', 'Иванова Мария Сергеевна', ''],
                  ['Дата рождения', 'дд.мм.гггг', ''],
                  [
                    'Состояние здоровья',
                    'Хронические заболевания, травмы, ограничения по нагрузке, беременность, аллергии, принимаемые препараты — всё, что важно знать тренеру',
                    'min-h-[132px]',
                  ],
                ].map(([label, ph, extra]) => (
                  <div key={label}>
                    <p className="text-xs text-gray-500 mb-1">{label}</p>
                    <div className={`px-3.5 py-3 bg-[#F3F1EB] rounded-[13px] text-base text-gray-400 ${extra}`}>{ph}</div>
                  </div>
                ))}
              </div>
              <div className="w-full mt-4 bg-primary/50 text-white py-3.5 rounded-[14px] font-semibold text-center">
                Сохранить и продолжить
              </div>
            </div>
            <button
              onClick={() => setAnketaPreview(false)}
              className="w-full py-3.5 rounded-[14px] bg-white text-gray-900 font-semibold"
            >
              Закрыть
            </button>
          </div>
        </div>
      )}

      {/* Отзывы и самочувствие */}
      {(client.feedback?.length || 0) > 0 && (
        <Fold
          title="Отзывы и самочувствие"
          count={client.feedback.length}
          open={fbOpen}
          onToggle={() => setFbOpen((v) => !v)}
        >
          <div className="divide-y divide-[#EFECE4]">
            {client.feedback.map((f: any) => (
              <div key={f.id} className="py-2.5">
                <p className="text-[12.5px] font-semibold text-primary-dark">{fmtFull(f.createdAt)}</p>
                <p className="text-[15px] text-gray-900 whitespace-pre-line break-words">{f.text}</p>
              </div>
            ))}
          </div>
        </Fold>
      )}

      {/* ===== Замеры: сравнение двух дат, как в кабинете клиентки ===== */}
      <Fold
        title={
          <>
            Замеры
            {weightDiff != null && !measOpen && (
              <span className="ml-2 text-[13px] font-normal text-gray-500">вес {signed(weightDiff)} кг</span>
            )}
          </>
        }
        open={measOpen}
        onToggle={() => setMeasOpen((v) => !v)}
      >
        {measurements.length === 0 && (
          <p className="text-sm text-gray-500 mb-3">
            Замеров пока нет. Добавьте первый или попросите клиентку внести в боте.
          </p>
        )}
        {twoMeas && (
          <>
            <DateBar
              sides={(
                [
                  ['было', mA, setCompareA],
                  ['стало', mB, setCompareB],
                ] as const
              ).map(([label, m, set]) => ({
                label,
                text: fmtLong(m.date),
                value: m.id,
                options: [...measurements].reverse().map((x) => ({ value: x.id, text: fmtDate(x.date) })),
                onChange: set,
              }))}
            />
            <div className="flex items-center gap-2 pt-1">
              <span className="flex-1" />
              <span className="text-[12px] text-[#A8A69D] whitespace-nowrap">было → стало</span>
              <span className="w-12 text-right text-[12px] text-[#A8A69D]">разница</span>
            </div>
            <div className="divide-y divide-[#EFECE4]">
              {compareRows.map((r: any) => (
                <div key={r.key} className="flex items-center gap-2 py-2.5 text-[15px]">
                  <span className="flex-1 min-w-0 text-gray-500 truncate">{r.label}</span>
                  <span className="text-gray-900 tabular-nums whitespace-nowrap">
                    {num(r.a)} → {num(r.b)} {r.unit}
                  </span>
                  <span
                    className={`w-12 text-right font-medium tabular-nums ${
                      r.d < 0 ? 'text-[#4F7A3A]' : r.d > 0 ? 'text-[#B24E38]' : 'text-[#B3B1A8]'
                    }`}
                  >
                    {r.d === 0 ? '0' : signed(r.d)}
                  </span>
                </div>
              ))}
              {compareRows.length === 0 && (
                <p className="text-sm text-gray-500 py-3">В выбранных датах нет совпадающих измерений</p>
              )}
            </div>
          </>
        )}
        {measurements.length === 1 && (
          <div className="divide-y divide-[#EFECE4] mb-1">
            <p className="text-[13px] text-gray-500 pb-2">Пока один замер, {fmtLong(measurements[0].date)}</p>
            {FIELDS.filter((f) => measurements[0][f.key] != null).map((f) => (
              <div key={f.key} className="flex items-center gap-2 py-2.5 text-[15px]">
                <span className="flex-1 text-gray-500">{f.label}</span>
                <span className="text-gray-900 tabular-nums">
                  {num(measurements[0][f.key])} {f.unit}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-2 mt-3">
          <button
            onClick={() => setShowForm((v) => !v)}
            className="flex-1 py-3 rounded-[14px] bg-[#EDF0E4] text-primary-dark text-[15px] font-medium flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Добавить замер
          </button>
          {measurements.length > 0 && (
            <button
              onClick={() => setHistOpen((v) => !v)}
              className="flex-1 py-3 rounded-[14px] bg-[#F1EEE7] text-gray-900 text-[15px] font-medium"
            >
              {histOpen ? 'Скрыть историю' : 'Вся история'}
            </button>
          )}
        </div>

        {showForm && (
          <div className="rounded-2xl p-3.5 mt-3 space-y-3 bg-[#F6F4EF]">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Дата</label>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              {FIELDS.map((f) => (
                <div key={f.key}>
                  <label className="block text-xs text-gray-500 mb-1">
                    {f.label}, {f.unit}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={(form as any)[f.key]}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              ))}
            </div>
            <input
              type="text"
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Заметка к замеру (необязательно)"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
            <button
              onClick={() => addMut.mutate()}
              disabled={addMut.isPending || !hasAnyValue}
              className="bg-primary text-white px-6 py-2 rounded-lg hover:opacity-90 disabled:opacity-50"
            >
              {addMut.isPending ? 'Сохраняю…' : 'Сохранить замер'}
            </button>
          </div>
        )}


        {histOpen && measurements.length > 0 && (
          <div className="mt-3">
          <div className="overflow-x-auto">
            {/* Параметры — строками, замеры (даты) — колонками, свежий слева.
                Первая колонка закреплена, чтобы на телефоне при прокрутке
                было видно название параметра. */}
            <table className="text-sm border-separate border-spacing-0">
              <thead>
                <tr className="text-xs text-gray-500 border-b">
                  <th className="sticky left-0 z-10 bg-white text-left py-2 pr-3 border-b border-r border-gray-100 font-medium uppercase">
                    Параметр
                  </th>
                  {measurements.map((m) => (
                    <th
                      key={m.id}
                      className="text-right py-2 px-3 whitespace-nowrap border-b border-gray-100 font-medium align-top"
                    >
                      <div className="flex items-center justify-end gap-1.5">
                        <span>{fmtDate(m.date)}</span>
                        {m.byTrainer && (
                          <span className="text-[10px] text-gray-400" title="внёс тренер">Т</span>
                        )}
                        <button
                          onClick={() => {
                            if (confirm('Удалить этот замер?')) delMut.mutate(m.id)
                          }}
                          className="text-gray-300 hover:text-red-500"
                          title="Удалить замер"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FIELDS.map((f) => (
                  <tr key={f.key} className="hover:bg-gray-50">
                    <td className="sticky left-0 z-10 bg-white py-2.5 pr-3 whitespace-nowrap border-b border-r border-gray-100">
                      {f.label}
                      <span className="ml-1 text-xs text-gray-400">{f.unit}</span>
                    </td>
                    {measurements.map((m, i) => {
                      const prev = measurements[i + 1]
                      const v = m[f.key]
                      const pv = prev?.[f.key]
                      const delta =
                        v != null && pv != null ? Math.round((v - pv) * 10) / 10 : null
                      return (
                        <td
                          key={m.id}
                          className="text-right py-2.5 px-3 whitespace-nowrap border-b border-gray-100"
                        >
                          {v != null ? (
                            <>
                              <span className="font-medium">{v}</span>
                              {delta !== null && delta !== 0 && (
                                <span
                                  className={`ml-1 text-xs ${
                                    delta < 0 ? 'text-green-600' : 'text-red-500'
                                  }`}
                                >
                                  {delta > 0 ? `+${delta}` : delta}
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-gray-300">—</span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
                {measurements.some((m) => m.note) && (
                  <tr>
                    <td className="sticky left-0 z-10 bg-white py-2.5 pr-3 whitespace-nowrap border-r border-gray-100 text-gray-500">
                      Заметка
                    </td>
                    {measurements.map((m) => (
                      <td
                        key={m.id}
                        className="py-2.5 px-3 text-xs text-gray-400 align-top max-w-[160px]"
                        title={m.note || undefined}
                      >
                        {m.note ? <span className="line-clamp-3">{m.note}</span> : ''}
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
            <p className="text-xs text-gray-400 mt-2">
              Цифра рядом со значением — изменение к предыдущему замеру: <span className="text-green-600">зелёное — снижение</span>, <span className="text-red-500">красное — рост</span>.
            </p>
          </div>
          </div>
        )}
      </Fold>

      {/* ===== Фото: «было → стало» по ракурсам ===== */}
      <Fold title="Фото" open={photosOpen} onToggle={() => setPhotosOpen((v) => !v)}>
        {photoDays.length === 0 ? (
          <p className="text-sm text-gray-500 mb-3">
            Фото пока нет. Клиентка может загрузить их в боте, или добавьте сами.
          </p>
        ) : (
          <>
            {photoDays.length >= 2 && (
              <DateBar
                sides={(
                  [
                    ['было', cmpDayA, setPhotoCmpA],
                    ['стало', cmpDayB, setPhotoCmpB],
                  ] as const
                ).map(([label, day, set]) => ({
                  label,
                  text: fmtLong(day.date),
                  value: day.day,
                  options: [...photoDays].reverse().map((d: any) => ({ value: d.day, text: fmtDate(d.date) })),
                  onChange: set,
                }))}
              />
            )}
            <div className={`grid gap-2.5 ${photoDays.length >= 2 ? 'grid-cols-2' : 'grid-cols-1 max-w-[60%]'}`}>
              {(photoDays.length >= 2 ? [pa, pb] : [cmpDayB?.byAngle[cmpAngle]]).map((ph: any, i: number) => (
                <button
                  key={i}
                  disabled={!ph}
                  onClick={() => {
                    const a2 = ANGLES.find((a) => a.key === cmpAngle)!
                    if (photoDays.length >= 2)
                      setFullscreen({
                        label: a2.label,
                        a: pa ? { id: pa.id, caption: `Было · ${fmtDate(cmpDayA.date)}` } : null,
                        b: pb ? { id: pb.id, caption: `Стало · ${fmtDate(cmpDayB.date)}` } : null,
                      })
                    else if (ph)
                      setFullscreen({ label: a2.label, a: { id: ph.id, caption: fmtDate(cmpDayB.date) }, b: null })
                  }}
                  className={frame}
                >
                  {ph ? (
                    <>
                      <AuthImage
                        src={adminClientsApi.photoFileUrl(id!, ph.id, true)}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/40 text-white flex items-center justify-center">
                        <Maximize2 className="w-3.5 h-3.5" />
                      </span>
                    </>
                  ) : (
                    <span className="flex flex-col items-center gap-1 text-[#B3B1A8] text-[13px]">
                      <Camera className="w-5 h-5" />
                      нет фото
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div className="flex bg-[#F6F4EF] rounded-xl p-[3px] gap-[3px] mt-3">
              {ANGLES.map((a) => (
                <button
                  key={a.key}
                  onClick={() => setCmpAngle(a.key)}
                  aria-pressed={cmpAngle === a.key}
                  className={`flex-1 py-2 rounded-[9px] text-[13.5px] font-semibold transition-colors ${
                    cmpAngle === a.key ? 'bg-white text-gray-900 shadow-[0_1px_3px_rgba(60,50,30,.12)]' : 'text-[#7C7B73]'
                  }`}
                >
                  {a.short}
                </button>
              ))}
            </div>
          </>
        )}

        <button
          onClick={() => setAllPhotosOpen((v) => !v)}
          className="w-full mt-3 py-3 rounded-[14px] bg-[#F1EEE7] text-gray-900 text-[15px] font-medium"
        >
          {allPhotosOpen ? 'Скрыть все фото и загрузку' : 'Все фото и загрузка'}
        </button>
        {allPhotosOpen && (
          <div className="mt-3">
        {/* Загрузка от тренера */}
        <div className="flex flex-wrap items-end gap-3 mb-4 bg-[#F6F4EF] rounded-2xl p-3.5">
          <div>
            <label className="block text-xs text-gray-500 mb-1">Ракурс</label>
            <select
              value={photoAngle}
              onChange={(e) => setPhotoAngle(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
            >
              {ANGLES.map((a) => (
                <option key={a.key} value={a.key}>{a.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">Дата</label>
            <input
              type="date"
              value={photoDate}
              onChange={(e) => setPhotoDate(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              setPhotoUploading(true)
              photoUploadMut.mutate(f)
            }}
          />
          <button
            onClick={() => photoInputRef.current?.click()}
            disabled={photoUploading}
            className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-lg hover:opacity-90 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {photoUploading ? 'Загрузка…' : 'Загрузить фото'}
          </button>
          <p className="text-xs text-gray-400 w-full">
            Фото хранятся приватно — видите только вы и клиент.
          </p>
        </div>


          <div className="space-y-4">
            {photoDays.map((d: any) => (
              <div key={d.day}>
                <p className="text-sm font-medium text-gray-700 mb-2">{fmtDate(d.date)}</p>
                <div className="grid grid-cols-4 gap-2">
                  {ANGLES.map((a) => {
                    const p = d.byAngle[a.key]
                    if (!p)
                      return (
                        <div
                          key={a.key}
                          className="aspect-[3/4] rounded-lg bg-gray-50 flex items-center justify-center text-xs text-gray-300"
                        >
                          {a.label}
                        </div>
                      )
                    return (
                      <div key={a.key} className="relative group">
                        {/* Клик — фото на весь экран с приближением (работает и для первого отчёта) */}
                        <div
                          className="cursor-zoom-in"
                          title="Открыть на весь экран"
                          onClick={() =>
                            setFullscreen({
                              label: `${a.label} · ${fmtDate(d.date)}`,
                              a: { id: p.id, caption: fmtDate(d.date) },
                              b: null,
                            })
                          }
                        >
                          <AuthImage
                            src={adminClientsApi.photoFileUrl(id!, p.id, true)}
                            className="aspect-[3/4] w-full object-cover rounded-lg"
                          />
                        </div>
                        <span className="pointer-events-none absolute bottom-1 left-1 text-[10px] text-white bg-black/40 px-1.5 py-0.5 rounded">
                          {a.label}
                        </span>
                        <button
                          onClick={() => {
                            if (confirm('Удалить фото?')) photoDelMut.mutate(p.id)
                          }}
                          className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/40 text-white flex items-center justify-center"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          </div>
        )}
      </Fold>

      {/* Полноэкранное сравнение пары фото. Каждое фото приближается отдельно:
          двойной клик или колесо мыши; закрытие — крестик или Esc. */}
      {fullscreen && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col">
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-white text-sm font-medium">
              {fullscreen.label}
              <span className="text-white/50 font-normal ml-3 text-xs">
                двойной клик или колесо мыши — приблизить
              </span>
            </span>
            <button
              onClick={() => setFullscreen(null)}
              aria-label="Закрыть"
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className={`flex-1 min-h-0 grid gap-1 p-1 ${
              fullscreen.b && fullscreen.a ? 'grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {fullscreen.a && (
              <ZoomableImage
                key={fullscreen.a.id}
                src={adminClientsApi.photoFileUrl(id!, fullscreen.a.id)}
                caption={fullscreen.a.caption}
              />
            )}
            {fullscreen.b && (
              <ZoomableImage
                key={fullscreen.b.id}
                src={adminClientsApi.photoFileUrl(id!, fullscreen.b.id)}
                caption={fullscreen.b.caption}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
