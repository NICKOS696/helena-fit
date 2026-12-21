import { compressImage } from '../utils/compressImage'
import { useState, useRef, useMemo, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useTelegramBackButton } from '@/hooks/useTelegramBackButton'
import { hasNativeBack } from '@/components/HeaderBack'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { clientsApi } from '@/lib/api'
import { Card } from '@/components/Card'
import { AuthImage } from '@/components/AuthImage'
import { haptic, tg } from '@/lib/telegram'
import { pluralize } from '@/utils/plural'
import {
  ArrowLeft,
  Plus,
  Trash2,
  Ruler,
  ChevronDown,
  Camera,
  Maximize2,
  X,
} from 'lucide-react'

// Поля замера: ключ, короткая подпись (история/сравнение), подпись в форме, единица
const FIELDS: { key: string; label: string; form: string; unit: string }[] = [
  { key: 'weight', label: 'Вес', form: 'Вес', unit: 'кг' },
  { key: 'chest', label: 'Грудь', form: 'Объём груди', unit: 'см' },
  { key: 'waist', label: 'Талия', form: 'Объём талии', unit: 'см' },
  { key: 'belly', label: 'Живот', form: 'Объём живота (по самой выпуклой части)', unit: 'см' },
  { key: 'hips', label: 'Бёдра', form: 'Объём бёдер (по самой выпуклой части)', unit: 'см' },
  { key: 'thigh', label: 'Под ягодицами', form: 'Объём ног под ягодицами', unit: 'см' },
]

type Angle = 'FRONT' | 'SIDE_LEFT' | 'SIDE_RIGHT' | 'BACK'

const ANGLES: { key: Angle; label: string; short: string }[] = [
  { key: 'FRONT', label: 'Вид спереди', short: 'Спереди' },
  { key: 'SIDE_LEFT', label: 'Сбоку слева', short: 'Слева' },
  { key: 'SIDE_RIGHT', label: 'Сбоку справа', short: 'Справа' },
  { key: 'BACK', label: 'Вид сзади', short: 'Сзади' },
]

const emptyForm = () => ({
  weight: '',
  chest: '',
  waist: '',
  belly: '',
  hips: '',
  thigh: '',
})

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })

// Цвета записок-стикеров в разделе «Мои отзывы»
const STICKERS = [
  { bg: '#F8EFD2', ink: '#4A4530', dim: '#9A8F62' },
  { bg: '#E6ECD9', ink: '#3F4732', dim: '#7F8B66' },
  { bg: '#F6E3D8', ink: '#55402F', dim: '#A8806A' },
  { bg: '#DDEAF3', ink: '#30475A', dim: '#6E8DA6' },
]

const fmtLong = (d: string) =>
  new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
// Число с запятой и изменение со знаком: 2,2 и −2,2
const num = (v: number) => String(v).replace('.', ',')
const signed = (d: number) => `${d > 0 ? '+' : d < 0 ? '−' : ''}${num(Math.abs(d))}`

// Полоса «было → стало» с выбором двух дат — одна и та же для замеров и для фото
const DateBar = ({
  className,
  sides,
}: {
  className: string
  sides: {
    label: string
    text: string
    value: string
    options: { value: string; text: string }[]
    onChange: (v: string) => void
  }[]
}) => (
  <div className={`flex items-center ${className}`}>
    {sides.map((sd, i) => (
      <div key={sd.label} className="contents">
        {i === 1 && <span className="px-2 text-[13px] text-[#B9B6AC]">→</span>}
        {/* «было»/«стало» не пишем: стрелка между датами говорит то же, а строка выходит тоньше */}
        <label className="relative flex-1 min-w-0 flex items-center gap-0.5 h-[40px] px-3 rounded-xl bg-[#F6F4EF]">
          <span className="flex-1 min-w-0 truncate text-[14px] font-medium text-text-primary">
            {sd.text}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-[#B9B6AC] shrink-0" />
          <select
            aria-label={sd.label}
            value={sd.value}
            onChange={(e) => sd.onChange(e.target.value)}
            className="absolute inset-0 w-full h-full opacity-0 text-base"
          >
            {!sd.value && <option value="">выбрать дату</option>}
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

// Фото с щипком-зумом: pinch (масштаб), перетаскивание при увеличении,
// двойной тап — приблизить/сбросить.
const ZoomableImage = ({ src, caption }: { src: string; caption?: string }) => {
  const [t, setT] = useState({ s: 1, x: 0, y: 0 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const start = useRef<{
    dist: number
    s: number
    x: number
    y: number
    mx: number
    my: number
  } | null>(null)
  const lastTap = useRef(0)

  const onPointerDown = (e: React.PointerEvent) => {
    const el = e.currentTarget as Element
    el.setPointerCapture?.(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const pts = [...pointers.current.values()]
    if (pts.length === 2) {
      start.current = {
        dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        s: t.s,
        x: t.x,
        y: t.y,
        mx: (pts[0].x + pts[1].x) / 2,
        my: (pts[0].y + pts[1].y) / 2,
      }
    } else if (pts.length === 1) {
      start.current = { dist: 0, s: t.s, x: t.x, y: t.y, mx: e.clientX, my: e.clientY }
      const now = Date.now()
      if (now - lastTap.current < 300) {
        setT(t.s > 1 ? { s: 1, x: 0, y: 0 } : { s: 2.5, x: 0, y: 0 })
        start.current = null
      }
      lastTap.current = now
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const st = start.current
    if (!st) return
    const pts = [...pointers.current.values()]
    if (pts.length === 2 && st.dist > 0) {
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
      const s = Math.min(5, Math.max(1, (st.s * dist) / st.dist))
      const mx = (pts[0].x + pts[1].x) / 2
      const my = (pts[0].y + pts[1].y) / 2
      setT({ s, x: st.x + (mx - st.mx), y: st.y + (my - st.my) })
    } else if (pts.length === 1 && t.s > 1) {
      setT((cur) => ({ s: cur.s, x: st.x + (e.clientX - st.mx), y: st.y + (e.clientY - st.my) }))
    }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    const pts = [...pointers.current.values()]
    if (pts.length === 1) {
      start.current = { dist: 0, s: t.s, x: t.x, y: t.y, mx: pts[0].x, my: pts[0].y }
    } else {
      start.current = null
    }
    setT((cur) => (cur.s <= 1.02 ? { s: 1, x: 0, y: 0 } : cur))
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div
        className="flex-1 min-h-0 overflow-hidden"
        style={{ touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div
          className="w-full h-full"
          style={{
            transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})`,
            transition: start.current ? 'none' : 'transform 0.15s ease-out',
          }}
        >
          <AuthImage
            src={src}
            className="w-full h-full object-contain pointer-events-none select-none"
          />
        </div>
      </div>
      {caption && <p className="text-center text-white/80 text-xs py-1.5">{caption}</p>}
    </div>
  )
}

// Первичная анкета — заполняется один раз перед доступом к прогрессу
const QuestionnaireForm = ({ onDone }: { onDone: () => void }) => {
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [health, setHealth] = useState('')

  const mut = useMutation({
    mutationFn: () => clientsApi.submitQuestionnaire({ fullName, birthDate, health }),
    onSuccess: () => {
      haptic.notify('success')
      onDone()
    },
    onError: () => alert('Не удалось сохранить анкету. Проверьте поля и попробуйте ещё раз.'),
  })

  const canSubmit = fullName.trim().length > 2 && birthDate && health.trim().length > 0

  return (
    <div className="p-4 space-y-3 pb-8">
      {!hasNativeBack() && (
        <button
          onClick={() => navigate('/profile')}
          className="flex items-center gap-1 text-sm text-text-secondary"
        >
          <ArrowLeft className="w-4 h-4" />
          Профиль
        </button>
      )}
      <h1 className="text-2xl font-bold text-text-primary">Анкета</h1>
      <Card className="!rounded-[20px]">
        <p className="text-sm text-text-secondary mb-4">
          Заполняется один раз — чтобы тренер знал, с чем работает. Данные видит только
          тренер 💚
        </p>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-text-secondary mb-1">
              Фамилия Имя Отчество
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Иванова Мария Сергеевна"
              className="w-full px-3.5 py-3 bg-[#F3F1EB] rounded-[13px] text-base text-text-primary outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <div>
            <label className="block text-xs text-text-secondary mb-1">Дата рождения</label>
            <input
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full px-3.5 py-3 bg-[#F3F1EB] rounded-[13px] text-base text-text-primary outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <div>
            <label className="block text-xs text-text-secondary mb-1">
              Состояние здоровья
            </label>
            <textarea
              value={health}
              onChange={(e) => setHealth(e.target.value)}
              rows={5}
              placeholder="Хронические заболевания, травмы, ограничения по нагрузке, беременность, аллергии, принимаемые препараты — всё, что важно знать тренеру"
              className="w-full px-3.5 py-3 bg-[#F3F1EB] rounded-[13px] text-base text-text-primary outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>
        <button
          onClick={() => mut.mutate()}
          disabled={!canSubmit || mut.isPending}
          className="w-full mt-4 bg-primary text-white py-3.5 rounded-[14px] font-semibold disabled:opacity-50"
        >
          {mut.isPending ? 'Сохраняю…' : 'Сохранить и продолжить'}
        </button>
      </Card>
    </div>
  )
}

export const ProgressPage = () => {
  useTelegramBackButton()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [showPhotoForm, setShowPhotoForm] = useState(false)
  // Какой фотоотчёт открыт в форме: null — сегодняшний, иначе день прошлого отчёта
  const [photoDay, setPhotoDay] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm())
  // Сравнение замеров
  const [compareA, setCompareA] = useState('')
  const [compareB, setCompareB] = useState('')
  // Какой ракурс показываем в сравнении фото
  const [angle, setAngle] = useState<Angle>('FRONT')
  // Блок «Фото» свёрнут, пока его не откроют: снимки не видны сразу и не грузятся зря
  const [photosOpen, setPhotosOpen] = useState(false)
  const [measOpen, setMeasOpen] = useState(false)
  // «Все фотоотчёты»: какой день раскрыт (по одному, остальные свёрнуты)
  const [openDay, setOpenDay] = useState('')
  // Даты фото можно выбрать отдельно; пусто — берём ближайшие к датам замеров
  const [photoCmpA, setPhotoCmpA] = useState('')
  const [photoCmpB, setPhotoCmpB] = useState('')
  // Выбранные (ещё не загруженные) фото по ракурсам — грузим по кнопке «Сохранить»
  const [pendingPhotos, setPendingPhotos] = useState<
    Partial<Record<Angle, { file: File; url: string }>>
  >({})
  // Впечатления от тренировок
  const [showFbForm, setShowFbForm] = useState(false)
  const [fbText, setFbText] = useState('')
  // Полноэкранный просмотр: пара фото (сравнение) или одно фото (история)
  const [fullscreen, setFullscreen] = useState<{
    label: string
    a?: { id: string; caption: string } | null
    b?: { id: string; caption: string } | null
  } | null>(null)

  // Из «Кабинета» приходим сразу в нужную форму: замеры или фотоотчёт
  const location = useLocation()
  // Форму открыли прямо из кабинета — после «Отмена» или «Сохранить» возвращаемся туда же
  const fromCabinet = !!(location.state as any)?.open
  const backIfFromCabinet = () => {
    if (fromCabinet) navigate('/cabinet', { replace: true })
  }
  useEffect(() => {
    const open = (location.state as any)?.open
    if (open === 'meas') setShowForm(true)
    if (open === 'photo') setShowPhotoForm(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Гейт: страница только для клиентов тренера
  const { data: meData, isLoading: meLoading } = useQuery({
    queryKey: ['client-me'],
    queryFn: () => clientsApi.getMe(),
  })
  const isClient = meData?.data?.isClient

  const { data, isLoading } = useQuery({
    queryKey: ['client-measurements'],
    queryFn: () => clientsApi.getMeasurements(),
    enabled: !!isClient,
  })
  const measurements: any[] = useMemo(() => data?.data || [], [data])


  const { data: photosData } = useQuery({
    queryKey: ['client-photos'],
    queryFn: () => clientsApi.getPhotos(),
    enabled: !!isClient,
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

  // ===== Мутации =====
  const addMut = useMutation({
    mutationFn: () => {
      const payload: any = {}
      for (const f of FIELDS) {
        const v = (form as any)[f.key]
        if (v !== '' && !isNaN(Number(v))) payload[f.key] = Number(v)
      }
      return clientsApi.addMeasurement(payload)
    },
    onSuccess: () => {
      haptic.notify('success')
      qc.invalidateQueries({ queryKey: ['client-measurements'] })
      setForm(emptyForm())
      setShowForm(false)
      backIfFromCabinet()
    },
    onError: () => alert('Не удалось сохранить. Заполните хотя бы одно поле и попробуйте ещё раз.'),
  })

  const delMut = useMutation({
    mutationFn: (id: string) => clientsApi.deleteMeasurement(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['client-measurements'] }),
  })

  // ===== Отчёт за месяц: что сдано, что осталось =====
  const report = useMemo(() => {
    const DAY = 86400000
    const dayKey = (t: number) => new Date(t + 5 * 3600 * 1000).toISOString().slice(0, 10)
    const fmtLong = (d: Date) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
    const sorted = [...measurements].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    )
    const first = sorted[0]
    const last = sorted[sorted.length - 1]
    const now = Date.now()
    const due = last ? new Date(last.date) : null
    if (due) due.setMonth(due.getMonth() + 1)
    const measDone = !!last && !!due && now < due.getTime()
    const daysLeft = due ? Math.ceil((due.getTime() - now) / DAY) : 0

    // Фотоотчёт текущего цикла: снят не раньше, чем за 2 дня до последних замеров
    // (или до срока, если замеры уже пора делать)
    const cycleFrom = !last
      ? ''
      : dayKey((measDone ? new Date(last.date).getTime() : due!.getTime()) - 2 * DAY)
    const current = photoDays.find((d) => d.day >= cycleFrom)
    const photoCount = current ? ANGLES.filter((a) => current.byAngle[a.key]).length : 0
    const photoDone = photoCount === ANGLES.length

    // Результат с первого замера — коротко, для подзаголовка раздела
    const diff = (key: string) => {
      const vals = sorted.map((m) => m[key]).filter((v) => v != null)
      if (vals.length < 2) return null
      return Math.round((vals[vals.length - 1] - vals[0]) * 10) / 10
    }
    const fmtDiff = (v: number, unit: string) =>
      `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)} ${unit}`
    const resultParts = [
      { v: diff('weight'), unit: 'кг', label: 'вес' },
      { v: diff('waist'), unit: 'см', label: 'талия' },
      { v: diff('hips'), unit: 'см', label: 'бёдра' },
    ]
      .filter((r) => r.v !== null)
      .map((r) => ({ text: fmtDiff(r.v as number, r.unit), label: r.label }))

    const nextText = due ? fmtLong(due) : ''
    const monthOf = (d: Date) => d.toLocaleDateString('ru-RU', { month: 'long' })
    let title = 'Всё сдано 🌿'
    let sub = `следующий отчёт — ${nextText}, через ${daysLeft} ${pluralize(daysLeft, 'день', 'дня', 'дней')}`
    if (!last) {
      title = 'Начнём с точки «до»'
      sub = 'Внеси первые замеры и сделай фото'
    } else if (!measDone) {
      title = 'Пора сдать отчёт'
      sub = daysLeft < 0 ? `срок был ${nextText}` : 'срок — сегодня'
    } else if (!photoDone) {
      title = 'Осталось сдать фото'
      sub = `следующий отчёт — ${nextText}`
    }
    return {
      label: !last
        ? 'Первый отчёт'
        : `Отчёт за ${monthOf(measDone ? new Date(last.date) : new Date())}`,
      title,
      sub,
      measDone,
      measText: measDone
        ? `сданы ${fmtLong(new Date(last.date))}`
        : last
          ? 'пора сделать — 6 значений'
          : '6 значений, пара минут',
      photoDone,
      photoCount,
      photoText: photoDone
        ? `сдан ${fmtLong(new Date(current!.date))}`
        : photoCount > 0
          ? `загружено ${photoCount} из 4`
          : '4 фото: спереди, с боков, сзади',
      // куда догружать: в уже начатый отчёт этого цикла или в сегодняшний
      photoDay: current && photoCount > 0 ? (current.day as string) : null,
      sinceText: first ? fmtLong(new Date(first.date)) : '',
      resultParts,
    }
  }, [measurements, photoDays])

  // Сегодняшний фотоотчёт (день по Ташкенту): его можно дополнять и заменять
  const todayKey = new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10)
  const todayPhotos: Record<string, any> =
    photoDays.find((d) => d.day === todayKey)?.byAngle || {}
  // Фотоотчёт, открытый в форме (сегодняшний или выбранный прошлый)
  const formDay = photoDay ? photoDays.find((d) => d.day === photoDay) : undefined
  const formPhotos: Record<string, any> = photoDay ? formDay?.byAngle || {} : todayPhotos
  const hasFormPhotos = Object.keys(formPhotos).length > 0
  // Каких ракурсов не хватает с учётом уже загруженных и только что выбранных
  const missingAngles = ANGLES.filter((a) => !pendingPhotos[a.key] && !formPhotos[a.key])
  // Открыть форму фотоотчёта: без аргумента — сегодняшний, с днём — прошлый
  const openPhotoForm = (day: string | null) => {
    haptic.selection()
    clearPending()
    setPhotoDay(day && day !== todayKey ? day : null)
    setShowPhotoForm(true)
    window.scrollTo(0, 0)
  }
  const missingText = missingAngles.map((a) => `«${a.label}»`).join(', ')

  // Вопрос «да/нет»: внутри Telegram — его окно, в браузере — обычное
  const askConfirm = (text: string, onYes: () => void) => {
    const w = tg as any
    if (w?.initData && typeof w.showConfirm === 'function' && w.isVersionAtLeast?.('6.2')) {
      w.showConfirm(text, (ok: boolean) => ok && onYes())
    } else if (window.confirm(text)) {
      onYes()
    }
  }

  const clearPending = () => {
    Object.values(pendingPhotos).forEach((p) => p && URL.revokeObjectURL(p.url))
    setPendingPhotos({})
  }

  // Загрузка всех выбранных фото по кнопке «Сохранить»
  const photoSaveMut = useMutation({
    mutationFn: async () => {
      for (const a of ANGLES) {
        const p = pendingPhotos[a.key]
        // Для прошлого отчёта передаём его дату — фото попадёт в тот же день
        if (p) {
          const file = await compressImage(p.file)
          await clientsApi.addPhoto(file, a.key, photoDay ? formDay?.date : undefined)
        }
      }
    },
    onSuccess: () => {
      haptic.notify('success')
      qc.invalidateQueries({ queryKey: ['client-photos'] })
      clearPending()
      setShowPhotoForm(false)
      setPhotoDay(null)
      backIfFromCabinet()
    },
    onError: (e: any) => {
      qc.invalidateQueries({ queryKey: ['client-photos'] })
      alert(
        e?.response?.status === 413
          ? 'Фото слишком большое. Попробуй выбрать другое или сделать снимок заново.'
          : e?.response?.data?.message ||
              'Не удалось загрузить фото. Проверь соединение и попробуй ещё раз.',
      )
    },
  })

  const photoDelMut = useMutation({
    mutationFn: (id: string) => clientsApi.deletePhoto(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['client-photos'] }),
  })

  // ===== Впечатления от тренировок =====
  const { data: fbData } = useQuery({
    queryKey: ['client-feedback'],
    queryFn: () => clientsApi.getFeedback(),
    enabled: !!isClient,
  })
  const feedback: any[] = fbData?.data || []

  const fbAddMut = useMutation({
    mutationFn: () => clientsApi.addFeedback(fbText),
    onSuccess: () => {
      haptic.notify('success')
      qc.invalidateQueries({ queryKey: ['client-feedback'] })
      setFbText('')
      setShowFbForm(false)
    },
    onError: () => alert('Не удалось отправить. Попробуйте ещё раз.'),
  })

  const fbDelMut = useMutation({
    mutationFn: (id: string) => clientsApi.deleteFeedback(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['client-feedback'] }),
  })

  // Выбор файла для конкретного ракурса (у каждого слота свой input)
  const onPickAngle = (angle: Angle, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setPendingPhotos((prev) => {
      const old = prev[angle]
      if (old) URL.revokeObjectURL(old.url)
      return { ...prev, [angle]: { file, url: URL.createObjectURL(file) } }
    })
  }

  if (meLoading) {
    return (
      <div className="p-4">
        <div className="animate-pulse bg-white rounded-card h-40" />
      </div>
    )
  }

  if (!isClient) {
    return (
      <div className="p-4">
        <Card className="!rounded-[20px]">
          <div className="text-center py-10 px-4">
            <Ruler className="w-12 h-12 mx-auto mb-3 text-gray-300" />
            <p className="font-bold text-text-primary mb-1">Раздел для клиентов тренера</p>
            <p className="text-sm text-text-secondary">
              Здесь клиенты Елены ведут замеры и следят за прогрессом. Хочешь так же —
              напиши нам 💚
            </p>
          </div>
        </Card>
      </div>
    )
  }

  // Анкета не заполнена — показываем её первой (обязательный шаг)
  if (!meData?.data?.hasQuestionnaire) {
    return <QuestionnaireForm onDone={() => qc.invalidateQueries({ queryKey: ['client-me'] })} />
  }

  // Замер сохраняется только целиком: нужны все шесть значений
  const allFilled = FIELDS.every((f) => String((form as any)[f.key] ?? '').trim() !== '')

  // Сравнение замеров: по умолчанию первый ↔ последний
  const first = measurements[measurements.length - 1]
  const last = measurements[0]
  const mA = measurements.find((m) => m.id === compareA) || first
  const mB = measurements.find((m) => m.id === compareB) || last
  const compareRows = FIELDS.map((f) => {
    const a = mA?.[f.key]
    const b = mB?.[f.key]
    if (a == null || b == null) return null
    return { ...f, a, b, d: Math.round((b - a) * 10) / 10 }
  }).filter(Boolean) as { key: string; label: string; unit: string; a: number; b: number; d: number }[]

  // Сравнение: один выбор дат «было → стало» и для замеров, и для фото.
  // Фото берём из фотоотчёта, ближайшего по дате к выбранному замеру.
  const dayOf = (iso: string) =>
    new Date(new Date(iso).getTime() + 5 * 3600 * 1000).toISOString().slice(0, 10)
  const nearestPhotoDay = (m: any) => {
    if (!m || !photoDays.length) return undefined
    const t = Date.parse(dayOf(m.date))
    return [...photoDays].sort(
      (x, y) => Math.abs(Date.parse(x.day) - t) - Math.abs(Date.parse(y.day) - t),
    )[0]
  }
  const twoMeas = measurements.length >= 2
  const pickedA = photoDays.find((d) => d.day === photoCmpA)
  const pickedB = photoDays.find((d) => d.day === photoCmpB)
  const cmpDayB = pickedB || (twoMeas && nearestPhotoDay(mB)) || photoDays[0]
  let cmpDayA = pickedA || (twoMeas && nearestPhotoDay(mA)) || photoDays[photoDays.length - 1]
  // одна и та же дата с обеих сторон сама собой не ставится — только если выбрали нарочно
  if (!pickedA && cmpDayA?.day === cmpDayB?.day) cmpDayA = undefined
  const weightDiff =
    twoMeas && mA?.weight != null && mB?.weight != null
      ? Math.round((mB.weight - mA.weight) * 10) / 10
      : null
  const mainView = !showForm && !showPhotoForm && !showFbForm
  // Внутренние экраны: /progress/history, /progress/photos, /progress/feedback
  const sub = location.pathname.split('/')[2] || ''
  const angleInfo = ANGLES.find((a) => a.key === angle)!
  const photoA = cmpDayA?.byAngle[angle]
  const photoB = cmpDayB?.byAngle[angle]
  const openPair = () =>
    setFullscreen({
      label: angleInfo.label,
      a: photoA ? { id: photoA.id, caption: `Было · ${fmtLong(cmpDayA.date)}` } : null,
      b: photoB ? { id: photoB.id, caption: `Стало · ${fmtLong(cmpDayB.date)}` } : null,
    })
  const whiteBtn =
    'flex-1 bg-white rounded-xl shadow-card py-[13px] text-[15px] font-medium text-[#5A6447] whitespace-nowrap active:scale-[0.98] transition-transform'
  const frame =
    'relative aspect-[3/4] rounded-2xl overflow-hidden bg-[#F3F1EB] shadow-[inset_0_0_0_1px_#E4E0D6] flex items-center justify-center'

  return (
    <div className="p-4 space-y-3 pb-8">
      {!hasNativeBack() && (
        <button
          onClick={() => navigate(sub ? '/progress' : '/cabinet')}
          className="flex items-center gap-1 text-sm text-text-secondary"
        >
          <ArrowLeft className="w-4 h-4" />
          {sub ? 'Мои результаты' : 'Кабинет'}
        </button>
      )}

      {mainView && !sub && (
        <>
          {/* Главная цифра: вес между выбранными датами */}
          <section
            className="relative overflow-hidden rounded-[20px] text-white p-[18px] shadow-card"
            style={{ background: 'linear-gradient(135deg,#5E6A48 0%,#7F8B66 55%,#A3AD8A 100%)' }}
          >
            <span className="absolute -top-16 -left-10 w-44 h-44 rounded-full bg-white/10" />
            {/* веточка на фоне справа — просто украшение */}
            <svg
              viewBox="0 0 130 125"
              aria-hidden
              className="absolute -right-1 -bottom-3 h-[128%] w-auto text-white opacity-[0.16] pointer-events-none"
              fill="currentColor"
            >
              <path d="M25 118Q70 80 98 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M0 0C7 -9 22 -10 30 0C22 10 7 9 0 0Z" transform="translate(42.3 101.6) rotate(-125) scale(0.8)" />
              <path d="M0 0C7 -9 22 -10 30 0C22 10 7 9 0 0Z" transform="translate(42.3 101.6) rotate(-8) scale(0.8)" />
              <path d="M0 0C7 -9 22 -10 30 0C22 10 7 9 0 0Z" transform="translate(58.3 82.8) rotate(-128) scale(0.92)" />
              <path d="M0 0C7 -9 22 -10 30 0C22 10 7 9 0 0Z" transform="translate(58.3 82.8) rotate(-12) scale(0.92)" />
              <path d="M0 0C7 -9 22 -10 30 0C22 10 7 9 0 0Z" transform="translate(72.9 61.6) rotate(-132) scale(0.88)" />
              <path d="M0 0C7 -9 22 -10 30 0C22 10 7 9 0 0Z" transform="translate(72.9 61.6) rotate(-18) scale(0.88)" />
              <path d="M0 0C7 -9 22 -10 30 0C22 10 7 9 0 0Z" transform="translate(86.1 38) rotate(-138) scale(0.72)" />
              <path d="M0 0C7 -9 22 -10 30 0C22 10 7 9 0 0Z" transform="translate(86.1 38) rotate(-25) scale(0.72)" />
              <path d="M0 0C7 -9 22 -10 30 0C22 10 7 9 0 0Z" transform="translate(98 12) rotate(-70) scale(0.7)" />
            </svg>
            <div className="relative">
              {weightDiff != null ? (
                <>
                  <p className="text-[13.5px] text-white/90">
                    Вес, {fmtLong(mA.date)} → {fmtLong(mB.date)}
                  </p>
                  <p className="text-[38px] leading-tight font-bold tabular-nums mt-0.5">
                    {signed(weightDiff)}
                    <span className="text-lg font-semibold"> кг</span>
                  </p>
                </>
              ) : measurements.length === 1 ? (
                <>
                  <p className="text-2xl font-bold leading-tight">Точка «до» записана</p>
                  <p className="text-sm text-white/90 mt-1">
                    После следующих замеров здесь будет видно, что изменилось
                  </p>
                </>
              ) : (
                <>
                  <p className="text-2xl font-bold leading-tight">Начнём с точки «до»</p>
                  <p className="text-sm text-white/90 mt-1">Внеси первые замеры и сделай фото</p>
                </>
              )}
            </div>
          </section>

          <div className="flex gap-2">
            <button
              onClick={() => {
                haptic.selection()
                setShowForm(true)
                window.scrollTo(0, 0)
              }}
              className={whiteBtn}
            >
              Внести замеры
            </button>
            <button onClick={() => openPhotoForm(report.photoDay)} className={whiteBtn}>
              Добавить фото
            </button>
          </div>

          {/* Замеры */}
          {isLoading ? (
            <div className="animate-pulse bg-white rounded-[20px] h-40" />
          ) : (
            measurements.length > 0 && (
              <section className="bg-white rounded-[20px] shadow-card px-4 pt-4 pb-1.5">
                <button
                  onClick={() => setMeasOpen((v) => !v)}
                  aria-expanded={measOpen}
                  className={`w-full flex items-center gap-3 text-left ${measOpen ? '' : 'pb-2.5'}`}
                >
                  <span className="flex-1 min-w-0">
                    <span className="block font-bold text-text-primary">Замеры</span>
                    {!measOpen && (
                      <span className="block text-[13px] text-text-secondary">
                        {twoMeas ? 'было и стало, сравни любые две даты' : 'твои объёмы в сантиметрах'}
                      </span>
                    )}
                  </span>
                  <span className="text-[13.5px] font-medium text-[#5A6447]">
                    {measOpen ? 'Скрыть' : 'Показать'}
                  </span>
                  <ChevronDown
                    className={`w-[18px] h-[18px] text-text-secondary transition-transform ${measOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {measOpen && (
                  <div className="mt-3">
                {twoMeas && (
                  <DateBar
                    className="mb-1"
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
                )}
                {twoMeas && (
                  <div className="flex items-center gap-2 pt-1.5">
                    <span className="flex-1" />
                    <span className="text-[12px] text-[#A8A69D] whitespace-nowrap">было → стало</span>
                    <span className="w-12 text-right text-[12px] text-[#A8A69D]">разница</span>
                  </div>
                )}
                <div className="divide-y divide-[#EFECE4]">
                  {twoMeas
                    ? compareRows.map((r) => (
                        <div key={r.key} className="flex items-center gap-2 py-2.5 text-[15px]">
                          <span className="flex-1 min-w-0 text-text-secondary truncate">{r.label}</span>
                          <span className="text-text-primary tabular-nums whitespace-nowrap">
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
                      ))
                    : FIELDS.filter((f) => last?.[f.key] != null).map((f) => (
                        <div key={f.key} className="flex items-center gap-2 py-2.5 text-[15px]">
                          <span className="flex-1 text-text-secondary">{f.label}</span>
                          <span className="text-text-primary tabular-nums">
                            {num(last[f.key])} {f.unit}
                          </span>
                        </div>
                      ))}
                </div>
                {twoMeas && compareRows.length === 0 && (
                  <p className="text-sm text-text-secondary py-3">
                    В выбранных датах нет совпадающих измерений
                  </p>
                )}
                <button
                  onClick={() => {
                    haptic.selection()
                    navigate('/progress/history')
                    window.scrollTo(0, 0)
                  }}
                  className="w-full flex items-center justify-between mt-1 pb-2.5 border-t border-[#EFECE4] pt-3 text-[14px] font-medium text-[#5A6447]"
                >
                  История замеров
                  <ChevronDown className="w-4 h-4 -rotate-90 text-[#B9B6AC]" />
                </button>
                  </div>
                )}
              </section>
            )
          )}

          {/* Фото: один ракурс, было и стало рядом */}
          {photoDays.length > 0 && (
            <section className="bg-white rounded-[20px] shadow-card p-4">
              <button
                onClick={() => setPhotosOpen((v) => !v)}
                aria-expanded={photosOpen}
                className="w-full flex items-center gap-3 text-left"
              >
                <span className="flex-1 min-w-0">
                  <span className="block font-bold text-text-primary">Фото</span>
                  {!photosOpen && (
                    <span className="block text-[13px] text-text-secondary">
                      было и стало, сравни любые две даты
                    </span>
                  )}
                </span>
                <span className="text-[13.5px] font-medium text-[#5A6447]">
                  {photosOpen ? 'Скрыть' : 'Показать'}
                </span>
                <ChevronDown
                  className={`w-[18px] h-[18px] text-text-secondary transition-transform ${photosOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {photosOpen && (
                <div className="mt-3">
              <DateBar
                className="mb-2.5"
                sides={(
                  [
                    ['было', cmpDayA, setPhotoCmpA],
                    ['стало', cmpDayB, setPhotoCmpB],
                  ] as const
                ).map(([label, day, set]) => ({
                  label,
                  text: day ? fmtLong(day.date) : 'выбрать дату',
                  value: day?.day || '',
                  options: [...photoDays].reverse().map((d) => ({ value: d.day, text: fmtDate(d.date) })),
                  onChange: set,
                }))}
              />
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ['было', photoA],
                    ['стало', photoB],
                  ] as const
                ).map(([label, ph]) => (
                  <div key={label} className="min-w-0">
                    <div className={frame} onClick={ph ? openPair : undefined}>
                      {ph ? (
                        <>
                          <AuthImage
                            src={clientsApi.photoFileUrl(ph.id, true)}
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                          <span className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/35 text-white flex items-center justify-center pointer-events-none">
                            <Maximize2 className="w-3.5 h-3.5" />
                          </span>
                        </>
                      ) : (
                        <span className="flex flex-col items-center gap-1.5 text-[#B9B6AC]">
                          <Camera className="w-6 h-6" strokeWidth={1.6} />
                          <span className="text-[12.5px]">нет фото</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex bg-[#F6F4EF] rounded-xl p-[3px] gap-[3px] mt-3">
                {ANGLES.map((a) => (
                  <button
                    key={a.key}
                    onClick={() => setAngle(a.key)}
                    aria-pressed={angle === a.key}
                    className={`flex-1 py-2 rounded-[9px] text-[13.5px] font-semibold transition-colors ${
                      angle === a.key
                        ? 'bg-white text-text-primary shadow-[0_1px_3px_rgba(60,50,30,.12)]'
                        : 'text-[#7C7B73]'
                    }`}
                  >
                    {a.short}
                  </button>
                ))}
              </div>
              <p className="text-[12.5px] text-[#A8A69D] mt-3">Фото видите только вы и Елена</p>
              <div className="mt-3">
                <button
                  onClick={() => {
                    haptic.selection()
                    navigate('/progress/photos')
                    window.scrollTo(0, 0)
                  }}
                  className="w-full flex items-center justify-between border-t border-[#EFECE4] pt-3 text-[14px] font-medium text-[#5A6447]"
                >
                  Все фотоотчёты
                  <ChevronDown className="w-4 h-4 -rotate-90 text-[#B9B6AC]" />
                </button>
              </div>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Форма впечатления */}
      {showFbForm && (
        <Card className="!rounded-[20px]">
          <p className="text-[19px] font-bold text-text-primary mb-2">Новый отзыв</p>
          <p className="text-[13px] text-text-secondary mb-3">
            Напиши пару строк о себе: самочувствие, настроение, сон, питание, тренировки.
            Елена прочитает.
          </p>
          <textarea
            value={fbText}
            onChange={(e) => setFbText(e.target.value)}
            rows={4}
            placeholder="Например: спина хорошо зашла, но приседы тяжеловато — колено побаливает"
            className="w-full px-3.5 py-3 bg-[#F3F1EB] rounded-[13px] text-base text-text-primary outline-none focus:ring-2 focus:ring-primary/30 mb-3"
          />
          <div className="flex gap-2">
            <button
              onClick={() => fbAddMut.mutate()}
              disabled={fbAddMut.isPending || !fbText.trim()}
              className="flex-1 bg-primary text-white py-3.5 rounded-[14px] font-semibold disabled:opacity-50"
            >
              {fbAddMut.isPending ? 'Отправляю…' : 'Отправить Елене'}
            </button>
            <button
              onClick={() => {
                setFbText('')
                setShowFbForm(false)
              }}
              className="px-5 bg-[#EFEDE7] text-text-primary font-semibold rounded-[14px]"
            >
              Отмена
            </button>
          </div>
        </Card>
      )}

      {/* Форма замера */}
      {showForm && (
        <Card className="!rounded-[20px]">
          <p className="text-[19px] font-bold text-text-primary mb-3">
            Новый замер, {fmtLong(new Date().toISOString())}
          </p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3 mb-3">
            {FIELDS.map((f) => (
              <div key={f.key}>
                <label className="block text-xs text-text-secondary mb-1">
                  {f.label}, {f.unit}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={(form as any)[f.key]}
                  onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                  className="w-full px-3.5 py-3 bg-[#F3F1EB] rounded-[13px] text-base text-text-primary outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            ))}
          </div>
          <p className="text-xs text-text-secondary mb-3">
            Нужны все шесть замеров. Живот и бёдра измеряй по самой выпуклой части.
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => addMut.mutate()}
              disabled={addMut.isPending || !allFilled}
              className="flex-1 bg-primary text-white py-3.5 rounded-[14px] font-semibold disabled:opacity-50"
            >
              {addMut.isPending ? 'Сохраняю…' : allFilled ? 'Сохранить' : 'Заполни все поля'}
            </button>
            <button
              onClick={() => {
                setShowForm(false)
                backIfFromCabinet()
              }}
              className="px-5 bg-[#EFEDE7] text-text-primary font-semibold rounded-[14px]"
            >
              Отмена
            </button>
          </div>
        </Card>
      )}

      {/* Форма фотоотчёта */}
      {showPhotoForm && (
        <Card className="!rounded-[20px]">
          <p className="text-[19px] font-bold text-text-primary mb-2">
            Фотоотчёт, {fmtLong(photoDay && formDay ? formDay.date : new Date().toISOString())}
          </p>
          <p className="text-xs text-text-secondary mb-3">
            Сделай фото в четырёх ракурсах и нажми «Сохранить». Фото приватные — увидите
            только ты и тренер.
            {hasFormPhotos &&
              (photoDay
                ? ' Это прошлый фотоотчёт: можно добавить недостающие фото, заменить уже загруженные нельзя.'
                : ' Загруженные фото уже здесь: нажми на любое, чтобы заменить, или добавь недостающие.')}
          </p>
          <div className="grid grid-cols-2 gap-2 mb-3">
            {ANGLES.map((a) => {
              const pending = pendingPhotos[a.key]
              const existing = formPhotos[a.key]
              // В прошлом отчёте уже загруженное фото заменить нельзя — только дополнить
              const locked = !!photoDay && !!existing
              return (
                // Свой input на каждый ракурс — исключает подстановку файла
                // от соседнего слота (общий input путал левый/правый бок)
                <label
                  key={a.key}
                  className={`relative aspect-[3/4] rounded-2xl overflow-hidden flex flex-col items-center justify-center gap-1 border ${
                    locked ? 'cursor-default' : 'cursor-pointer'
                  } ${
                    pending || existing
                      ? 'border-primary/40'
                      : 'bg-[#F3F1EB] border-dashed border-[#D9D4C7]'
                  }`}
                >
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={locked}
                    onChange={(e) => onPickAngle(a.key, e)}
                  />
                  {pending ? (
                    <img
                      src={pending.url}
                      className="absolute inset-0 w-full h-full object-cover"
                      alt={a.label}
                    />
                  ) : existing ? (
                    <AuthImage
                      src={clientsApi.photoFileUrl(existing.id, true)}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    <>
                      <Camera className="w-6 h-6 text-gray-400" />
                      <span className="text-xs text-text-secondary">Сделать фото</span>
                    </>
                  )}
                  {/* Пометка состояния слота */}
                  {pending ? (
                    <span className="absolute top-1.5 left-1.5 text-[10px] font-semibold text-white bg-primary px-1.5 py-0.5 rounded-full">
                      новое
                    </span>
                  ) : existing ? (
                    <span className="absolute top-1.5 left-1.5 text-[10px] font-semibold text-primary-dark bg-white/90 px-1.5 py-0.5 rounded-full">
                      загружено
                    </span>
                  ) : null}
                  <span className="absolute bottom-1 left-0 right-0 text-center text-[10px] text-white bg-black/40 py-0.5 truncate px-1">
                    {a.label}
                    {locked ? '' : pending || existing ? ' · заменить' : ''}
                  </span>
                </label>
              )
            })}
          </div>
          {/* Предупреждение: загружены не все ракурсы */}
          {missingAngles.length > 0 && (Object.keys(pendingPhotos).length > 0 || hasFormPhotos) && (
            <p className="text-[13px] text-[#9A6A16] bg-[#F7EEDC] rounded-[13px] px-3.5 py-2.5 mb-3">
              Не хватает {missingAngles.length} из 4 фото: {missingText}. Можно сохранить и
              догрузить позже.
            </p>
          )}
          <div className="flex gap-2">
            <button
              onClick={() => {
                if (missingAngles.length > 0) {
                  askConfirm(
                    `Загружены не все фото. Не хватает: ${missingText}. Сохранить как есть?`,
                    () => photoSaveMut.mutate(),
                  )
                } else {
                  photoSaveMut.mutate()
                }
              }}
              disabled={
                photoSaveMut.isPending || Object.keys(pendingPhotos).length === 0
              }
              className="flex-1 bg-primary text-white py-3.5 rounded-[14px] font-semibold disabled:opacity-50"
            >
              {photoSaveMut.isPending ? 'Сохраняю…' : 'Сохранить'}
            </button>
            <button
              onClick={() => {
                clearPending()
                setShowPhotoForm(false)
                setPhotoDay(null)
                backIfFromCabinet()
              }}
              className="px-5 bg-[#EFEDE7] text-text-primary font-semibold rounded-[14px]"
            >
              Отмена
            </button>
          </div>
        </Card>
      )}

      {/* ===== Ещё: истории и впечатления — каждая на своём экране ===== */}
      {mainView && !sub && (
        <button
          onClick={() => {
            haptic.selection()
            navigate('/progress/feedback')
            window.scrollTo(0, 0)
          }}
          className="w-full flex items-center gap-3.5 bg-white rounded-[20px] shadow-card pl-4 pr-3.5 py-3.5 text-left active:scale-[0.99] transition-transform"
        >
          {/* стопка из двух записок-стикеров */}
          <span className="relative w-[46px] h-[44px] shrink-0">
            <span className="absolute left-0 top-1.5 w-[34px] h-[34px] rounded-[5px] bg-[#E6ECD9] rotate-[-9deg] shadow-[0_3px_8px_rgba(60,50,30,.10)]" />
            <span className="absolute left-[11px] top-0.5 w-[34px] h-[34px] rounded-[5px] bg-[#F8EFD2] rotate-[7deg] shadow-[0_3px_8px_rgba(60,50,30,.12)] flex flex-col justify-center gap-[4px] px-[7px]">
              <i className="block h-[2px] rounded bg-[#CFC08A]" />
              <i className="block h-[2px] rounded bg-[#CFC08A] w-[75%]" />
              <i className="block h-[2px] rounded bg-[#CFC08A] w-[50%]" />
            </span>
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold text-text-primary">Отзывы и самочувствие</span>
            <span className="block text-[13px] text-text-secondary truncate">
              {feedback.length > 0
                ? `${feedback.length} ${pluralize(feedback.length, 'записка', 'записки', 'записок')} для Елены`
                : 'Напиши Елене, как ты себя чувствуешь'}
            </span>
          </span>
          <ChevronDown className="w-[18px] h-[18px] text-[#B9B6AC] -rotate-90 shrink-0" />
        </button>
      )}

      {mainView && sub === 'history' && (
        <>
          <h1 className="text-2xl font-bold text-text-primary">История замеров</h1>
          {measurements.length === 0 && (
            <p className="bg-white rounded-[20px] shadow-card p-4 text-sm text-text-secondary">Замеров пока нет</p>
          )}
            <div className="space-y-3">
              {measurements.map((m, i) => {
                const prev = measurements[i + 1]
                const filled = FIELDS.filter((f) => m[f.key] != null)
                return (
                  <div key={m.id} className="bg-white rounded-[20px] shadow-card p-4">
                    {/* Дата и удаление */}
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <p className="text-sm font-semibold text-text-primary">
                        {fmtLong(m.date)}
                        {m.byTrainer && (
                          <span className="font-normal text-text-secondary"> · внёс тренер</span>
                        )}
                      </p>
                      <button
                        onClick={() => {
                          if (confirm('Удалить этот замер?')) delMut.mutate(m.id)
                        }}
                        aria-label="Удалить замер"
                        className="text-gray-300 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    {/* Ровная сетка: подпись, значение, изменение к прошлому замеру */}
                    <div className="grid grid-cols-3 gap-x-2 gap-y-2.5">
                      {filled.map((f) => {
                        const v = m[f.key]
                        const pv = prev?.[f.key]
                        const d = pv != null ? Math.round((v - pv) * 10) / 10 : null
                        return (
                          <div key={f.key} className="min-w-0">
                            <p className="text-[11px] text-text-secondary leading-tight truncate">
                              {f.label}
                            </p>
                            <p className="text-sm font-semibold text-text-primary whitespace-nowrap">
                              {v}
                              <span className="text-xs font-normal text-text-secondary">
                                {' '}
                                {f.unit}
                              </span>
                              {d !== null && d !== 0 && (
                                <span
                                  className={`text-[11px] font-medium ml-1 ${
                                    d < 0 ? 'text-[#4F7A3A]' : 'text-[#B24E38]'
                                  }`}
                                >
                                  {d > 0 ? `+${d}` : `−${Math.abs(d)}`}
                                </span>
                              )}
                            </p>
                          </div>
                        )
                      })}
                    </div>
                    {m.note && <p className="text-xs text-text-secondary mt-2">{m.note}</p>}
                  </div>
                )
              })}
            </div>
        </>
      )}

      {mainView && sub === 'photos' && (
        <>
          <h1 className="text-2xl font-bold text-text-primary">Все фотоотчёты</h1>
          {photoDays.length === 0 && (
            <p className="bg-white rounded-[20px] shadow-card p-4 text-sm text-text-secondary">Фотоотчётов пока нет</p>
          )}
          <div className="space-y-3">
            {photoDays.map((d) => (
              <div key={d.day} className="bg-white rounded-[20px] shadow-card px-4 py-3.5">
                <button
                  onClick={() => setOpenDay((v) => (v === d.day ? '' : d.day))}
                  aria-expanded={openDay === d.day}
                  className="w-full flex items-center gap-3 text-left"
                >
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-text-primary">
                      {fmtLong(d.date)}
                    </span>
                    <span
                      className={`block text-[13px] ${
                        ANGLES.some((a) => !d.byAngle[a.key]) ? 'text-[#9A6A16]' : 'text-text-secondary'
                      }`}
                    >
                      {ANGLES.filter((a) => d.byAngle[a.key]).length} из 4 фото
                    </span>
                  </span>
                  <span className="text-[13.5px] font-medium text-[#5A6447]">
                    {openDay === d.day ? 'Скрыть' : 'Показать'}
                  </span>
                  <ChevronDown
                    className={`w-[18px] h-[18px] text-text-secondary transition-transform ${openDay === d.day ? 'rotate-180' : ''}`}
                  />
                </button>
                {openDay === d.day && (
                <>
                <div className="grid grid-cols-2 gap-2 mt-3">
                  {ANGLES.map((a) => {
                    const p = d.byAngle[a.key]
                    if (!p)
                      return (
                        <button
                          key={a.key}
                          onClick={() => openPhotoForm(d.day)}
                          className="aspect-[3/4] rounded-2xl bg-[#F7EEDC] border border-dashed border-[#E3CFA2] flex flex-col items-center justify-center gap-1 text-[#9A6A16]"
                        >
                          <Camera className="w-5 h-5" />
                          <span className="text-xs font-medium">Догрузить</span>
                          <span className="text-[10px]">{a.label}</span>
                        </button>
                      )
                    return (
                      <div key={a.key} className="relative">
                        <AuthImage
                          src={clientsApi.photoFileUrl(p.id, true)}
                          className="aspect-[3/4] w-full object-cover rounded-2xl"
                          onClick={() =>
                            setFullscreen({
                              label: `${a.label} · ${fmtLong(d.date)}`,
                              a: { id: p.id, caption: '' },
                              b: null,
                            })
                          }
                        />
                        {/* Удалять (и тем самым заменять) можно только сегодняшние фото */}
                        {d.day === todayKey && (
                        <button
                          onClick={() => {
                            if (confirm('Удалить это фото?')) photoDelMut.mutate(p.id)
                          }}
                          className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/40 text-white flex items-center justify-center"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                        )}
                      </div>
                    )
                  })}
                </div>
                {(d.day === todayKey || ANGLES.some((a) => !d.byAngle[a.key])) && (
                  <button
                    onClick={() => openPhotoForm(d.day)}
                    className="w-full mt-3 pt-3 border-t border-[#EFECE4] text-left text-[14px] font-medium text-[#5A6447]"
                  >
                    {ANGLES.some((a) => !d.byAngle[a.key]) ? 'Догрузить фото' : 'Заменить фото'}
                  </button>
                )}
                </>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {mainView && sub === 'feedback' && (
        <>
          <section
            className="relative overflow-hidden rounded-[20px] text-white p-[18px] shadow-card"
            style={{ background: 'linear-gradient(135deg,#5E6A48 0%,#7F8B66 55%,#A3AD8A 100%)' }}
          >
            <span className="absolute -top-16 -left-10 w-44 h-44 rounded-full bg-white/10" />
            {/* пара записок в углу — как на кнопке входа в раздел */}
            <span className="absolute right-4 top-4 w-[52px] h-[50px]" aria-hidden>
              <span className="absolute left-0 top-2 w-[38px] h-[38px] rounded-[6px] bg-[#E6ECD9] rotate-[-9deg] shadow-[0_4px_10px_rgba(30,35,20,.18)]" />
              <span className="absolute left-[13px] top-0.5 w-[38px] h-[38px] rounded-[6px] bg-[#F8EFD2] rotate-[7deg] shadow-[0_4px_10px_rgba(30,35,20,.20)] flex flex-col justify-center gap-[5px] px-2">
                <i className="block h-[2px] rounded bg-[#CFC08A]" />
                <i className="block h-[2px] rounded bg-[#CFC08A] w-[75%]" />
                <i className="block h-[2px] rounded bg-[#CFC08A] w-[50%]" />
              </span>
            </span>
            <div className="relative">
              <h1 className="text-[24px] leading-tight font-bold pr-16">Мои отзывы</h1>
              <p className="text-[13.5px] leading-snug text-white/90 mt-1.5 pr-16">
                Твои записки для Елены: самочувствие, настроение, сон, питание, что получается и
                что даётся трудно.
              </p>
              <div className="flex items-center justify-between gap-3 mt-4">
                <span className="text-[12.5px] text-white/75">Елена читает каждую</span>
                <button
                  onClick={() => {
                    haptic.selection()
                    setShowFbForm(true)
                    window.scrollTo(0, 0)
                  }}
                  className="shrink-0 inline-flex items-center gap-1.5 bg-white text-[#5A6447] text-sm font-semibold pl-3 pr-4 py-2 rounded-full active:scale-95 transition-transform"
                >
                  <Plus className="w-4 h-4" />
                  Написать
                </button>
              </div>
            </div>
          </section>
          {feedback.length === 0 && (
            <div className="mx-auto mt-2 w-[78%] rotate-[-1.5deg] rounded-[6px] bg-[#F8EFD2] px-5 pt-7 pb-6 text-center shadow-[0_8px_18px_rgba(60,50,30,.10)] relative">
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 w-16 h-5 bg-white/70 shadow-sm rotate-[2deg]" />
              <p className="font-semibold text-[#5E5637]">Здесь будут твои записки</p>
              <p className="text-[13px] text-[#8A8160] mt-1">Первая появится после отзыва</p>
            </div>
          )}
          {/* Записки-стикеры: мягкие цвета по кругу, лёгкий наклон через одну */}
          <div className="grid grid-cols-2 gap-x-3 gap-y-5 pt-2 px-0.5">
            {feedback.map((f, i) => {
              const tone = STICKERS[i % STICKERS.length]
              return (
                <div
                  key={f.id}
                  className="relative rounded-[6px] px-3.5 pt-5 pb-9 min-h-[150px] shadow-[0_8px_18px_rgba(60,50,30,.10)]"
                  style={{ background: tone.bg, transform: `rotate(${i % 2 ? 1.2 : -1.2}deg)` }}
                >
                  <span className="absolute -top-2 left-1/2 -translate-x-1/2 w-12 h-4 bg-white/70 shadow-sm" />
                  <p className="text-[11px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: tone.dim }}>
                    {fmtLong(f.createdAt)}
                  </p>
                  <p className="text-[14px] leading-snug whitespace-pre-line break-words" style={{ color: tone.ink }}>
                    {f.text}
                  </p>
                  <button
                    onClick={() => {
                      if (confirm('Удалить этот отзыв?')) fbDelMut.mutate(f.id)
                    }}
                    aria-label="Удалить отзыв"
                    className="absolute bottom-2 right-2 p-1.5"
                    style={{ color: tone.dim }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}

      {/* Полноэкранный просмотр фото / пары «было-стало» (щипок — зум) */}
      {fullscreen && (
        <div data-no-swipe-back className="fixed inset-0 z-[80] bg-black flex flex-col">
          <div
            className="flex items-center justify-between px-4 pb-2"
            style={{ paddingTop: 'calc(0.75rem + var(--app-safe-top, 0px))' }}
          >
            <div>
              <span className="text-white text-sm font-medium">{fullscreen.label}</span>
              <p className="text-white/50 text-[11px]">
                щипок — приблизить · двойной тап — увеличить
              </p>
            </div>
            <button
              onClick={() => setFullscreen(null)}
              className="w-9 h-9 rounded-full bg-white/15 text-white flex items-center justify-center shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className={`flex-1 min-h-0 grid gap-1 p-1 ${
              fullscreen.b ? 'grid-cols-2' : 'grid-cols-1'
            }`}
            style={{ paddingBottom: 'calc(0.5rem + var(--app-safe-bottom, 0px))' }}
          >
            {fullscreen.a && (
              <ZoomableImage
                src={clientsApi.photoFileUrl(fullscreen.a.id)}
                caption={fullscreen.a.caption}
              />
            )}
            {fullscreen.b && (
              <ZoomableImage
                src={clientsApi.photoFileUrl(fullscreen.b.id)}
                caption={fullscreen.b.caption}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
