// Простой счётчик неудачных входов в админку (в памяти процесса).
// С одного адреса: 8 ошибок за 15 минут -> блок до конца окна.
// На один логин с любых адресов: 40 ошибок за 15 минут -> блок
// (на случай перебора с множества адресов).
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_IP = 8;
const MAX_PER_USER = 40;

type Entry = { count: number; resetAt: number };
const store = new Map<string, Entry>();

function left(key: string, max: number, now: number): number {
  const e = store.get(key);
  if (!e) return 0;
  if (e.resetAt <= now) {
    store.delete(key);
    return 0;
  }
  return e.count >= max ? Math.ceil((e.resetAt - now) / 1000) : 0;
}

function bump(key: string, now: number) {
  const e = store.get(key);
  if (!e || e.resetAt <= now) store.set(key, { count: 1, resetAt: now + WINDOW_MS });
  else e.count += 1;
}

const userKey = (username?: string) => `u:${String(username || '').toLowerCase().slice(0, 64)}`;

export const LoginThrottle = {
  /** Сколько секунд ещё закрыт вход (0 — можно пробовать) */
  blockedFor(ip: string, username?: string, now = Date.now()): number {
    return Math.max(left(`ip:${ip}`, MAX_PER_IP, now), left(userKey(username), MAX_PER_USER, now));
  },
  fail(ip: string, username?: string, now = Date.now()) {
    // Не даём карте расти бесконечно
    if (store.size > 5000) {
      for (const [k, e] of store) if (e.resetAt <= now) store.delete(k);
    }
    bump(`ip:${ip}`, now);
    bump(userKey(username), now);
  },
  reset(ip: string) {
    store.delete(`ip:${ip}`);
  },
  _clear() {
    store.clear();
  },
};
