// Лёгкий снег поверх главной: редкие мелкие снежинки медленно падают.
// Нажатия не перехватывает, под нижнее меню не заходит.
const FLAKES: { left: number; size: number; dur: number; delay: number; sway: number; star?: boolean }[] = [
  { left: 4, size: 7, dur: 15, delay: -2, sway: 14 },
  { left: 12, size: 15, dur: 19, delay: -11, sway: -18, star: true },
  { left: 21, size: 6, dur: 13, delay: -7, sway: 10 },
  { left: 29, size: 8, dur: 17, delay: -15, sway: -12 },
  { left: 38, size: 16, dur: 21, delay: -4, sway: 20, star: true },
  { left: 46, size: 6, dur: 14, delay: -9, sway: -10 },
  { left: 55, size: 8, dur: 18, delay: -1, sway: 16 },
  { left: 63, size: 14, dur: 20, delay: -13, sway: -16, star: true },
  { left: 71, size: 7, dur: 15, delay: -6, sway: 12 },
  { left: 79, size: 6, dur: 12, delay: -10, sway: -8 },
  { left: 87, size: 16, dur: 22, delay: -17, sway: 18, star: true },
  { left: 94, size: 7, dur: 16, delay: -3, sway: -14 },
]

export const NewYearSnow = () => (
  <div
    className="pointer-events-none fixed inset-x-0 top-0 z-30 overflow-hidden sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[480px]"
    style={{ bottom: 'calc(4rem + var(--app-safe-bottom))' }}
    aria-hidden
  >
    {FLAKES.map((f, i) => (
      <span
        key={i}
        className="ny-snowflake"
        style={{
          left: `${f.left}%`,
          width: f.size,
          height: f.size,
          animationDuration: `${f.dur}s`,
          animationDelay: `${f.delay}s`,
          ['--ny-sway' as string]: `${f.sway}px`,
        }}
      >
        {f.star ? (
          <svg viewBox="0 0 24 24" className="w-full h-full" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
            <path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7" />
            <path d="M12 5.5 9.8 3.6M12 5.5l2.2-1.9M12 18.5l-2.2 1.9M12 18.5l2.2 1.9" />
          </svg>
        ) : (
          <span className="block w-full h-full rounded-full bg-white" />
        )}
      </span>
    ))}
  </div>
)
