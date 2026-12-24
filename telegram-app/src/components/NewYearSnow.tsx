// Снег поверх главной: мягкие пушистые хлопья в три «слоя» глубины —
// дальние мелкие и медленные, ближние крупнее, чуть размытые и быстрее.
// Нажатия не перехватывает, под нижнее меню не заходит.

// детерминированный «случай», чтобы рисунок снега не прыгал между рендерами
const rnd = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

const COUNT = 34

const FLAKES = Array.from({ length: COUNT }, (_, i) => {
  const layer = i % 3 // 0 — дальний, 1 — средний, 2 — ближний
  const size = [3, 5, 8][layer] + rnd(i, 1) * [1.5, 2, 3][layer]
  const dur = [20, 14, 10][layer] + rnd(i, 2) * 6
  return {
    left: rnd(i, 3) * 100,
    size,
    dur,
    delay: -rnd(i, 4) * dur,
    sway: (10 + rnd(i, 5) * 22) * (rnd(i, 6) > 0.5 ? 1 : -1),
    swayDur: 3 + rnd(i, 7) * 3.5,
    opacity: [0.75, 0.9, 0.8][layer],
    blur: [0, 0.3, 1.1][layer],
  }
})

export const NewYearSnow = () => (
  <div
    className="pointer-events-none fixed inset-x-0 top-0 z-30 overflow-hidden sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[480px]"
    style={{ bottom: 'calc(4rem + var(--app-safe-bottom))' }}
    aria-hidden
  >
    {FLAKES.map((f, i) => (
      <span
        key={i}
        className="ny-snow-fall"
        style={{
          left: `${f.left}%`,
          animationDuration: `${f.dur}s`,
          animationDelay: `${f.delay}s`,
        }}
      >
        <span
          className="ny-snow-flake"
          style={{
            width: f.size,
            height: f.size,
            opacity: f.opacity,
            filter: f.blur ? `blur(${f.blur}px)` : undefined,
            animationDuration: `${f.swayDur}s`,
            animationDelay: `${f.delay}s`,
            ['--ny-sway' as string]: `${f.sway}px`,
          }}
        />
      </span>
    ))}
  </div>
)
