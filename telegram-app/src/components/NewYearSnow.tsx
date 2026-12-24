// Снег поверх всех экранов: настоящие шестилучевые снежинки разных размеров
// и рисунков. Дальние — мелкие и медленные, ближние — крупные, чуть размытые.
// Нажатия не перехватывает, под нижнее меню не заходит.

// детерминированный «случай», чтобы рисунок снега не прыгал между рендерами
const rnd = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

// Один луч снежинки (от центра вверх, поле 24×24). Остальные пять — поворотом.
const ARMS = [
  // простая звёздочка — для самых мелких
  'M12 12V3',
  // луч с одной парой веточек
  'M12 12V2 M12 6.2 9.6 3.9 M12 6.2l2.4-2.3',
  // луч с двумя парами веточек
  'M12 12V1.5 M12 5 9.4 2.6 M12 5l2.6-2.4 M12 8.4 10 6.6 M12 8.4l2-1.8',
  // луч с «короной» на конце и веточками у центра
  'M12 12V2.2 M12 4.4 9.9 2.2 M12 4.4l2.1-2.2 M12 9.2 10.4 7.9 M12 9.2l1.6-1.3',
]
const ANGLES = [0, 60, 120, 180, 240, 300]

const COUNT = 28

const FLAKES = Array.from({ length: COUNT }, (_, i) => {
  const layer = i % 3 // 0 — дальний, 1 — средний, 2 — ближний
  const size = [8, 13, 19][layer] + rnd(i, 1) * [3, 4, 8][layer]
  const dur = [22, 16, 12][layer] + rnd(i, 2) * 6
  return {
    left: rnd(i, 3) * 100,
    size,
    dur,
    delay: -rnd(i, 4) * dur,
    sway: (12 + rnd(i, 5) * 24) * (rnd(i, 6) > 0.5 ? 1 : -1),
    swayDur: 3.5 + rnd(i, 7) * 3.5,
    opacity: [0.8, 0.95, 0.85][layer],
    blur: layer === 2 && rnd(i, 8) > 0.5 ? 0.6 : 0,
    // мелким — простой рисунок, крупным — с веточками
    arm: layer === 0 ? (rnd(i, 9) > 0.5 ? 0 : 1) : 1 + Math.floor(rnd(i, 9) * 3),
    stroke: [2.4, 1.9, 1.5][layer],
    spin: (rnd(i, 10) > 0.5 ? 1 : -1) * (14 + rnd(i, 11) * 14),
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
            animationDuration: `${f.swayDur}s`,
            animationDelay: `${f.delay}s`,
            ['--ny-sway' as string]: `${f.sway}px`,
          }}
        >
          <svg
            viewBox="0 0 24 24"
            className="ny-snow-spin block w-full h-full"
            style={{
              animationDuration: `${Math.abs(f.spin)}s`,
              animationDirection: f.spin < 0 ? 'reverse' : 'normal',
              filter: f.blur ? `blur(${f.blur}px)` : undefined,
            }}
            fill="none"
            stroke="#fff"
            strokeWidth={f.stroke}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {ANGLES.map((a) => (
              <path key={a} d={ARMS[f.arm]} transform={`rotate(${a} 12 12)`} />
            ))}
          </svg>
        </span>
      </span>
    ))}
  </div>
)
