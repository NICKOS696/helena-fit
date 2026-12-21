// Расписание абонементов личной клиентки. Чистые функции без базы — их же проверяют тесты.
// Все даты — строки YYYY-MM-DD (календарные дни Ташкента), сравнение строк = сравнение дат.

export const TZ_OFFSET_HOURS = 5; // Ташкент, UTC+5, без перехода на летнее время
export const FREEZE_DEADLINE_HOURS = 2; // заморозить можно не позже чем за 2 часа

// OFF — выходной зала (общий для всех): ставится не отметкой клиентки, а списком выходных
export type MarkKind = 'FROZEN' | 'GIFT' | 'MISSED' | 'OFF';
export type SessionState = 'done' | 'plan' | 'frozen' | 'gift' | 'missed' | 'off';

export interface PassInput {
  id: string;
  total: number;
  startDate: string;
  days: number[];
  freezes: number;
  time?: string | null;
  amount?: number;
  paidAt?: string;
  createdAt?: Date | string;
}

export interface Session {
  date: string;
  st: SessionState;
  passId: string;
  pi: number; // номер абонемента по порядку
}

const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (d: Date) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const fromIso = (s: string) => new Date(`${s}T00:00:00Z`);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);

/** Сегодняшняя дата в Ташкенте */
export const todayIso = (now: Date = new Date()) =>
  toIso(new Date(now.getTime() + TZ_OFFSET_HOURS * 3600000));

export const isIsoDate = (s: unknown): s is string =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !isNaN(fromIso(s).getTime()) &&
  toIso(fromIso(s)) === s;

export const sortPasses = <T extends PassInput>(passes: T[]): T[] =>
  [...passes].sort(
    (a, b) =>
      a.startDate.localeCompare(b.startDate) ||
      String(a.createdAt || '').localeCompare(String(b.createdAt || '')),
  );

/**
 * Все дни тренировок по всем абонементам подряд.
 * Заморозка (своя или от тренера) и выходной зала занятием не считаются и сдвигают конец абонемента;
 * пропуск занятие сжигает. Следующий абонемент начинается не раньше, чем кончится предыдущий.
 */
export function buildSchedule(
  passes: PassInput[],
  marks: Record<string, MarkKind>,
  today: string,
): Session[] {
  const out: Session[] = [];
  let d: Date | null = null;
  sortPasses(passes).forEach((p, pi) => {
    if (!p.days?.length || p.total <= 0) return;
    let s = fromIso(p.startDate);
    if (d && d >= s) s = addDays(d, 1);
    d = s;
    let n = 0;
    let guard = 0;
    while (n < p.total && guard++ < 2000) {
      if (p.days.includes(d.getUTCDay())) {
        const k = toIso(d);
        const m = marks[k];
        if (m === 'FROZEN' || m === 'GIFT' || m === 'OFF') {
          const st = m === 'FROZEN' ? 'frozen' : m === 'GIFT' ? 'gift' : 'off';
          out.push({ date: k, st, passId: p.id, pi });
        } else {
          n++;
          out.push({
            date: k,
            st: m === 'MISSED' ? 'missed' : k < today ? 'done' : 'plan',
            passId: p.id,
            pi,
          });
        }
      }
      if (n < p.total) d = addDays(d, 1);
    }
  });
  return out;
}

export interface PassSummary {
  hasPass: boolean;
  sessions: Session[];
  left: number; // сколько тренировок впереди
  total: number; // сколько оплачено в текущем и следующих абонементах
  done: number;
  next: string | null;
  end: string | null;
  days: number[];
  time: string | null;
  freezes: number;
  freezesLeft: number;
  currentPassId: string | null;
}

export function summarize(
  passes: PassInput[],
  marks: Record<string, MarkKind>,
  today: string,
): PassSummary {
  const sorted = sortPasses(passes);
  const sessions = buildSchedule(sorted, marks, today);
  if (!sorted.length) {
    return {
      hasPass: false, sessions, left: 0, total: 0, done: 0, next: null, end: null,
      days: [], time: null, freezes: 0, freezesLeft: 0, currentPassId: null,
    };
  }
  const plan = sessions.filter((x) => x.st === 'plan');
  const next = plan[0] || null;
  const pi = next ? next.pi : sorted.length - 1;
  const pass = sorted[pi];
  const used = sessions.filter((x) => x.pi === pi && x.st === 'frozen').length;
  const total = sorted.slice(pi).reduce((a, x) => a + x.total, 0);
  // пройдено = занятия текущего и следующих абонементов, которые уже не впереди
  const counted = sessions.filter(
    (x) => x.pi >= pi && (x.st === 'done' || x.st === 'missed'),
  ).length;
  return {
    hasPass: true,
    sessions,
    left: plan.length,
    total,
    done: counted,
    next: next ? next.date : null,
    end: sessions.length ? sessions[sessions.length - 1].date : null,
    days: pass.days,
    time: pass.time || null,
    freezes: pass.freezes,
    freezesLeft: Math.max(0, pass.freezes - used),
    currentPassId: pass.id,
  };
}

/**
 * Можно ли клиентке ещё заморозить этот день.
 * Если время тренировки известно — не позже чем за 2 часа до неё;
 * если нет — не позже конца предыдущего дня.
 */
export function freezeAllowedAt(date: string, time: string | null | undefined, now: Date): boolean {
  if (time && /^\d{2}:\d{2}$/.test(time)) {
    const [h, m] = time.split(':').map(Number);
    const startUtc =
      fromIso(date).getTime() + (h * 60 + m) * 60000 - TZ_OFFSET_HOURS * 3600000;
    return now.getTime() <= startUtc - FREEZE_DEADLINE_HOURS * 3600000;
  }
  return date > todayIso(now);
}
