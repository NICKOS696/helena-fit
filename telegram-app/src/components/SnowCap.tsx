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

// сплошной пласт во всю ширину карточки: y=18 — край карточки, ниже — свес
const SLAB =
  'M3 18C5 12 12 9 22 9.5C30 4 46 2 60 5.5C70 7 78 9 88 8C98 3.5 116 2.5 130 6C140 8 148 9.5 158 8.5C168 6 184 7 192 12C196 14 198 16 197 18C195 20.5 189 21 183 19.5C173 18.5 167 21.5 157 20.5C147 19 139 19 129 20C117 21.5 109 19 99 19.5C87 20 81 21.5 69 20.5C57 19 49 19.5 39 20.5C29 21.5 21 19 13 20C8 20.5 4 20 3 18Z'
// короткий намёт
const PATCH =
  'M3 18C4 11 14 5 28 5.5C40 2 58 3 68 8C78 7 92 10 97 18C95 20.5 88 21 82 19.5C73 18.5 67 21.5 57 20.5C47 19 40 20 31 20.5C21 21.5 14 19 8 20C5 20.5 3.5 19.5 3 18Z'

type Piece = { left: number; width: number; d: string; vb: number; flip?: boolean }
const LAYOUTS: Piece[][] = [
  [{ left: 2, width: 96, d: SLAB, vb: 200 }],
  [{ left: 2, width: 96, d: SLAB, vb: 200, flip: true }],
  [
    { left: 3, width: 54, d: PATCH, vb: 100 },
    { left: 66, width: 30, d: PATCH, vb: 100, flip: true },
  ],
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
            marginBottom: -4,
            transform: p.flip ? 'scaleX(-1)' : undefined,
          }}
          viewBox={`0 0 ${p.vb} 22`}
          height="22"
          preserveAspectRatio="none"
          aria-hidden
        >
          <SnowFill id={`${id}-${i}`} />
          <path d={p.d} fill={`url(#${id}-${i})`} />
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
        d="M5 26C2.5 20 6 14 12 13C12 6 21 1 29 2C37 0 47 5 48 12C54 13 58 20 55 26C53 28.5 49.5 27 48 24C45 20.5 42 19 39 19.5C36 17 33 17.5 30 18.5C27 17 23 17.5 21 19.5C17 19.5 14 21 12 24C10.5 27 7 28.5 5 26Z"
        fill={`url(#${id})`}
      />
    </svg>
  )
}
