import { useId } from 'react'

// Новогодние шапки снега: лежат на верхнем краю карточки и на круглой
// кнопке меню. Неровные, с лёгким свесом и голубоватой тенью снизу —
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

// короткий намёт
const PATCH =
  'M3 18C4 11 14 5 28 5.5C40 2 58 3 68 8C78 7 92 10 97 18C95 20.5 88 21 82 19.5C73 18.5 67 21.5 57 20.5C47 19 40 20 31 20.5C21 21.5 14 19 8 20C5 20.5 3.5 19.5 3 18Z'

type Piece = { left: number; width: number; flip?: boolean; h: number }
// где лежит снег на карточке: небольшие намёты, не во всю ширину
const LAYOUTS: Piece[][] = [
  [
    { left: 5, width: 44, h: 13 },
    { left: 66, width: 26, h: 10, flip: true },
  ],
  [
    { left: 52, width: 42, h: 13, flip: true },
    { left: 8, width: 22, h: 10 },
  ],
  [{ left: 24, width: 50, h: 13 }],
]

export const SnowCap = ({ variant = 0 }: { variant?: number }) => {
  const id = useId()
  return (
    <>
      {LAYOUTS[variant % LAYOUTS.length].map((p, i) => (
        <svg
          key={i}
          className="ny-cap pointer-events-none absolute bottom-full z-10"
          style={{
            left: `${p.left}%`,
            width: `${p.width}%`,
            marginBottom: -(p.h * 4) / 22,
            transform: p.flip ? 'scaleX(-1)' : undefined,
          }}
          viewBox="0 0 100 22"
          height={p.h}
          preserveAspectRatio="none"
          aria-hidden
        >
          <SnowFill id={`${id}-${i}`} />
          <path d={PATCH} fill={`url(#${id}-${i})`} />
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
      className="ny-cap pointer-events-none absolute left-1/2 -translate-x-1/2 -top-[11px]"
      width="60"
      height="32"
      viewBox="0 0 60 32"
      aria-hidden
    >
      <SnowFill id={id} />
      <path
        d="M8 24C6 20 9 16 13 15.5C15 10 22 6 29 6.5C36 5 44 9 46 14.5C51 15.5 54 20 52 24C50.5 25.5 48 24.5 47 22.5C44.5 19 42 17.5 39 18C36 16 33 16 30 17C27 15.5 23.5 16 21 18C17.5 18 15 19.5 13 22.5C12 24.5 9.5 25.5 8 24Z"
        fill={`url(#${id})`}
      />
    </svg>
  )
}
