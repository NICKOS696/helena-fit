// Общие мелочи для экранов тренера: даты-строки YYYY-MM-DD, имена, деньги.

export type SessionState = 'done' | 'plan' | 'frozen' | 'gift' | 'missed' | 'off'
export interface Session {
  date: string
  st: SessionState
  passId: string
}

// Пакеты и цены по умолчанию — сумму можно поправить при внесении оплаты
export const PACKAGES: { total: number; amount: number }[] = [
  { total: 8, amount: 1800000 },
  { total: 12, amount: 2400000 },
]

export const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']
export const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
export const MONTHS_ACC = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']
export const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота']
export const WD_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']
// порядок для выбора дней: с понедельника
export const WD_ORDER = [1, 2, 3, 4, 5, 6, 0]

const pad = (n: number) => String(n).padStart(2, '0')
export const parts = (iso: string) => iso.split('-').map(Number) as [number, number, number]
export const toDate = (iso: string) => {
  const [y, m, d] = parts(iso)
  return new Date(Date.UTC(y, m - 1, d))
}
export const toIso = (d: Date) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
export const addDays = (iso: string, n: number) =>
  toIso(new Date(toDate(iso).getTime() + n * 86400000))
/** Сегодня по Ташкенту (UTC+5) */
export const todayIso = () => toIso(new Date(Date.now() + 5 * 3600 * 1000))

export const fmtShort = (iso: string) => {
  const [, m, d] = parts(iso)
  return `${d} ${MONTHS_GEN[m - 1]}`
}
export const fmtDay = (iso: string) => {
  const wd = WEEKDAYS[toDate(iso).getUTCDay()]
  return `${wd[0].toUpperCase()}${wd.slice(1)}, ${fmtShort(iso)}`
}
export const fmtDays = (days: number[]) => {
  const names = WD_ORDER.filter((d) => days.includes(d)).map((d) => WD_SHORT[d])
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} и ${names[names.length - 1]}`
}

export const groupDigits = (v: string | number) =>
  String(v).replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
export const money = (n: number) => `${groupDigits(n)} сум`

export const plural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}

/** Имя клиентки: то, что вписал тренер → ФИО из анкеты → имя из Telegram → ник */
export const clientName = (c: any): string => {
  const tg = [c?.user?.firstName, c?.user?.lastName].filter(Boolean).join(' ').trim()
  return (
    (c?.displayName || '').trim() ||
    (c?.fullName || c?.questionnaire?.fullName || '').trim() ||
    tg ||
    (c?.user?.username ? `@${c.user.username}` : '') ||
    'Без имени'
  )
}
export const initials = (name: string) => {
  const letters = name
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}]/gu, '')[0])
    .filter(Boolean)
  return (letters.slice(0, 2).join('') || '•').toUpperCase()
}

/** Первая дата не раньше from, которая попадает на один из дней недели */
export const nextOn = (days: number[], from: string) => {
  let d = from
  for (let i = 0; i < 14 && !days.includes(toDate(d).getUTCDay()); i++) d = addDays(d, 1)
  return d
}
/** Когда закончится новый пакет, если идти без заморозок */
export const previewEnd = (total: number, start: string, days: number[]) => {
  if (!days.length || !start) return null
  let d = start
  let n = 0
  for (let i = 0; i < 2000; i++) {
    if (days.includes(toDate(d).getUTCDay())) {
      n++
      if (n >= total) return d
    }
    d = addDays(d, 1)
  }
  return null
}
