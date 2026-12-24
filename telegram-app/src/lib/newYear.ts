import { isPreviewUser } from '@/lib/preview'

// Новогоднее оформление (снег на всех экранах, сугроб на нижнем меню, шапки снега на карточках).
// Само выключается после 10 января 2027 (по времени Ташкента, UTC+5).
const SEASON_END = Date.parse('2027-01-11T00:00:00+05:00')

// Пока смотрим сами: видят только превью-аккаунты (Николай и Елена).
export const isNewYearMood = (): boolean =>
  Date.now() < SEASON_END && (isPreviewUser() || import.meta.env.DEV)
