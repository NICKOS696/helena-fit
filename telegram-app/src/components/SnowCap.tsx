import { useId } from 'react'

// Новогодние шапки снега: намело в углы карточки и на круглую
// кнопку меню. Неровные, с лёгким свесом и голубоватой тенью снизу —
// как настоящий слежавшийся снег. Нажатия не перехватывают.

// Заливка: белый верх, холодная тень к нижнему краю
const SnowFill = ({ id }: { id: string }) => (
  <defs>
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stopColor="#ffffff" />
      <stop offset="0.6" stopColor="#fbfdff" />
      <stop offset="1" stopColor="#dbe6f1" />
    </linearGradient>
  </defs>
)

// намёт в углу карточки: у края высокий, к середине сходит на нет
// (y=20 — край карточки, ниже — небольшой свес)
const CORNER =
  'M2 20C2 10 8 4 18 5C30 3 44 8 58 12C76 15 100 17 118 20C108 21.5 96 20.5 84 21.5C70 23 58 21 46 22C32 23.5 20 21.5 10 22.5C5 23 2 22 2 20Z'

// [ширина левого намёта %, его высота, ширина правого %, его высота]
const LAYOUTS: [number, number, number, number][] = [
  [46, 17, 34, 14],
  [32, 14, 48, 17],
  [40, 16, 40, 15],
]

export const SnowCap = ({ variant = 0 }: { variant?: number }) => {
  const id = useId()
  const [lw, lh, rw, rh] = LAYOUTS[variant % LAYOUTS.length]
  const pieces = [
    { side: 'left' as const, width: lw, h: lh },
    { side: 'right' as const, width: rw, h: rh },
  ]
  return (
    <>
      {pieces.map((p, i) => (
        <svg
          key={p.side}
          className="ny-cap pointer-events-none absolute bottom-full z-10"
          style={{
            [p.side]: 6,
            width: `${p.width}%`,
            marginBottom: -(p.h * 3) / 17,
            transform: p.side === 'right' ? 'scaleX(-1)' : undefined,
          }}
          viewBox="0 0 120 26"
          height={p.h}
          preserveAspectRatio="none"
          aria-hidden
        >
          <SnowFill id={`${id}-${i}`} />
          <path d={CORNER} fill={`url(#${id}-${i})`} />
        </svg>
      ))}
    </>
  )
}

// шапка снега на круглой кнопке в центре меню: лежит по дуге, снизу неровный свес
export const SnowCapRound = () => {
  const id = useId()
  return (
    <svg
      className="ny-cap pointer-events-none absolute left-1/2 -translate-x-1/2 -top-[13px]"
      width="60"
      height="32"
      viewBox="0 0 60 32"
      aria-hidden
    >
      <SnowFill id={id} />
      <path
        d="M6 25C3 19 6 12 13 11C15 5 24 2 31 4.5C38 4 45 9 47 15C51 16.5 54 21 52 24.5C50 26 47.5 24.5 46.5 22.5C44 19 41.5 18 39 18.5C36 16.5 33 16.5 30 17.5C27 16 23.5 16.5 21 18.5C17 18.5 14.5 20.5 12.5 23.5C11 26 8 27 6 25Z"
        fill={`url(#${id})`}
      />
    </svg>
  )
}
